-- Acil iş sayacı (23 Aralık 2026): acil taleplerde ustanın yanıt süresi sayılır ve izlenir.
-- Acil = randevu başlangıcı siparişin oluşturulmasından 3 saat içinde (müşteri "hemen" istemiş). Yanıt süresi =
-- siparişin onaylanmasından (CONFIRMED olayı) ustanın "yola çıktım" demesine (PROVIDER_ON_THE_WAY olayı) kadar geçen
-- dakika. Hedef 30 dakika. Veri order_status_events'ten gelir; yeni sütun yok, mevcut siparişler geriye dönük sayılır.

create or replace function public.provider_quality_snapshot(p_provider_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not (
    exists(select 1 from public.providers where id = p_provider_id and user_id = auth.uid())
    or public.current_user_is_admin()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return (
    with urgent as (
      select o.id,
             (select min(e.created_at) from public.order_status_events e where e.order_id = o.id and e.status = 'CONFIRMED') as confirmed_at,
             (select min(e.created_at) from public.order_status_events e where e.order_id = o.id and e.status = 'PROVIDER_ON_THE_WAY') as on_the_way_at
      from public.commerce_orders o
      where o.provider_id = p_provider_id
        and o.created_at >= now() - interval '90 days'
        and o.status not in ('PENDING_PAYMENT', 'PAYMENT_FAILED')
        and o.starts_at - o.created_at < interval '3 hours'
    ),
    urgent_stats as (
      select count(*) as urgent_count,
             count(*) filter (where on_the_way_at is not null and confirmed_at is not null) as urgent_responded,
             round(percentile_cont(0.5) within group (order by extract(epoch from (on_the_way_at - confirmed_at)) / 60)
                   filter (where on_the_way_at is not null and confirmed_at is not null))::integer as urgent_median_minutes,
             count(*) filter (where on_the_way_at is not null and confirmed_at is not null and on_the_way_at - confirmed_at > interval '30 minutes') as urgent_late_count
      from urgent
    )
    select jsonb_build_object(
      'window_days', 90,
      'completed_count', count(*) filter (where o.status = 'COMPLETED'),
      'cancelled_count', count(*) filter (where o.status in ('CANCELLED', 'REFUND_PENDING', 'REFUNDED')),
      'disputed_count', count(*) filter (where o.status = 'DISPUTED'),
      'arrival_checked_count', count(*) filter (where o.arrival_verified_at is not null),
      'on_time_count', count(*) filter (where o.arrival_verified_at is not null and o.arrival_verified_at <= o.starts_at + interval '15 minutes'),
      'rating_avg', (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.provider_id = p_provider_id),
      'review_count', (select count(*) from public.reviews r where r.provider_id = p_provider_id),
      'urgent_count', (select urgent_count from urgent_stats),
      'urgent_responded', (select urgent_responded from urgent_stats),
      'urgent_median_minutes', (select urgent_median_minutes from urgent_stats),
      'urgent_late_count', (select urgent_late_count from urgent_stats)
    )
    from public.commerce_orders o
    where o.provider_id = p_provider_id
      and o.created_at >= now() - interval '90 days'
      and o.status <> 'PENDING_PAYMENT'
      and o.status <> 'PAYMENT_FAILED'
  );
end
$$;

revoke all on function public.provider_quality_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.provider_quality_snapshot(uuid) to authenticated;
comment on function public.provider_quality_snapshot(uuid) is 'Usta güven karnesi; 23 Aralık: acil iş sayacı (urgent_*) eklendi. Sahibi ya da admin.';

-- Olay sorgusu için indeks (her yabancı anahtarın indeksi kuralı; order_status_events(order_id, status)).
create index if not exists order_status_events_order_status_idx on public.order_status_events (order_id, status, created_at);
