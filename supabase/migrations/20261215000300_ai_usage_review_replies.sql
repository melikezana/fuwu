-- FUWU: yapay zekâ maliyet ölçümü ve usta yorum yanıtı.

-- 1) ai_usage: her model çağrısının token sayıları (metin/kimlik yok). Yalnızca sunucu yazar, admin RPC okur.
create table if not exists public.ai_usage (
 id bigint generated always as identity primary key,
 provider text not null check (provider in ('anthropic','openai')),
 model text not null check (char_length(model) <= 80),
 feature text not null default 'fuwi' check (char_length(feature) <= 40),
 input_tokens integer not null check (input_tokens >= 0),
 output_tokens integer not null check (output_tokens >= 0),
 cached_input_tokens integer not null default 0 check (cached_input_tokens >= 0),
 created_at timestamptz not null default now()
);
create index if not exists ai_usage_created_idx on public.ai_usage(created_at desc);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
create policy ai_usage_server_only on public.ai_usage as restrictive for all to anon,authenticated using (false) with check (false);

-- Kurucu paneli: token toplamları ve, fiyat girilmişse, tahmini maliyet (USD mikro). Fiyat yoksa null (uydurulmaz).
-- app_settings 'ai_model_prices' = {"<model>": {"input_per_m_usd": 3, "output_per_m_usd": 15, "cached_input_per_m_usd": 0.3}}
create or replace function public.admin_ai_usage(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days,30),1),365)); prices jsonb;
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 -- Geçersiz JSON ayarı RPC'yi düşürmez: fiyat yok sayılır, token sayıları yine döner.
 select case when pg_input_is_valid(value,'jsonb') and jsonb_typeof(value::jsonb)='object' then value::jsonb else null end into prices from public.app_settings where key='ai_model_prices';
 return (select jsonb_build_object(
   'calls', count(*),
   'input_tokens', coalesce(sum(input_tokens),0),
   'output_tokens', coalesce(sum(output_tokens),0),
   'cached_input_tokens', coalesce(sum(cached_input_tokens),0),
   -- Maliyet yalnızca fiyatı girilmiş modeller için toplanır (token × USD/1M token = mikro-USD); fiyatsız model 0 $ sayılmaz,
   -- `unpriced_calls` ile ayrıca raporlanır.
   'cost_micro_usd', case when prices is null then null else coalesce(sum(case when prices ? model then
      ((input_tokens - cached_input_tokens) * coalesce((prices->model->>'input_per_m_usd')::numeric,0)
       + cached_input_tokens * coalesce((prices->model->>'cached_input_per_m_usd')::numeric,0)
       + output_tokens * coalesce((prices->model->>'output_per_m_usd')::numeric,0)) end),0)::bigint end,
   'priced', prices is not null,
   'unpriced_calls', case when prices is null then count(*) else count(*) filter (where not (prices ? model)) end,
   'by_model', (select coalesce(jsonb_agg(to_jsonb(r) order by r.calls desc),'[]'::jsonb) from (select model, count(*) as calls, sum(input_tokens+output_tokens) as tokens from public.ai_usage where created_at >= since group by model) r)
  ) from public.ai_usage where created_at >= since);
end $$;
revoke all on function public.admin_ai_usage(integer) from public, anon, authenticated;
grant execute on function public.admin_ai_usage(integer) to authenticated, service_role;

-- 2) Usta yorum yanıtı: yalnızca yorumun ustası, bir kez, 600 karakter; herkese açık görünür (araştırma: haksız puan şikâyeti).
alter table public.reviews add column if not exists provider_reply text check (provider_reply is null or char_length(provider_reply) <= 600);
alter table public.reviews add column if not exists provider_replied_at timestamptz;
create or replace function public.review_reply(p_review_id uuid, p_reply text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reviews; reply text := btrim(coalesce(p_reply,''));
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into r from public.reviews where id=p_review_id for update;
 if r.id is null or not exists(select 1 from public.providers p where p.id=r.provider_id and p.user_id=auth.uid()) then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if r.provider_reply is not null then return jsonb_build_object('error','already_replied'); end if;
 if char_length(reply) < 2 or char_length(reply) > 600 then return jsonb_build_object('error','invalid_selection'); end if;
 update public.reviews set provider_reply=reply, provider_replied_at=now(), updated_at=now() where id=r.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'review',r.id,'review.reply','{}');
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.review_reply(uuid,text) from public, anon;
grant execute on function public.review_reply(uuid,text) to authenticated, service_role;

-- 3) FUWU Verified Reviews: herkese açık yorumlar yalnızca tamamlanmış siparişten gelir (verified_live), yayındaki usta için;
-- ustanın yanıtı da görünür. Örnek/sahte kayıt (order_id olmayan) hiçbir zaman sosyal kanıt olmaz.
create or replace function public.public_provider_reviews(p_provider_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'provider_id',r.provider_id,'rating',r.rating,'comment',r.comment,'created_at',r.created_at,
  'provider_reply',r.provider_reply,'provider_replied_at',r.provider_replied_at,'verified_live',true) order by r.created_at desc),'[]'::jsonb)
 from public.reviews r join public.commerce_orders o on o.id=r.order_id and o.status='COMPLETED'
 where r.provider_id=p_provider_id and public.provider_is_published(p_provider_id)
$$;
