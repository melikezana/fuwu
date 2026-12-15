-- Usta yorum yanıtı moderasyonu: admin, müşteriyi suçlayan/uygunsuz yanıtı yorumun kendisine dokunmadan kaldırır.
create or replace function public.admin_clear_review_reply(p_review_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reviews; reason text := left(btrim(coalesce(p_reason,'')), 200);
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 select * into r from public.reviews where id=p_review_id for update;
 if r.id is null then return jsonb_build_object('error','not_found'); end if;
 if r.provider_reply is null then return jsonb_build_object('error','no_reply'); end if;
 update public.reviews set provider_reply=null, provider_replied_at=null, updated_at=now() where id=r.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata)
  values(auth.uid(),'review',r.id,'review.reply_cleared',jsonb_build_object('reason',nullif(reason,'')));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.admin_clear_review_reply(uuid,text) from public, anon, authenticated;
grant execute on function public.admin_clear_review_reply(uuid,text) to authenticated, service_role;
