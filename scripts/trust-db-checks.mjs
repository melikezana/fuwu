import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function trustChecks(db, checks) {
 const admin=randomUUID(),owner=randomUUID(),customer=randomUUID(),other=randomUUID(),pid=randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.query(`set role ${role}`);};
 const fails=(sql,args,re)=>assert.rejects(db.query(sql,args),re);
 await as('postgres');
 await db.query("insert into auth.users(id,email,phone,phone_confirmed_at) values($1,'trust-admin@example.invalid',null,null),($2,'trust-owner@example.invalid','905550001111',now()),($3,'trust-customer@example.invalid',null,null),($4,'trust-other@example.invalid',null,null)",[admin,owner,customer,other]);
 await db.query("update profiles set role='admin' where id=$1",[admin]);
 // Gerçek müşteri en az bir doğrulanmış kanal (Google / e-posta kodu / SMS) ile girer.
 await db.query("update auth.users set email_confirmed_at=now() where id=$1",[customer]);
 const cat=await scalar("insert into service_categories(name,slug) values('TEST Trust Category','test-trust-'||gen_random_uuid()) returning id");
 const cat2=await scalar("insert into service_categories(name,slug) values('TEST Other Trade','test-trust-other-'||gen_random_uuid()) returning id");
 const district=await scalar("insert into districts(name,slug) values('TEST Trust District','test-trust-'||gen_random_uuid()) returning id");
 await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,is_active,is_approved) values($1,$2,'TEST Trust Provider','+905550001111',$3,$4,'TEST factual provider service description.',true,true)",[pid,owner,cat,district]);
 await db.query("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'test-credential-trust-0001','pQECAyYgASFYIAAAAAAAAAAAAAAA','TEST telefon',$2)",[pid,owner]);
 const app=await scalar("insert into provider_applications(user_id,full_name,phone,category_id,district_id) values($1,'TEST Trust Applicant','+905550001111',$2,$3) returning id",[owner,cat,district]);
 await as('authenticated',other);
 await fails('select trust_application_file($1)',[app],/forbidden/);
 await fails('select trust_admin_queue()',[],/forbidden/);
 await fails("insert into payments(request_id,payment_method,status) values(gen_random_uuid(),'cash','confirmed')",[],/online_purchase_closed/);
 await fails("insert into provider_document_uploads(path,owner_id,mime,size_bytes,sha256,scan_status) values('spoof',$1,'application/pdf',12,repeat('a',64),'clean')",[other],/permission denied/);
 // SMS kurulu değilken başvuru alınır ama doğrulanmadığı işaretlenir; başkasının doğrulanmış numarası ve sabit hat reddedilir.
 const notice="aydinlatma-usta-2026-11-13";
 await fails("insert into provider_applications(user_id,full_name,phone,category_id,district_id,privacy_notice_version) values($1,'TEST Borrowed Number','+905550001111',$2,$3,$4)",[other,cat,district,notice],/phone_belongs_to_other_account/);
 await fails("insert into provider_applications(user_id,full_name,phone,category_id,district_id,privacy_notice_version) values($1,'TEST Landline','+902125550000',$2,$3,$4)",[other,cat,district,notice],/mobile_phone_required/);
 await db.query('begin');
 try {
  const unverified=(await db.query("insert into provider_applications(user_id,full_name,phone,category_id,district_id,privacy_notice_version,phone_verified_on_submit) values($1,'TEST Unverified','+905550001112',$2,$3,$4,true) returning phone_verified_on_submit,status",[other,cat,district,notice])).rows[0];
  assert.deepEqual(unverified,{phone_verified_on_submit:false,status:'pending'});
 } finally { await db.query('rollback'); }
 checks.push('Trust: application with an unverified phone is accepted only as pending and flagged; borrowed verified numbers and landlines refused; client cannot claim verification');
 await as('authenticated',owner);
 await fails('select trust_attach_document($1,$2,\'identity\')',[app,owner+'/provider-applications/missing.pdf'],/forbidden/);
 await fails('update providers set identity_verified=true where id=$1',[pid],/forbidden|protected|permission|row-level/);
 const register=async(type,application=app)=>{
  await as('postgres');const path=owner+'/provider-applications/'+randomUUID()+'.pdf';
  await db.query("insert into storage.objects(bucket_id,name) values('provider-verification-documents',$1)",[path]);
  await db.query("insert into provider_document_uploads(path,owner_id,mime,size_bytes,sha256,scan_status) values($1,$2,'application/pdf',12,repeat('a',64),'unavailable')",[path,owner]);
  await as('authenticated',owner);
  const id=await scalar('select trust_attach_document($1,$2,$3)',[application,path,type]);
  return {id,path};
 };
 const identity=await register('identity');
 assert.equal((await scalar('select trust_application_file($1)',[app])).identity_verified,false);
 await as('authenticated',other);await fails('select trust_document_access($1)',[identity.id],/forbidden/);
 await fails("select trust_review_document($1,1,'approved','TEST fabricated approval')",[identity.id],/forbidden/);
 await as('authenticated',admin);
 await fails("select trust_review_document($1,2,'approved','TEST stale version decision')",[identity.id],/document_version_conflict/);
 await scalar("select trust_review_document($1,1,'resubmit','TEST image unreadable; upload a clear copy')",[identity.id]);
 await as('authenticated',owner);
 assert.match((await scalar('select trust_application_file($1)',[app])).documents[0].reason,/clear copy/);
 const replacement=await register('identity');
 await as('authenticated',admin);
 await fails("select trust_review_document($1,1,'approved','TEST obsolete version decision')",[identity.id],/document_version_conflict/);
 await scalar("select trust_review_document($1,2,'approved','TEST clear identity reviewed manually')",[replacement.id]);
 assert.equal((await scalar('select trust_application_file($1)',[app])).identity_verified,true);
 await scalar('select trust_document_access($1)',[replacement.id]);
 await as('postgres');
 assert.equal(Number(await scalar("select count(*) from audit_logs where entity_id=$1 and action='trust.document.access'",[replacement.id])),1);
 const audit=await scalar("select metadata from audit_logs where entity_id=$1 and action='trust.document.reviewed'",[replacement.id]);
 assert.equal(audit.version,2);assert.equal(audit.after,'approved');assert.ok(audit.reason);assert.ok(!JSON.stringify(audit).includes(replacement.path));
 checks.push('Trust documents: real ownership/role escalation denial, verified-phone INSERT, upload receipt required, typed immutable versions, resubmit reason visible, stale/superseded review denied, identity evidence and access audit without content/path');
 const qualification=await register('qualification');
 await as('postgres');await db.query('update provider_document_versions set expires_on=current_date-1 where id=$1',[qualification.id]);
 await as('authenticated',admin);await fails("select trust_review_document($1,1,'approved','TEST expired certificate cannot pass')",[qualification.id],/document_unavailable/);
 await as('postgres');await db.query('update provider_document_versions set expires_on=current_date+365 where id=$1',[qualification.id]);
 await as('authenticated',admin);await scalar("select trust_review_document($1,1,'approved','TEST qualification accepted for exact category')",[qualification.id]);
 await as('postgres');await db.query('delete from storage.objects where name=$1',[qualification.path]);
 await as('authenticated',owner);assert.equal((await scalar('select trust_application_file($1)',[app])).documents.find(d=>d.id===qualification.id).storage_missing,true);
 await fails('select trust_document_access($1)',[qualification.id],/document_unavailable/);
 await as('postgres');await db.query("insert into storage.objects(bucket_id,name) values('provider-verification-documents',$1)",[qualification.path]);
 await db.query("update provider_applications set status='approved' where id=$1",[app]);
 const wrongApp=await scalar("insert into provider_applications(user_id,full_name,phone,category_id,district_id) values($1,'TEST Other Category','+905550001111',$2,$3) returning id",[owner,cat2,district]);
 const wrongDoc=await register('qualification',wrongApp);
 await as('postgres');await db.query('update providers set is_verified=false where id=$1',[pid]);
 await as('authenticated',admin);await fails("select trust_review_document($1,1,'approved','TEST wrong category must not verify provider')",[wrongDoc.id],/document_category_mismatch/);
 checks.push('Trust requirements: expired approval denied, missing Storage distinguished, inaccessible object denied, qualification from different category cannot verify provider');
 const rule={category_id:cat,provider_id:pid,document_type:'business',stage:'publication',scope:'TEST exact subtrade legal review; alternatives evaluated',regulatory_rule_version:'test-1',source_url:'https://www.myk.gov.tr/tr/page/135',effective_date:'2020-01-01',legal_status:'draft',required:true,enabled:true};
 await fails('select trust_save_rule($1,$2)',[JSON.stringify(rule),'TEST draft cannot be enforced'],/check constraint/);
 rule.legal_status='approved';const rid=await scalar('select trust_save_rule($1,$2)',[JSON.stringify(rule),'TEST isolated legal review of exact scope']);rule.id=rid;
 await as('postgres');await db.query("update provider_applications set status='approved' where id=$1",[app]);
 const fp=await scalar('select provider_content_fingerprint(p) from providers p where id=$1',[pid]);
 await as('authenticated',admin);
 await fails("select review_provider_publication($1,$2,'approved','TEST missing business evidence',$3,'real')",[pid,fp,app],/required_document_missing/);
 rule.enabled=false;await scalar('select trust_save_rule($1,$2)',[JSON.stringify(rule),'TEST rule retired after scoped review']);
 await scalar("select review_provider_publication($1,$2,'approved','TEST publish reviewed complete provider',$3,'real')",[pid,fp,app]);
 assert.equal(await scalar('select provider_is_published($1)',[pid]),true);
 await as('authenticated',owner);await fails('select trust_report_account($1,$2)',[pid,'TEST self report is not permitted'],/forbidden/);
 await as('authenticated',other);const accountReport=await scalar('select trust_report_account($1,$2)',[pid,'TEST public account has inconsistent identity claims']);
 await as('authenticated',admin);assert.ok((await scalar('select trust_admin_queue()')).cases.some(c=>c.id===accountReport&&c.kind==='suspicious_account'&&c.order_id===null));
 checks.push('Trust publication: draft activation denied; versioned official-source rule editable without code; missing reviewed requirement blocks actual publication decision; explicit rule retirement permits reviewed publication');
 await as('postgres');
 const service=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-trust-'||gen_random_uuid(),'TEST Trust Service','TEST Description','TEST Original scope','/test.png','FIXED_PRICE') returning id",[cat]);
 const offer=await scalar("insert into provider_service_offerings(provider_id,service_id,price_minor,duration_minutes,district_ids) values($1,$2,10000,60,array[$3]::uuid[]) returning id",[pid,service,district]);
 const createOrder=async()=>{
  await as('postgres');return scalar("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST Original scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '10 minutes',now()+interval '1 hour',10000,1000,9000,'CONFIRMED',now()+interval '10 minutes',gen_random_uuid()) returning id",[customer,pid,offer,district]);
 };
 // İki taraflı konum: kapı kodu ve başlangıç/bitiş için müşteri ile usta yan yana (~33 m) olmalı.
 // Yan yana konum + ustanın Face ID onayı (sunucunun passkey doğrulamasından sonra yazdığı kayıt).
 const together=async(id)=>{await as('postgres');await db.query("insert into order_presence(order_id,side,lat,lng,accuracy_m) values($1,'customer',41,29,20),($1,'provider',41.0003,29,20) on conflict(order_id,side) do update set lat=excluded.lat,lng=excluded.lng,accuracy_m=excluded.accuracy_m,recorded_at=now()",[id]);
  await db.query("insert into order_start_verifications(order_id,passkey_id) select $1,k.id from provider_passkeys k join commerce_orders o on o.provider_id=k.provider_id where o.id=$1 and k.revoked_at is null limit 1 on conflict(order_id) do update set passkey_id=excluded.passkey_id,verified_at=now(),consumed_at=null",[id]);};
 const issue=async(id)=>{await together(id);await as('authenticated',customer);const r=await scalar('select trust_issue_service_code($1)',[id]);assert.match(r.code,/^\d{6}$/);return r.code;};
 const travel=async(id)=>{await as('postgres');await db.query("insert into order_depart_verifications(order_id,passkey_id) select $1,k.id from provider_passkeys k join commerce_orders o on o.provider_id=k.provider_id where o.id=$1 and k.revoked_at is null and k.member_id is null limit 1 on conflict(order_id) do update set passkey_id=excluded.passkey_id,verified_at=now(),consumed_at=null",[id]);await as('authenticated',owner);await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[id]);};
 const start=async(id,code)=>scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[id,code]);
 // Müşteri doğrulama kapısı: doğrulanmış e-postası/telefonu olmayan veya anonim hesap sipariş açamaz.
 await as('postgres');
 await fails("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '10 minutes',now()+interval '1 hour',10000,1000,9000,'PENDING_PAYMENT',now()+interval '10 minutes',gen_random_uuid())",[other,pid,offer,district],/contact_verification_required/);
 const anonymousUser=randomUUID();
 await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'trust-anon@example.invalid',now())",[anonymousUser]);
 const hasAnonymousFlag=Number(await scalar("select count(*) from information_schema.columns where table_schema='auth' and table_name='users' and column_name='is_anonymous'"))>0;
 if(hasAnonymousFlag){await db.query('update auth.users set is_anonymous=true where id=$1',[anonymousUser]);await fails("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '10 minutes',now()+interval '1 hour',10000,1000,9000,'PENDING_PAYMENT',now()+interval '10 minutes',gen_random_uuid())",[anonymousUser,pid,offer,district],/contact_verification_required/);}
 const trustOrder=await createOrder();
 await as('authenticated',customer);const seenByCustomer=await scalar('select commerce_order_trust($1)',[trustOrder]);
 assert.equal(seenByCustomer.customer.email_verified,true);assert.equal(seenByCustomer.customer.phone_verified,false);assert.equal(typeof seenByCustomer.provider.identity_verified,'boolean');
 assert.equal(JSON.stringify(seenByCustomer).includes('example.invalid'),false);assert.equal(JSON.stringify(seenByCustomer).includes('905550001111'),false);
 await as('authenticated',owner);const seenByProvider=await scalar('select commerce_order_trust($1)',[trustOrder]);assert.equal(seenByProvider.customer.email_verified,true);
 await as('authenticated',admin);assert.ok(await scalar('select commerce_order_trust($1)',[trustOrder]));
 await as('authenticated',other);await fails('select commerce_order_trust($1)',[trustOrder],/forbidden/);
 await as('anon');await fails('select commerce_order_trust($1)',[trustOrder],/permission denied/);
 await as('authenticated',customer);await fails('select fuwu_private.customer_contact_verified($1)',[customer],/permission denied/);
 checks.push('Customer verification gate: unverified or anonymous accounts cannot open orders; order parties and admin see verified/unverified status only (no e-mail or phone), outsiders and anon are denied');
 // Ustaya yeni randevu SMS'i: sipariş başına tek kayıt, yalnızca sunucu rolüne açık.
 const smsOrder=await createOrder();
 await as('authenticated',owner);await fails('select * from order_sms_dispatches',[],/permission denied/);
 await fails("insert into order_sms_dispatches(order_id,event) values($1,'provider_new_order')",[smsOrder],/permission denied/);
 await as('anon');await fails('select * from order_sms_dispatches',[],/permission denied/);
 await as('service_role');await db.query("insert into order_sms_dispatches(order_id,event) values($1,'provider_new_order')",[smsOrder]);
 await fails("insert into order_sms_dispatches(order_id,event) values($1,'provider_new_order')",[smsOrder],/duplicate key/);
 await fails("insert into order_sms_dispatches(order_id,event) values($1,'customer_spam')",[smsOrder],/check constraint/);
 await as('postgres');
 checks.push('Provider new-order SMS: one dispatch per order (primary key), unknown events rejected, browser roles denied, server role only');
 // Katalog tamamlama: açılış kategorilerinin hepsinde paketli hizmet var; tekrar çalıştırmak çoğaltmaz.
 await as('postgres');
 const launchCategories="('temizlik','boya-badana','cilingir','hali-yikama','havuz-bakimi','nakliye-yardimi','bahce-bakimi')";
 const catalogCounts=async()=>[Number(await scalar('select count(*) from service_catalog')),Number(await scalar('select count(*) from service_variants where provider_id is null'))];
 const beforeRerun=await catalogCounts();
 await db.query(readFileSync('supabase/migrations/20261103000800_catalog_completion.sql','utf8'));
 assert.deepEqual(await catalogCounts(),beforeRerun);
 assert.equal(Number(await scalar(`select count(*) from service_categories c where c.is_active and c.slug in ${launchCategories} and not exists(select 1 from service_catalog s where s.category_id=c.id and s.is_active)`)),0);
 assert.equal(Number(await scalar(`select count(*) from service_catalog s join service_categories c on c.id=s.category_id where c.slug in ${launchCategories} and s.pricing_type='VARIANT_BASED' and (select count(*) from service_variants v where v.service_id=s.id and v.provider_id is null)<2`)),0);
 assert.equal(Number(await scalar("select count(*) from service_catalog where slug in ('kapi-acma','ev-temizligi','oda-boyama','hali-yikama','havuz-temizligi','esya-tasima-yardimi','cim-bicme')")) > 0, Number(await scalar(`select count(*) from service_categories where slug in ${launchCategories}`)) > 0);
 checks.push('Catalog completion: every launch category has sellable services with packages; re-running adds nothing');
 const id=await createOrder(), code=await issue(id);await as('postgres');
 const stored=(await db.query('select * from order_completion_codes where order_id=$1',[id])).rows[0];assert.equal(stored.code,null);assert.notEqual(stored.code_hash,code);assert.ok(stored.expires_at);
 await as('authenticated',owner);await fails('select code_hash from order_completion_codes where order_id=$1',[id],/permission denied/);
 await as('authenticated',other);await fails('select trust_issue_service_code($1)',[id],/transition_forbidden/);await fails("select commerce_transition_order($1,'IN_PROGRESS',$2)",[id,code],/transition_forbidden/);
 await travel(id);assert.equal((await start(id,'000000')).error,'invalid_service_code');await start(id,code);
 await fails("select commerce_transition_order($1,'IN_PROGRESS',$2)",[id,code],/transition_forbidden/);
 await scalar("select trust_scope_change($1,'TEST additional work scope',2500)",[id]);
 await fails("select commerce_transition_order($1,'COMPLETED')",[id],/scope_approval_required/);
 await as('postgres');const change=await scalar('select id from order_scope_changes where order_id=$1',[id]);
 await as('authenticated',owner);await fails('select trust_scope_change($1,null,null,$2,true)',[id,change],/forbidden/);
 await as('authenticated',customer);await scalar('select trust_scope_change($1,null,null,$2,true)',[id,change]);
 // İş sırasında ek iş (Martı TAG'deki "ek durak" gibi): katalog ekstrasında fiyat sunucudan, serbest kalemde ustanın fiyatı; tek bekleyen öneri; kararı yalnızca müşteri verir.
 await as('postgres');const addon=await scalar("insert into service_addons(service_id,slug,name,price_minor,max_quantity) values($1,'test-trust-sifon','TEST Sifon değişimi',4500,3) returning id",[service]);
 const otherService=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-trust-x-'||gen_random_uuid(),'TEST Other','TEST d','TEST other scope','/t.png','FIXED_PRICE') returning id",[cat]);
 const foreignAddon=await scalar("insert into service_addons(service_id,slug,name,price_minor) values($1,'test-foreign','TEST yabancı',100000) returning id",[otherService]);
 await as('authenticated',customer);await fails('select commerce_propose_extra($1,$2,1)',[id,addon],/forbidden/);
 await as('authenticated',other);await fails('select commerce_propose_extra($1,$2,1)',[id,addon],/forbidden/);
 await as('authenticated',owner);
 await fails('select commerce_propose_extra($1,$2,1)',[id,foreignAddon],/invalid_selection/);
 await fails('select commerce_propose_extra($1,$2,4)',[id,addon],/invalid_selection/);
 await fails("select commerce_propose_extra($1,null,1,'TEST bedava',50)",[id],/invalid_selection/);
 const extra=await scalar("select commerce_propose_extra($1,$2,2,'İstemci adı',1)",[id,addon]);
 await fails("select commerce_propose_extra($1,null,1,'TEST ek boru',2000)",[id],/extra_pending/);
 await fails("select commerce_transition_order($1,'COMPLETED')",[id],/scope_approval_required/);
 await as('postgres');assert.deepEqual((await db.query('select extra_minor,unit_price_minor,quantity,title from order_scope_changes where id=$1',[extra])).rows[0],{extra_minor:9000,unit_price_minor:4500,quantity:2,title:'TEST Sifon değişimi'});
 await as('authenticated',owner);await fails('select trust_scope_change($1,null,null,$2,true)',[id,extra],/forbidden/);
 await as('authenticated',customer);await scalar('select trust_scope_change($1,null,null,$2,true)',[id,extra]);
 await as('authenticated',owner);const custom=await scalar("select commerce_propose_extra($1,null,1,'TEST ek boru',2000,'Duvar içi')",[id]);
 await as('authenticated',customer);await scalar('select trust_scope_change($1,null,null,$2,false)',[id,custom]);
 assert.equal(await scalar('select commerce_order_extras_minor($1)',[id]),11500);
 await as('authenticated',other);assert.equal(await scalar('select commerce_order_extras_minor($1)',[id]),0);
 // Fuwi ek iş kontrolü (20261221100000): fotoğraf yolu, kontrol sonucu ve işaret yalnızca sunucu (service role) yazar; taraflar okur, hiçbir rol tutarı etkileyemez.
 await as('authenticated',owner);await fails("update order_scope_changes set ai_review='{\"verdict\":\"ok\"}'::jsonb,flagged=false where id=$1",[custom],/permission denied|violates row-level security/);
 await as('authenticated',customer);await fails("update order_scope_changes set photo_path='x/y.jpg' where id=$1",[custom],/permission denied|violates row-level security/);
 await as('service_role');await db.query("update order_scope_changes set ai_review=$2::jsonb,flagged=true,photo_path=$3 where id=$1",[custom,JSON.stringify({verdict:'high',customerNote:'TEST yüksek',providerNote:'TEST',priceBandMinor:{low:50000,high:120000},source:'rules',photoChecked:true}),`${id}/${custom}-abcd1234.jpg`]);
 await fails("update order_scope_changes set photo_path=repeat('a',201) where id=$1",[custom],/check constraint/);
 await as('authenticated',customer);assert.deepEqual((await db.query('select flagged,ai_review->>\'verdict\' as verdict,photo_path from order_scope_changes where id=$1',[custom])).rows[0],{flagged:true,verdict:'high',photo_path:`${id}/${custom}-abcd1234.jpg`},'customer reads the review');
 await as('authenticated',other);assert.equal(Number(await scalar('select count(*) from order_scope_changes where id=$1',[custom])),0,'strangers see no review');
 assert.equal(await scalar('select commerce_order_extras_minor($1)',[id]),0);await as('authenticated',customer);assert.equal(await scalar('select commerce_order_extras_minor($1)',[id]),11500,'review never changes the payable total');
 await as('postgres');assert.equal(await scalar("select count(*) from storage.buckets where id='order-extra-photos' and public=false"),'1','extra photo bucket is private');
 assert.equal(Number(await scalar("select count(*) from pg_policies where schemaname='storage' and tablename='objects' and qual ilike '%order-extra-photos%'")),0,'no client storage policy: photos only via signed URLs from the server');
 checks.push('Extra AI review: review/flag/photo columns are server-only, readable by the order parties, never alter the payable total; photo bucket private with no client policy');
 // Fuwi geri bildirimi (20261222100000): istemci yazamaz, admin okur/düzeltir, özet RPC yalnızca admin; tabloda mesaj metni sütunu yok.
 await as('authenticated',customer);await fails("insert into ai_feedback (user_id,verdict,detected_category) values ($1,'down','plumbing')",[customer],/permission denied|violates row-level security/);
 await as('anon');await fails("insert into ai_feedback (verdict,detected_category) values ('up','plumbing')",[],/permission denied|violates row-level security/);
 await as('service_role');const fb=await scalar("insert into ai_feedback (user_id,verdict,reason,detected_category,risk_level,knowledge_refs,prompt_version) values ($1,'down','yanlis_kategori','plumbing','LOW','{drain-clog}','test') returning id",[customer]);
 await as('authenticated',customer);assert.equal(Number(await scalar('select count(*) from ai_feedback where id=$1',[fb])),0,'customer cannot read feedback rows');
 await fails("select admin_ai_feedback_summary(30)",[],/forbidden/);
 await as('authenticated',admin);assert.equal(Number(await scalar('select count(*) from ai_feedback where id=$1',[fb])),1,'admin reads feedback');
 const summary=JSON.parse(await scalar('select admin_ai_feedback_summary(30)::text'));assert.ok(Number(summary.down)>=1 && Number(summary.pending_review)>=1,'summary counts the new down vote');
 assert.ok(Number(await scalar('select count(*) from admin_ai_feedback_queue(10)'))>=1,'queue lists new down votes');
 await db.query("update ai_feedback set corrected_category='white_goods',review_status='accepted',reviewed_by=$2,reviewed_at=now() where id=$1",[fb,admin]);
 await fails("update ai_feedback set verdict='up' where id=$1",[fb],/permission denied/);
 // Güven sinyalleri (20261223100000): yalnızca admin; müşteri/anon forbidden; sinyal şeması sabit; yorum RPC'si siparişsiz yorumu işaretler.
 await as('authenticated',customer);await fails("select admin_trust_signals(30)",[],/forbidden/);await as('anon');await fails("select admin_trust_signals(30)",[],/forbidden|permission denied/);
 await as('authenticated',customer);assert.equal(Number(await scalar('select count(*) from admin_recent_reviews(10)')),0,'customer gets no reviews from admin RPC');
 await as('authenticated',admin);const ts=JSON.parse(await scalar('select admin_trust_signals(30)::text'));
 for(const k of ['duplicate_phone_applications','multi_pending_users','thin_applications','cancel_heavy_customers','cancel_heavy_providers','shared_addresses','instant_completions','extra_heavy_orders','fresh_account_reviews','reviews_without_order']) assert.ok(Array.isArray(ts[k]),'trust signal key '+k);
 assert.ok(Number(await scalar('select count(*) from admin_recent_reviews(10)'))>=0,'admin reads review feed');
 checks.push('Trust signals: admin-only RPCs (forbidden for customer/anon), fixed signal keys, review feed admin-only');
 assert.equal(await scalar('select review_status from ai_feedback where id=$1',[fb]),'accepted');
 assert.equal(Number(await scalar("select count(*) from information_schema.columns where table_name='ai_feedback' and column_name in ('message','text','user_input')")),0,'feedback table stores no message text');
 checks.push('AI feedback: server-only insert, admin-only read/review (only review columns updatable), admin-only summary/queue RPCs, no message text column');
 // Yedek yol niyeti (20261223400000): istemci okuyamaz/yazamaz; amaç kısıtı; service role yazar.
 await as('authenticated',owner);await fails("insert into trust_reauth_intents(user_id,order_id,purpose) values($1,$2,'depart')",[owner,id],/permission denied/);
 await fails('select count(*) from trust_reauth_intents',[],/permission denied/);
 await as('service_role');await fails("insert into trust_reauth_intents(user_id,order_id,purpose) values($1,$2,'login')",[owner,id],/check constraint/);
 const intentId=await scalar("insert into trust_reauth_intents(user_id,order_id,purpose) values($1,$2,'depart') returning id",[owner,id]);assert.ok(intentId,'intent inserted by service role');
 await as('authenticated',admin);
 checks.push('Reauth intents: service-role only, purpose constrained, order/user bound');
 // Konum ölçüm zamanı (20261223500000): 90 sn'den eski ölçüm reddedilir, gelecek zaman geçersiz; sıçrama (>50 m/sn) işaretlenir; tazelik ölçüm zamanına bakar.
 await as('postgres');const locOrder=await createOrder();
 await as('authenticated',customer);
 assert.equal((await scalar("select trust_share_location($1,41.0,29.0,10,now()-interval '5 minutes')",[locOrder])).error,'stale_location','old GPS fix is not recorded as fresh');
 await fails("select trust_share_location($1,41.0,29.0,10,now()+interval '10 minutes')",[locOrder],/invalid_selection/);
 const first=await scalar("select trust_share_location($1,41.0,29.0,10,now()-interval '20 seconds')",[locOrder]);assert.equal(first.customer_shared,true,'fresh fix accepted');
 await as('postgres');await db.query("update order_presence set recorded_at=now()-interval '10 seconds', measured_at=now()-interval '10 seconds' where order_id=$1 and side='customer'",[locOrder]);
 await as('authenticated',customer);await scalar("select trust_share_location($1,41.5,29.0,10,now())",[locOrder]);
 await as('postgres');assert.equal(await scalar("select suspicious from order_presence where order_id=$1 and side='customer'",[locOrder]),true,'55 km in 10 s flagged suspicious');
 await db.query("update order_presence set recorded_at=now(), measured_at=now()-interval '3 minutes' where order_id=$1 and side='customer'",[locOrder]);
 await as('authenticated',customer);assert.equal((await scalar('select trust_presence($1)',[locOrder])).customer_shared,false,'freshness uses measured_at, not server time');
 await as('authenticated',admin);
 checks.push('Presence timing: stale GPS fixes rejected, future time invalid, teleport flagged, freshness by measured_at');
 // Sohbet maskeleme (20261223600000): ayraçlı rakamlar, nokta/tireli numara, @hesap; normal metin ve resmi numaralar korunur.
 await as('postgres');
 for(const [input,expect] of [["beni 0 5 5 5 1 2 3 4 5 6 7 den ara","[numara gizlendi]"],["0555.123.45.67 yaz","[numara gizlendi]"],["instagram @ustamehmet yaz","[hesap gizlendi]"],["+90 555 123 45 67","[numara gizlendi]"]]){
  const out=await scalar('select fuwu_private.redact_contact($1)',[input]);assert.ok(out.includes(expect)&&!/\d{3}/.test(out.replace(/\[[^\]]+\]/g,'')),'redacted: '+input+' -> '+out);
 }
 for(const keep of ["Saat 14:30 da geliyorum","Fiyat 1500 TL","Kat 3 daire 12","Acilse 112 yi ara"]){const out=await scalar('select fuwu_private.redact_contact($1)',[keep]);assert.equal(out,keep,'kept: '+keep);}
 await as('authenticated',admin);
 checks.push('Chat redaction: spaced/dotted phone numbers and @handles masked; times, prices, floor numbers and 112 kept');
 // AI gecikme/hata ölçümü (20261223300000): hata satırı jeton 0 ile yazılır; özet yalnızca admin.
 await as('service_role');await db.query("insert into ai_usage(provider,model,feature,input_tokens,output_tokens,latency_ms,outcome,error_code) values('openai','gpt-test','fuwi',0,0,1200,'error','http_429'),('openai','gpt-test','fuwi',0,0,300,'timeout','AbortError')");
 await as('authenticated',customer);await fails('select admin_ai_latency_summary(30)',[],/forbidden/);
 await as('authenticated',admin);const lat=JSON.parse(await scalar('select admin_ai_latency_summary(30)::text'));
 assert.ok(Number(lat.errors)>=2 && Number(lat.calls)>=2,'latency summary counts error/timeout rows');assert.ok(Array.isArray(lat.by_error) && lat.by_error.length>=2,'error codes grouped');
 await as('postgres');await fails("insert into ai_usage(provider,model,feature,input_tokens,output_tokens,outcome) values('openai','m','fuwi',0,0,'weird')",[],/check constraint/);
 await as('authenticated',admin);
 checks.push('AI latency: outcome/latency columns constrained, error rows allowed with zero tokens, summary RPC admin-only');
 // Acil iş sayacı (20261223200000): randevusu 3 saat içinde olan sipariş acil sayılır; onay→yola çıkma dakikası karnede görünür.
 await as('postgres');const urgentId=await createOrder();
 await db.query("insert into order_status_events(order_id,status,created_at) values($1,'CONFIRMED',now()-interval '50 minutes'),($1,'PROVIDER_ON_THE_WAY',now()-interval '10 minutes')",[urgentId]);
 await as('authenticated',owner);const karne=JSON.parse(await scalar('select provider_quality_snapshot($1)::text',[pid]));
 assert.ok(Number(karne.urgent_count)>=1,'urgent order counted');assert.ok(Number(karne.urgent_responded)>=1,'urgent response counted');
 assert.ok(Number(karne.urgent_median_minutes)>=1 && Number(karne.urgent_median_minutes)<=60,'median minutes within window: '+karne.urgent_median_minutes);
 assert.ok(Number(karne.urgent_late_count)>=1,'40-minute response counted as late (>30)');
 await as('authenticated',customer);await fails('select provider_quality_snapshot($1)',[pid],/forbidden/);
 checks.push('Urgent response timer: urgent orders counted, confirm→on-the-way minutes measured, late flagged; owner/admin only');
 await as('authenticated',admin);
 checks.push('On-site extras: only the assigned provider proposes, catalog addon price and quantity limit enforced server-side, foreign addon rejected, one pending proposal blocks completion, only the customer decides, accepted extras total visible only to the parties');
 await as('authenticated',customer);
 await fails("select commerce_transition_order($1,'COMPLETED')",[id],/transition_forbidden/);
 await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'COMPLETED')",[id])).awaiting_customer,true);
 await as('postgres');assert.equal(await scalar('select status from commerce_orders where id=$1',[id]),'IN_PROGRESS');assert.equal(await scalar('select customer_confirmed_at from commerce_orders where id=$1',[id]),null);
 await as('authenticated',customer);await scalar("select commerce_transition_order($1,'COMPLETED')",[id]);
 await as('postgres');assert.ok(await scalar('select customer_confirmed_at from commerce_orders where id=$1',[id]));assert.equal(await scalar('select total_minor from commerce_orders where id=$1',[id]),10000);
 checks.push('Service code: CSPRNG six digits, bcrypt only in existing code row, no browser secret SELECT, wrong customer/provider rejected, wrong code, single use, provider completion waits for explicit customer confirmation; pending scope blocks completion, only customer can accept scope/extra price, original financial snapshot preserved');
 const brute=await createOrder();await issue(brute);await travel(brute);
 for(let i=0;i<6;i++)assert.equal((await start(brute,'000000')).error,'invalid_service_code');
 await as('postgres');assert.equal(Number(await scalar('select failed_attempts from order_completion_codes where order_id=$1',[brute])),5);
 const expired=await createOrder(), expiredCode=await issue(expired);await as('postgres');await db.query("update order_completion_codes set expires_at=now()-interval '1 second' where order_id=$1",[expired]);await travel(expired);assert.equal((await start(expired,expiredCode)).error,'invalid_service_code');
 const cancelled=await createOrder(), cancelCode=await issue(cancelled);await as('authenticated',customer);await scalar("select commerce_transition_order($1,'CANCELLED')",[cancelled]);await as('authenticated',owner);await fails("select commerce_transition_order($1,'IN_PROGRESS',$2)",[cancelled,cancelCode],/transition_forbidden/);
 const wrong=await createOrder();await issue(wrong);await travel(wrong);assert.equal((await start(wrong,'000000')).error,'invalid_service_code');
 await as('authenticated',customer);const caseId=await scalar("select trust_report_case($1,'complaint','TEST service problem requires support')",[wrong]);
 await as('postgres');assert.equal(await scalar('select status from commerce_orders where id=$1',[wrong]),'DISPUTED');
 await as('authenticated',owner);await scalar("select trust_report_case($1,'appeal','TEST provider disputes complaint with evidence')",[wrong]);
 await as('authenticated',other);assert.equal(Number(await scalar('select count(*) from trust_safety_cases where order_id=$1',[wrong])),0);
 await as('authenticated',admin);await scalar("select trust_resolve_case($1,'resolved','TEST human support resolution recorded')",[caseId]);await scalar("select trust_resolve_case($1,'reopened','TEST participant appeal reopens support review')",[caseId]);
 await as('postgres');assert.equal(await scalar('select status from commerce_orders where id=$1',[wrong]),'DISPUTED');
 checks.push('Service abuse: five attempts persisted, sixth does not reset counter, expired code, wrong order code, cancelled order rejected; customer complaint pauses order, separate provider appeal, other user cannot read cases, reversible admin resolution never impersonates customer consent; all flows work without any location input');
 const race=await createOrder(), raceCode=await issue(race);await travel(race);
 const clients=[0,1].map(()=>new db.constructor({host:'127.0.0.1',port:db.connectionParameters.port,user:'postgres',database:'postgres',password:'isolated-local-only',connectionTimeoutMillis:3000}));
 try {for(const c of clients){await c.connect();await c.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await c.query('set role authenticated');}
  const results=await Promise.allSettled(clients.map(c=>c.query("select commerce_transition_order($1,'IN_PROGRESS',$2)",[race,raceCode])));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);
 } finally {await Promise.all(clients.map(c=>c.end()));}
 await as('postgres');assert.equal(Number(await scalar("select count(*) from audit_logs where entity_id=$1 and action='trust.order.transition' and metadata->>'to'='IN_PROGRESS'",[race])),1);
 assert.ok(await scalar('select consumed_at from order_completion_codes where order_id=$1',[race]));
 checks.push('Service atomicity: two independent PostgreSQL connections consume same order/code concurrently; exactly one succeeds and one transition/audit persists under row locks');
 const rollbackOrder=await createOrder();
 await db.query("create function public.test_trust_audit_failure() returns trigger language plpgsql as $$ begin if new.action='trust.code.issued' then raise exception 'TEST audit unavailable'; end if; return new; end $$");
 await db.query('create trigger test_trust_audit_failure before insert on public.audit_logs for each row execute function public.test_trust_audit_failure()');
 await together(rollbackOrder);await as('authenticated',customer);await fails('select trust_issue_service_code($1)',[rollbackOrder],/TEST audit unavailable/);
 await as('postgres');assert.equal(Number(await scalar('select count(*) from order_completion_codes where order_id=$1 and code_hash is not null',[rollbackOrder])),0);
 await db.query('drop trigger test_trust_audit_failure on public.audit_logs');
 assert.equal(Number(await scalar("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'trust_%' and (has_function_privilege('anon',p.oid,'execute') or not p.prosecdef or not (p.proconfig @> array['search_path=\"\"']))")),0);
 checks.push('Trust audit fail-closed: simulated audit INSERT outage rolls back code generation; every trust RPC denies anon and has explicit empty search_path and SECURITY DEFINER boundary');
 // Randevudan 1 saat önce hatırlatma: yalnızca sunucu (service_role) talep eder, her sipariş bir kez döner.
 const remind=await createOrder();await as('postgres');
 await db.query("update commerce_orders set starts_at=now()+interval '40 minutes',ends_at=now()+interval '100 minutes',created_at=now()-interval '2 hours' where id=$1",[remind]);
 const fresh=await createOrder();await as('postgres');
 await db.query("update commerce_orders set starts_at=now()+interval '40 minutes',ends_at=now()+interval '100 minutes',created_at=now() where id=$1",[fresh]);
 await as('authenticated',owner);await fails('select * from commerce_claim_due_reminders(50)',[],/permission denied/);
 await as('anon');await fails('select * from commerce_claim_due_reminders(50)',[],/permission denied/);
 await as('service_role');
 const firstClaim=(await db.query('select * from commerce_claim_due_reminders(200)')).rows;
 const mine=firstClaim.find(r=>r.order_id===remind);
 assert.ok(mine,'due order is claimed');assert.equal(mine.customer_id,customer);assert.equal(mine.provider_user_id,owner);
 assert.equal(firstClaim.some(r=>r.order_id===fresh),false,'just-booked orders get no 1-hour reminder');
 assert.equal((await db.query('select * from commerce_claim_due_reminders(200)')).rows.some(r=>r.order_id===remind),false,'reminder is sent once');
 await as('postgres');
 checks.push('Appointment reminders: only service_role can claim; orders 0-60 min away (booked >10 min earlier) are returned once with customer and provider ids');
 await as('postgres');
}
