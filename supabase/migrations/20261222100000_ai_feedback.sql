-- Fuwi geri bildirim döngüsü: kullanıcı cevabı "işe yaradı / yaramadı" diye işaretler; admin düzeltir, onaylı düzeltmeler
-- değerlendirme setine girer (docs/ai/AI_TRAINING_STRATEGY.md). Mesaj metni SAKLANMAZ: yalnızca kategori, risk, bilgi tabanı
-- kayıtları ve sebep. Yazma yalnızca sunucudan (service role, oran sınırı ve aynı-köken kontrolüyle); okuma yalnızca admin.
create table if not exists public.ai_feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  conversation_id uuid,
  verdict text not null check (verdict in ('up','down')),
  reason text check (reason is null or reason in ('yanlis_kategori','eksik_bilgi','yanlis_bilgi','guvenlik','anlasilmaz','diger')),
  detected_category text not null check (char_length(detected_category) <= 40),
  risk_level text check (risk_level is null or risk_level in ('LOW','MODERATE','HIGH','CRITICAL')),
  knowledge_refs text[] not null default '{}',
  degraded boolean not null default false,
  locale text not null default 'tr' check (locale in ('tr','en','ar','ru')),
  prompt_version text check (prompt_version is null or char_length(prompt_version) <= 40),
  -- Admin incelemesi: düzeltilmiş kategori ve onay durumu
  corrected_category text check (corrected_category is null or char_length(corrected_category) <= 40),
  review_status text not null default 'new' check (review_status in ('new','reviewed','accepted','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ai_feedback_created_idx on public.ai_feedback(created_at desc);
create index if not exists ai_feedback_review_idx on public.ai_feedback(review_status) where review_status = 'new';
create index if not exists ai_feedback_user_idx on public.ai_feedback(user_id);
create index if not exists ai_feedback_reviewed_by_idx on public.ai_feedback(reviewed_by);
alter table public.ai_feedback enable row level security;
revoke all on public.ai_feedback from anon, authenticated;
grant select, update (corrected_category, review_status, reviewed_by, reviewed_at) on public.ai_feedback to authenticated;
drop policy if exists ai_feedback_admin_select on public.ai_feedback;
create policy ai_feedback_admin_select on public.ai_feedback for select to authenticated using (public.current_user_is_admin());
drop policy if exists ai_feedback_admin_review on public.ai_feedback;
create policy ai_feedback_admin_review on public.ai_feedback for update to authenticated using (public.current_user_is_admin()) with check (public.current_user_is_admin());
comment on table public.ai_feedback is 'Fuwi cevap geri bildirimi (metinsiz). Insert yalnızca service role; admin okur ve düzeltir.';

-- Admin › Yapay zekâ paneli özeti: geri bildirim, kategori bazında memnuniyet, sebepler, inceleme kuyruğu, işaretli ek işler.
create or replace function public.admin_ai_feedback_summary(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days,30),1),365));
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 return jsonb_build_object(
   'total', (select count(*) from public.ai_feedback where created_at >= since),
   'up', (select count(*) from public.ai_feedback where created_at >= since and verdict = 'up'),
   'down', (select count(*) from public.ai_feedback where created_at >= since and verdict = 'down'),
   'degraded_down', (select count(*) from public.ai_feedback where created_at >= since and verdict = 'down' and degraded),
   'pending_review', (select count(*) from public.ai_feedback where review_status = 'new' and verdict = 'down'),
   'by_category', (select coalesce(jsonb_agg(to_jsonb(r) order by r.total desc), '[]'::jsonb) from (
      select detected_category as category, count(*) as total, count(*) filter (where verdict = 'down') as down
      from public.ai_feedback where created_at >= since group by detected_category) r),
   'reasons', (select coalesce(jsonb_agg(to_jsonb(r) order by r.n desc), '[]'::jsonb) from (
      select reason, count(*) as n from public.ai_feedback where created_at >= since and verdict = 'down' and reason is not null group by reason) r),
   'by_version', (select coalesce(jsonb_agg(to_jsonb(r) order by r.total desc), '[]'::jsonb) from (
      select coalesce(prompt_version, 'bilinmiyor') as version, count(*) as total, count(*) filter (where verdict = 'down') as down
      from public.ai_feedback where created_at >= since group by prompt_version) r),
   'usage_by_feature', (select coalesce(jsonb_agg(to_jsonb(r) order by r.calls desc), '[]'::jsonb) from (
      select feature, count(*) as calls, coalesce(sum(input_tokens + output_tokens), 0) as tokens from public.ai_usage where created_at >= since group by feature) r),
   'flagged_extras', (select count(*) from public.order_scope_changes where created_at >= since and flagged),
   'critical_analyses', (select count(*) from public.ai_analyses where created_at >= since and analysis_json->>'urgency' = 'emergency')
 );
end $$;
revoke all on function public.admin_ai_feedback_summary(integer) from public, anon, authenticated;
grant execute on function public.admin_ai_feedback_summary(integer) to authenticated, service_role;

-- İnceleme kuyruğu (metinsiz): admin düzeltilmiş kategoriyi işaretler.
create or replace function public.admin_ai_feedback_queue(p_limit integer default 50)
returns setof public.ai_feedback language sql stable security definer set search_path = '' as $$
  select * from public.ai_feedback
  where public.current_user_is_admin() and verdict = 'down' and review_status = 'new'
  order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;
revoke all on function public.admin_ai_feedback_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_ai_feedback_queue(integer) to authenticated, service_role;
