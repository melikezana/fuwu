-- Usta izin günü ekleme (kurucu kararı, 30 Aralık): Fuwi'ye "cuma izinliyim" diyen usta, önizlemeyi onaylayınca
-- yalnızca o gün(ler) izin olarak eklenir. partner_save_calendar takvimin tamamını yeniden yazar ve profili
-- yeniden yayın incelemesine düşürür; izin günü müşteriye sunulan içeriği değiştirmediği, yalnızca uygunluğu
-- azalttığı için bu dar yol yayın durumuna DOKUNMAZ. Çalışma saati değişikliği eskisi gibi incelemeye girer.
-- Sınırlar: yalnızca profil sahibi (yönetici dahil başkası çağıramaz), çağrı başına 1-7 gün, bugünden (İstanbul)
-- en fazla 60 gün ileri, toplam 100 izin günü, dakikada 20 çağrı. Var olan gün yeniden eklenmez (tekrar güvenli).
-- Mevcut randevular iptal edilmez; izin günü yalnızca yeni randevu alınmasını kapatır.

create function public.partner_add_time_off(p_provider_id uuid, p_days jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p public.providers; today date := (pg_catalog.now() at time zone 'Europe/Istanbul')::date; added jsonb; fresh integer; total integer;
begin
 select * into p from public.providers where id=p_provider_id for update;
 if auth.uid() is null or p.id is null or p.user_id is distinct from auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
 if pg_catalog.jsonb_typeof(p_days) is distinct from 'array' or pg_catalog.jsonb_array_length(p_days) not between 1 and 7
   or exists(select 1 from pg_catalog.jsonb_array_elements(p_days) d where pg_catalog.jsonb_typeof(d) is distinct from 'string' or (d#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$')
 then raise exception 'invalid_days' using errcode='22023'; end if;
 if exists(select 1 from pg_catalog.jsonb_array_elements_text(p_days) d where d::date < today or d::date > today + 60) then raise exception 'invalid_days' using errcode='22023'; end if;
 if not (public.consume_user_rate_limit('partner:time_off',20,60000)->>'allowed')::boolean then raise exception 'rate_limit' using errcode='P0001'; end if;
 select count(*) into total from public.provider_time_off where provider_id=p.id;
 select count(distinct d::date) into fresh from pg_catalog.jsonb_array_elements_text(p_days) d
  where not exists(select 1 from public.provider_time_off t where t.provider_id=p.id and t.day=d::date);
 if total + fresh > 100 then raise exception 'invalid_days' using errcode='22023'; end if;
 with ins as (
  insert into public.provider_time_off(provider_id,day)
  select distinct p.id,d::date from pg_catalog.jsonb_array_elements_text(p_days) d
  on conflict(provider_id,day) do nothing returning day
 ) select coalesce(pg_catalog.jsonb_agg(day order by day),'[]'::jsonb) into added from ins;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata)
 values(auth.uid(),'provider',p.id,'provider.time_off_added',pg_catalog.jsonb_build_object('days',added,'publication_review_required',false));
 return pg_catalog.jsonb_build_object('added',added);
end $$;
revoke all on function public.partner_add_time_off(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.partner_add_time_off(uuid,jsonb) to authenticated;
comment on function public.partner_add_time_off(uuid,jsonb) is 'Usta kendi takvimine izin günü ekler; çalışma saatine ve yayın incelemesine dokunmaz.';
notify pgrst,'reload schema';
