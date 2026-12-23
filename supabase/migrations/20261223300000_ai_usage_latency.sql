-- AI denetimi (23 Aralık 2026): model çağrılarında gecikme ve sonuç ölçümü. ai_usage yalnızca başarılı çağrıları ve
-- jeton sayısını tutuyordu; hata oranı ve gecikme ölçülemiyordu. Hata satırları jeton 0 ile yazılır.
alter table public.ai_usage
  add column if not exists latency_ms integer check (latency_ms is null or latency_ms between 0 and 600000),
  add column if not exists outcome text not null default 'ok' check (outcome in ('ok','error','timeout','fallback')),
  add column if not exists error_code text check (error_code is null or char_length(error_code) <= 60);
comment on column public.ai_usage.outcome is 'ok: başarılı; error: sağlayıcı/şema hatası; timeout: süre aşımı; fallback: kural katmanına düşüldü.';
create index if not exists ai_usage_outcome_idx on public.ai_usage (outcome, created_at desc);

-- Admin özeti: gecikme p50/p95 ve hata oranı (metin yok).
create or replace function public.admin_ai_latency_summary(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days,30),1),365));
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 return (select jsonb_build_object(
   'calls', count(*),
   'ok', count(*) filter (where outcome = 'ok'),
   'errors', count(*) filter (where outcome in ('error','timeout')),
   'fallbacks', count(*) filter (where outcome = 'fallback'),
   'p50_ms', percentile_cont(0.5) within group (order by latency_ms) filter (where outcome = 'ok' and latency_ms is not null),
   'p95_ms', percentile_cont(0.95) within group (order by latency_ms) filter (where outcome = 'ok' and latency_ms is not null),
   'by_error', (select coalesce(jsonb_agg(to_jsonb(r) order by r.n desc), '[]'::jsonb) from (
      select coalesce(error_code, 'bilinmiyor') as error_code, count(*) as n from public.ai_usage u2 where u2.created_at >= since and u2.outcome <> 'ok' group by error_code) r)
 ) from public.ai_usage where created_at >= since);
end $$;
revoke all on function public.admin_ai_latency_summary(integer) from public, anon, authenticated;
grant execute on function public.admin_ai_latency_summary(integer) to authenticated, service_role;
comment on function public.admin_ai_latency_summary(integer) is 'Admin: model gecikme (p50/p95) ve hata oranı; metin yok.';

-- Maliyet özeti yalnızca başarılı çağrıları sayar (hata/yedek satırları jeton taşımaz; "calls" maliyet çağrısıdır).
create or replace function public.admin_ai_usage(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days,30),1),365)); prices jsonb;
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 select case when pg_input_is_valid(value,'jsonb') and jsonb_typeof(value::jsonb)='object' then value::jsonb else null end into prices from public.app_settings where key='ai_model_prices';
 return (select jsonb_build_object(
   'calls', count(*),
   'input_tokens', coalesce(sum(input_tokens),0),
   'output_tokens', coalesce(sum(output_tokens),0),
   'cached_input_tokens', coalesce(sum(cached_input_tokens),0),
   'cost_micro_usd', case when prices is null then null else coalesce(sum(case when prices ? model then
      ((input_tokens - cached_input_tokens) * coalesce((prices->model->>'input_per_m_usd')::numeric,0)
       + cached_input_tokens * coalesce((prices->model->>'cached_input_per_m_usd')::numeric,0)
       + output_tokens * coalesce((prices->model->>'output_per_m_usd')::numeric,0)) end),0)::bigint end,
   'priced', prices is not null,
   'unpriced_calls', case when prices is null then count(*) else count(*) filter (where not (prices ? model)) end,
   'by_model', (select coalesce(jsonb_agg(to_jsonb(r) order by r.calls desc),'[]'::jsonb) from (select model, count(*) as calls, sum(input_tokens+output_tokens) as tokens from public.ai_usage where created_at >= since and outcome = 'ok' group by model) r)
  ) from public.ai_usage where created_at >= since and outcome = 'ok');
end $$;
revoke all on function public.admin_ai_usage(integer) from public, anon, authenticated;
grant execute on function public.admin_ai_usage(integer) to authenticated, service_role;
