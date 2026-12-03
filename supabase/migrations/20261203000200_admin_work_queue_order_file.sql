-- Admin operasyon merkezi:
-- 1) admin_work_queue: "şimdi neyle ilgilenmeliyim?" sorusunun tek çağrılık cevabı (bekleyen başvuru, belge,
--    yayın incelemesi, uyuşmazlık, geciken iş, iade, destek) ve günün özeti.
-- 2) admin_order_file: bir siparişin dosyası; denetim kayıtlarından zaman çizelgesi, iletişim sayıları ve
--    müşteri puanı. Sipariş yazışması yalnızca uyuşmazlıkta (KVKK: uyuşmazlık çözümü amacı) okunur ve her okuma kayda geçer.
begin;

create function public.admin_work_queue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_today timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
begin
 if auth.uid() is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 return jsonb_build_object(
  'applications',(select count(*) from public.provider_applications where status='pending'),
  'documents',(select count(*) from public.provider_document_versions where superseded_at is null and status in ('uploaded','in_review')),
  'publication',(select count(*) from public.provider_publication_reviews where status='pending_review'),
  'disputes',(select count(*) from public.commerce_orders where status='DISPUTED'),
  'overdue',(select count(*) from public.commerce_orders where status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS') and ends_at<now()),
  'awaiting_confirmation',(select count(*) from public.commerce_orders where status='IN_PROGRESS' and service_completed_at is not null and service_completed_at<now()-interval '24 hours'),
  'refunds',(select count(*) from public.commerce_orders where payment_status='REFUND_PENDING'),
  'support',(select count(*) from public.support_messages where status='new'),
  'orders_today',(select count(*) from public.commerce_orders where created_at>=v_today and status<>'PENDING_PAYMENT'),
  'gmv_today_minor',(select coalesce(sum(total_minor),0) from public.commerce_orders where created_at>=v_today and payment_status='PAID'),
  'active_now',(select count(*) from public.commerce_orders where status in ('PROVIDER_ON_THE_WAY','IN_PROGRESS')),
  'generated_at',now());
end $$;

create function public.admin_order_file(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_messages jsonb; v_readable boolean;
begin
 if auth.uid() is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 if o.id is null then return jsonb_build_object('error','order_not_found'); end if;
 v_readable := o.status='DISPUTED';
 if v_readable then
  select coalesce(jsonb_agg(jsonb_build_object('side',m.sender_side,'body',m.body,'created_at',m.created_at) order by m.created_at),'[]'::jsonb)
   into v_messages from (select * from public.order_messages where order_id=o.id order by created_at limit 500) m;
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata)
  values(auth.uid(),'order',o.id,'admin.order.chat_viewed',jsonb_build_object('messages',jsonb_array_length(v_messages)));
 end if;
 return jsonb_build_object(
  'order',jsonb_build_object('id',o.id,'status',o.status,'payment_status',o.payment_status,'payment_method',o.payment_method,
   'service_name',o.service_name,'provider_id',o.provider_id,'provider_name',o.provider_name,'customer_id',o.customer_id,
   'district_name',o.district_name,'starts_at',o.starts_at,'ends_at',o.ends_at,'total_minor',o.total_minor,'commission_minor',o.commission_minor,
   'created_at',o.created_at,'updated_at',o.updated_at,'service_completed_at',o.service_completed_at,'customer_confirmed_at',o.customer_confirmed_at,
   'arrival_verified_at',o.arrival_verified_at),
  'timeline',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'created_at',a.created_at,'metadata',a.metadata,
    'actor',case when a.actor_user_id is null then 'system' when a.actor_user_id=o.customer_id then 'customer'
     when exists(select 1 from public.providers p where p.id=o.provider_id and p.user_id=a.actor_user_id) then 'provider' else 'admin' end) order by a.created_at)
   from (select * from public.audit_logs where entity_id=o.id order by created_at desc limit 300) a),'[]'::jsonb),
  'message_count',(select count(*) from public.order_messages where order_id=o.id),
  'call_count',(select count(*) from public.order_call_requests where order_id=o.id),
  'customer_rating',(select jsonb_build_object('rating',r.rating,'tags',r.tags) from public.customer_ratings r where r.order_id=o.id),
  'messages',v_messages,
  'messages_readable',v_readable);
end $$;

revoke all on function public.admin_work_queue() from public, anon;
revoke all on function public.admin_order_file(uuid) from public, anon;
grant execute on function public.admin_work_queue() to authenticated;
grant execute on function public.admin_order_file(uuid) to authenticated;

commit;
