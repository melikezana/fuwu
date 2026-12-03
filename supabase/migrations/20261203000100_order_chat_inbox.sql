-- Usta paneli ve müşteri için mesaj kutusu: yazışmaya açık ya da mesajı olan siparişler,
-- son mesaj ve okunmamış sayısıyla. Müşterinin adı/numarası ustaya dönmez ("Müşteri" yazılır).
begin;

create function public.order_chat_inbox() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid := auth.uid();
begin
 if v_uid is null then raise exception 'unauthorized' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object(
    'order_id',x.id,'service_name',x.service_name,'starts_at',x.starts_at,'status',x.status,'side',x.side,
    'other_name',x.other_name,'open',x.open,'last_body',x.last_body,'last_at',x.last_at,'last_side',x.last_side,'unread',x.unread
   ) order by x.sort_at desc)
  from (
   select o.id,o.service_name,o.starts_at,o.status,s.side,
    case when s.side='customer' then o.provider_name else 'Müşteri' end as other_name,
    fuwu_private.chat_open(o) as open,lm.body as last_body,lm.created_at as last_at,lm.sender_side as last_side,
    (select count(*) from public.order_messages m where m.order_id=o.id and m.read_at is null and m.sender_side<>s.side)::integer as unread,
    coalesce(lm.created_at,o.starts_at) as sort_at
   from public.commerce_orders o
   cross join lateral (select case when o.customer_id=v_uid then 'customer' else 'provider' end as side) s
   left join lateral (select m.body,m.created_at,m.sender_side from public.order_messages m where m.order_id=o.id order by m.created_at desc limit 1) lm on true
   where (o.customer_id=v_uid or o.provider_id in (select p.id from public.providers p where p.user_id=v_uid))
    and (fuwu_private.chat_open(o) or lm.created_at is not null)
   order by coalesce(lm.created_at,o.starts_at) desc
   limit 50
  ) x),'[]'::jsonb);
end $$;

revoke all on function public.order_chat_inbox() from public, anon;
grant execute on function public.order_chat_inbox() to authenticated;

commit;
