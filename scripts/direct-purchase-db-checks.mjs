import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Doğrudan satın alma: ekstralar, kapıda ödeme, kartlı ödemeyle ayrım ve mutabakat.
// Yalnızca zincir çalıştırıcısının kurduğu, tek kullanımlık yerel PostgreSQL'de çalışır.
export async function directPurchaseChecks(db, checks) {
 const admin=randomUUID(),owner=randomUUID(),customer=randomUUID(),other=randomUUID(),pid=randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const row=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[id,role]);await db.query(`set role ${role}`);};
 const fails=async(sql,args,re)=>{await db.query('savepoint dp_expected');try{await assert.rejects(db.query(sql,args),re);}finally{await db.query('rollback to savepoint dp_expected');await db.query('release savepoint dp_expected');}};
 await as('postgres');
 await db.query('begin');
 try{
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'dp-admin@example.invalid',now()),($2,'dp-owner@example.invalid',now()),($3,'dp-customer@example.invalid',now()),($4,'dp-other@example.invalid',now())",[admin,owner,customer,other]);
  await db.query("update profiles set role='admin' where id=$1",[admin]);
  const cat=await scalar("insert into service_categories(name,slug) values('TEST Direct Purchase','test-dp-'||gen_random_uuid()) returning id");
  const district=await scalar("insert into districts(name,slug) values('TEST DP District','test-dp-'||gen_random_uuid()) returning id");
  // iyzico alt üye hesabı OLMAYAN usta: kapıda ödemeyle satış yapabilmeli, kartla yapamamalı.
  await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,is_active,is_approved) values($1,$2,'TEST Door Provider','+905550002222',$3,$4,'TEST factual provider service description.',true,true)",[pid,owner,cat,district]);
  await db.query("insert into provider_publication_reviews(provider_id,status,fingerprint,record_kind) select p.id,'approved',provider_content_fingerprint(p),'real' from providers p where p.id=$1 on conflict(provider_id) do update set status='approved',fingerprint=excluded.fingerprint,record_kind='real'",[pid]);
  assert.equal(await scalar('select provider_is_published($1)',[pid]),true);
  // Ön bilgilendirme için satıcı (usta) ve aracı hizmet sağlayıcı (FUWU) bilgileri tam olmalı.
  await db.query("update providers set legal_name='TEST Usta Ad Soyad',tax_identity_number='11111111110',payout_address='TEST Caferağa Mah. Örnek Sok. No 1 Kadıköy' where id=$1",[pid]);
  await db.query("insert into app_settings(key,value) values('legal_intermediary_tax_id','22222222220'),('legal_intermediary_address','TEST FUWU Adresi Mah. Sok. No 2 İstanbul'),('legal_intermediary_phone','+90 850 000 00 00') on conflict(key) do update set value=excluded.value");
  const service=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-dp-'||gen_random_uuid(),'TEST Door Service','TEST description text','TEST scope included','/images/services/cleaning.webp','FIXED_PRICE') returning id",[cat]);
  const offer=await scalar("insert into provider_service_offerings(provider_id,service_id,price_minor,duration_minutes,district_ids,is_active) values($1,$2,100000,60,array[$3]::uuid[],true) returning id",[pid,service,district]);
  for(let d=0;d<7;d++) await db.query("insert into provider_availability(provider_id,weekday,starts_at,ends_at) values($1,$2,'00:00','23:45') on conflict do nothing",[pid,d]);
  const oven=await scalar("insert into service_addons(service_id,slug,name,price_minor,max_quantity) values($1,'firin','TEST Fırın içi',35000,1) returning id",[service]);
  const window=await scalar("insert into service_addons(service_id,slug,name,price_minor,max_quantity) values($1,'cam','TEST Cam',15000,4) returning id",[service]);
  const hidden=await scalar("insert into service_addons(service_id,slug,name,price_minor,is_active) values($1,'gizli','TEST Pasif',99900,false) returning id",[service]);
  const otherService=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-dp-other-'||gen_random_uuid(),'TEST Other','TEST description text','TEST scope included','/images/services/cleaning.webp','FIXED_PRICE') returning id",[cat]);
  const foreign=await scalar("insert into service_addons(service_id,slug,name,price_minor) values($1,'yabanci','TEST Başka hizmet',10000) returning id",[otherService]);
  await db.query("update app_settings set value='0' where key in ('customer_fee_rate')");
  // Kapıda ödeme varsayılan olarak kapalıdır (20261124000300); bu kontroller açıkken davranışı sınar.
  assert.equal(await scalar("select value from app_settings where key='pay_at_door_enabled'"),'false','pay at door is off by default');
  assert.notEqual(await scalar("select value from app_settings where key='commission_rate'"),'0.10','legacy fractional commission seed is read as percent, so it is restored to 10');
  await db.query("update app_settings set value='true' where key='pay_at_door_enabled'");

  // Teklif artık iyzico olmadan görünür; kartla ödeme işareti kapalıdır.
  await as('anon');
  const offers=await scalar('select commerce_offers($1,null,null)',[service]);
  assert.equal(offers.length,1);assert.equal(offers[0].card_payment,false);
  const day=(await row("select ((now() at time zone 'Europe/Istanbul')::date+1)::text d")).d;
  const slots=(await db.query('select * from commerce_slots($1,$2,$3)',[offer,day,district])).rows;
  assert.ok(slots.length>0,'slots without iyzico submerchant');
  checks.push('Direct purchase: published provider without iyzico sub-merchant is listed (card_payment=false) and exposes real slots');

  // Sepet fiyatı sunucuda hesaplanır; pasif, başka hizmete ait, tekrar eden ya da sınır üstü ekstra reddedilir.
  const quote=await scalar('select commerce_quote_basket($1,$2)',[offer,JSON.stringify([{id:window,quantity:2},{id:oven,quantity:1}])]);
  assert.equal(quote.base_price_minor,100000);assert.equal(quote.addons_minor,65000);assert.equal(quote.service_price_minor,165000);
  assert.equal(quote.commission_minor+quote.provider_gross_minor,165000);assert.equal(quote.total_minor,165000+quote.customer_fee_minor);
  assert.deepEqual(quote.addons.map(a=>[a.name,a.quantity,a.total_minor]),[['TEST Cam',2,30000],['TEST Fırın içi',1,35000]]);
  for(const bad of [[{id:hidden,quantity:1}],[{id:foreign,quantity:1}],[{id:oven,quantity:2}],[{id:window,quantity:1},{id:window,quantity:1}],[{id:'x',quantity:1}],[{id:window,quantity:0}],'{"a":1}'])
   await fails('select commerce_quote_basket($1,$2)',[offer,typeof bad==='string'?bad:JSON.stringify(bad)],/invalid_addons/);
  checks.push('Direct purchase: basket price computed server-side; inactive, foreign-service, duplicate, over-limit and malformed extras rejected');

  // Kapıda ödeme: sipariş hemen CONFIRMED, ödeme UNPAID; anlık görüntü değiştirilemez; ustaya bildirim yazılır.
  await as('anon');
  await fails("select commerce_place_order($1,$2,$3,'TEST adres satırı 10+',$4,165000,'[]','PAY_AT_DOOR',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,slots[0].starts_at,district,randomUUID()],/permission denied/);
  await as('authenticated',customer);
  const key=randomUUID();
  const place=(starts,total,addons,method,k=key,note=null)=>scalar("select commerce_place_order($1,$2,$3,'TEST Moda Mah. Örnek Sok. No 1 D 2',$4,$5,$6,$7,$8,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,starts,district,k,total,JSON.stringify(addons),method,note]);
  await fails("select commerce_place_order($1,$2,$3,'TEST Moda Mah. Örnek Sok. No 1 D 2',$4,165000,'[]','CASH',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,slots[0].starts_at,district,randomUUID()],/invalid_payment_method/);
  await fails('select 1 from (select commerce_place_order($1,$2,$3,$4,$5,$6,$7,$8,$9,false,$10,$11,true)) x',[offer,slots[0].starts_at,district,'TEST Moda Mah. Örnek Sok. No 1 D 2',randomUUID(),100000,JSON.stringify([{id:oven,quantity:1}]),'PAY_AT_DOOR',null,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24'],/price_changed/);
  const order=await place(slots[0].starts_at,quote.total_minor,[{id:oven,quantity:1},{id:window,quantity:2}],'PAY_AT_DOOR',key,'Kapı zili bozuk, arayın.');
  assert.equal(order.status,'CONFIRMED');assert.equal(order.payment_status,'UNPAID');assert.equal(order.payment_method,'PAY_AT_DOOR');
  assert.equal(order.base_price_minor,100000);assert.equal(order.addons_minor,65000);assert.equal(order.service_price_minor,165000);assert.equal(order.addons.length,2);
  assert.equal(order.customer_note,'Kapı zili bozuk, arayın.');
  assert.equal((await place(slots[0].starts_at,quote.total_minor,[{id:oven,quantity:1},{id:window,quantity:2}],'PAY_AT_DOOR',key)).id,order.id,'idempotent retry');
  await fails("select commerce_place_order($1,$2,$3,'TEST Moda Mah. Örnek Sok. No 1 D 2',$4,$5,'[]','CARD',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,slots[0].starts_at,district,key,quote.total_minor],/idempotency_conflict/);
  // Aynı saat ikinci kez satılamaz.
  await as('authenticated',other);
  await fails("select commerce_place_order($1,$2,$3,'TEST Başka Mah. Sok. No 5 D 1',$4,100000,'[]','PAY_AT_DOOR',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,slots[0].starts_at,district,randomUUID()],/slot_unavailable/);
  await as('postgres');
  assert.equal(Number(await scalar("select count(*) from notifications where entity_id=$1 and recipient_user_id=$2 and title='Yeni hizmet randevusu'",[order.id,owner])),1);
  await fails("update commerce_orders set addons='[]',addons_minor=0,base_price_minor=165000 where id=$1",[order.id],/immutable_order_price/);
  await fails("update commerce_orders set payment_method='CARD' where id=$1",[order.id],/immutable_order_price/);
  await fails("update commerce_orders set total_minor=1000 where id=$1",[order.id],/immutable_order_price/);
  checks.push('Direct purchase: pay-at-door order confirms immediately (UNPAID), notifies the provider, stores immutable extras/note snapshot, is idempotent and blocks the slot');

  // Kart: iyzico hesabı olmayan ustada kart siparişi beklemede kalır ama ödeme başlatılamaz.
  await as('authenticated',customer);
  const cardOrder=await place(slots[slots.length-1].starts_at,100000,[],'CARD',randomUUID());
  assert.equal(cardOrder.status,'PENDING_PAYMENT');assert.equal(cardOrder.payment_method,'CARD');
  await fails('select commerce_begin_payment($1)',[cardOrder.id],/offering_unavailable|forbidden|permission denied/);
  checks.push('Direct purchase: card orders stay PENDING_PAYMENT and cannot start iyzico payment for a provider without an active sub-merchant');

  // Mutabakat kapıda ödemeyi "ödenmemiş onaylı sipariş" diye işaretlemez; finans ayrı gösterir.
  await as('authenticated',admin);
  const recon=await scalar('select commerce_admin_reconciliation(1)');
  assert.equal(recon.orders.some(o=>o.id===order.id),false);
  const summary=await scalar('select commerce_admin_summary()');
  assert.equal(Number(summary.door_open_count),1);
  checks.push('Direct purchase: reconciliation ignores pay-at-door orders; admin summary reports open door orders separately');

  // Akış: usta yola çıkar → müşteri kapı kodu verir → usta başlar → tamamlar → müşteri onaylar → PAID.
  await as('postgres');
  // Randevu saatini kapı kodu penceresine taşı (yalnızca test veritabanında).
  await db.query("update commerce_orders set starts_at=now()+interval '30 minutes',ends_at=now()+interval '90 minutes' where id=$1",[order.id]);
  {
   // İki taraflı konum (Martı TAG kalıbı): ev (41.0000, 29.0000); ~1,1 km uzak nokta; ~55 m yakın nokta.
   const home=[41.0000,29.0000],far=[41.0100,29.0000],near=[41.0005,29.0000];
   const share=async(order_id,[lat,lng],acc=20)=>scalar('select trust_share_location($1,$2,$3,$4)',[order_id,lat,lng,acc]);
   // Yola çıkış Face ID (Martı TAG kalıbı): usta yola çıkmadan önce kayıtlı cihazıyla son 10 dakikada onay vermeli.
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).error,'face_verification_required','departure needs a face check');
   await fails('select * from order_depart_verifications',[],/permission denied/);
   await fails("insert into order_depart_verifications(order_id,passkey_id) values($1,gen_random_uuid())",[order.id],/permission denied/);
   await as('postgres');
   const departKey=await scalar("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'test-credential-depart-0001','pQECAyYgASFYIAAAAAAAAAAAAADP','Usta telefonu',$2) returning id",[pid,owner]);
   const departVerify=async(key,age='0 seconds')=>{await as('postgres');await db.query("insert into order_depart_verifications(order_id,passkey_id,verified_at) values($1,$2,now()-$3::interval) on conflict(order_id) do update set passkey_id=excluded.passkey_id,verified_at=excluded.verified_at,consumed_at=null",[order.id,key,age]);};
   await departVerify(departKey,'11 minutes');
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).error,'face_verification_required','departure approval expires after 10 minutes');
   await departVerify(departKey);await as('postgres');await db.query("update order_depart_verifications set consumed_at=now() where order_id=$1",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).error,'face_verification_required','used departure approval cannot be reused');
   // Yedek yol (passkey desteklemeyen telefon): e-posta koduyla taze yeniden giriş = method 'email'. Yalnızca onayı veren hesap geçer.
   await as('postgres');await db.query("insert into order_depart_verifications(order_id,passkey_id,method,user_id,verified_at) values($1,null,'email',$2,now()) on conflict(order_id) do update set passkey_id=null,method='email',user_id=excluded.user_id,verified_at=now(),consumed_at=null",[order.id,customer]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).error,'face_verification_required','e-mail approval by another account does not count');
   await as('postgres');await fails("insert into order_depart_verifications(order_id,passkey_id,method,user_id) values(gen_random_uuid(),null,'email',null)",[],/check constraint|violates/);
   await db.query("update order_depart_verifications set user_id=$2,verified_at=now()-interval '11 minutes' where order_id=$1",[order.id,owner]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).error,'face_verification_required','e-mail approval also expires after 10 minutes');
   await as('postgres');await db.query("update order_depart_verifications set verified_at=now() where order_id=$1",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order.id])).status,'PROVIDER_ON_THE_WAY','owner departs with a fresh e-mail re-auth approval');
   await as('postgres');assert.equal((await scalar("select consumed_at is not null from order_depart_verifications where order_id=$1",[order.id])),true,'e-mail approval is single-use');
   await as('postgres');assert.ok(await scalar('select consumed_at from order_depart_verifications where order_id=$1',[order.id]),'departure approval is single use');
   assert.equal(await scalar("select count(*)::int from audit_logs where entity_id=$1 and action='trust.depart.verified'",[order.id]),1,'departure is on the admin audit trail');
   checks.push('Departure Face ID: on-the-way needs a fresh (≤10 min), unused approval from an active provider device; stale or reused approvals are rejected, the table is server-only and departure is audited');
   await as('authenticated',customer);
   assert.equal((await scalar('select trust_issue_service_code($1)',[order.id])).error,'presence_required','code needs both locations');
   const mine=await share(order.id,home);assert.equal(mine.side,'customer');assert.equal(mine.provider_shared,false);
   await fails('select * from order_presence',[],/permission denied/);
   await as('authenticated',other);await fails('select trust_presence($1)',[order.id],/transition_forbidden/);
   await fails('select trust_share_location($1,41,29,10)',[order.id],/transition_forbidden/);
   await as('authenticated',owner);const far1=await share(order.id,far);assert.equal(far1.side,'provider');assert.equal(far1.near,false);assert.ok(far1.distance_m>1000&&far1.distance_m<1200,'distance only, no coordinates');
   assert.equal(Object.keys(far1).some(k=>/lat|lng/.test(k)),false,'other side coordinates are never returned');
   // Martı kalıbı: usta yoldayken müşteri onu haritada görür; usta müşterinin koordinatını hiçbir yoldan alamaz.
   await as('authenticated',customer);const pos=await scalar('select trust_provider_position($1)',[order.id]);
   assert.ok(Math.abs(pos.lat-far[0])<0.0001&&Math.abs(pos.lng-far[1])<0.0001,'customer sees the provider on the map while on the way');
   await as('authenticated',owner);await fails('select trust_provider_position($1)',[order.id],/transition_forbidden/);
   await as('authenticated',other);await fails('select trust_provider_position($1)',[order.id],/transition_forbidden/);
   // Uygulama içi mesajlaşma: yalnızca iki taraf; numara, e-posta ve IBAN maskelenir.
   await as('authenticated',customer);
   const sent=await scalar('select order_chat_send($1,$2)',[order.id,'Zil bozuk, 0532 123 45 67 numaramdan ara ya da a.b@example.com yaz. IBAN TR12 0006 1005 1978 6457 8413 26']);
   assert.equal(sent.side,'customer');assert.equal(sent.redacted,true);
   assert.ok(!/0532|example\.com|TR12/.test(sent.body)&&/numara gizlendi/.test(sent.body)&&/e-posta gizlendi/.test(sent.body)&&/IBAN gizlendi/.test(sent.body),'contact details are masked');
   assert.equal((await scalar('select order_chat_send($1,$2)',[order.id,'Fiyat 1.200 TL, randevu 02.12.2026 saat 14:30.'])).redacted,false,'prices and dates are not mistaken for phone numbers');
   // Mesaj kutusu: usta okunmamışları görür, müşterinin kimliği dönmez; okuyunca sayaç sıfırlanır.
   await as('authenticated',owner);{const row=(await scalar('select order_chat_inbox()')).find(r=>r.order_id===order.id);assert.ok(row,'provider inbox lists the order');assert.equal(row.side,'provider');assert.equal(row.unread,2);assert.equal(row.other_name,'Müşteri','customer identity is not exposed in the inbox');assert.equal(row.open,true);}
   const chat=await scalar('select order_chat_list($1)',[order.id]);
   assert.equal(chat.side,'provider');assert.equal(chat.messages.length,2);assert.equal(chat.open,true);
   assert.equal((await scalar('select order_chat_inbox()')).find(r=>r.order_id===order.id).unread,0,'reading clears unread');
   await scalar('select order_chat_send($1,$2)',[order.id,'Yoldayım, 10 dakikaya oradayım.']);
   await as('authenticated',customer);assert.equal((await scalar('select order_chat_list($1)',[order.id])).messages.filter(m=>m.side==='customer'&&m.read).length,2,'read receipts');
   await fails('select order_chat_send($1,$2)',[order.id,'  '],/invalid_selection/);
   await as('authenticated',other);await fails('select order_chat_send($1,$2)',[order.id,'merhaba'],/transition_forbidden/);await fails('select order_chat_list($1)',[order.id],/transition_forbidden/);
   assert.ok(!(await scalar('select order_chat_inbox()')).some(r=>r.order_id===order.id),'strangers do not see the conversation in their inbox');
   await fails('select * from order_messages',[],/permission denied/);
   // Uygulama numarasıyla arama: talep yalnızca katılımcıdan, numara döndürmez, 10 dakikada en fazla 3.
   await as('authenticated',customer);
   for(let i=0;i<3;i++){const call=await scalar('select order_call_request($1)',[order.id]);assert.ok(call.request_id);assert.equal(Object.keys(call).some(k=>/phone|num/.test(k)),false,'no phone numbers returned');}
   assert.equal((await scalar('select order_call_request($1)',[order.id])).error,'rate_limit');
   await as('authenticated',other);await fails('select order_call_request($1)',[order.id],/transition_forbidden/);
   checks.push('Martı-style contact: in-app chat only between the two sides with contact details masked and read receipts; call requests rate-limited without exposing numbers; live provider position only to the customer while on the way');
   await as('authenticated',customer);assert.equal((await scalar('select trust_issue_service_code($1)',[order.id])).error,'presence_required','far provider: no code');
   // GPS yan yana göstermezse müşteri "Usta yanımda" beyanıyla kodu açabilir; Face ID ve kod yine zorunlu.
   await as('authenticated',other);await fails('select trust_attest_arrival($1)',[order.id],/transition_forbidden/);
   await as('authenticated',owner);await fails('select trust_attest_arrival($1)',[order.id],/transition_forbidden/);
   await as('authenticated',customer);const attested=await scalar('select trust_attest_arrival($1)',[order.id]);
   assert.match(attested.code,/^[0-9]{6}$/);assert.equal(attested.attested,true);
   assert.equal((await scalar('select trust_attest_arrival($1)',[order.id])).error,'code_locked','no new code within 2 minutes');
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,attested.code])).error,'face_verification_required','attested code skips the distance rule but still needs Face ID');
   await as('postgres');assert.equal(await scalar("select count(*)::int from audit_logs where entity_id=$1 and action='trust.presence.customer_attested'",[order.id]),1);
   assert.equal(await scalar('select failed_attempts from order_completion_codes where order_id=$1',[order.id]),0);
   // Kod kaybolursa 2 dk sonra yenisi alınır; eskisi geçersizleşir ve beyan işareti normal kodda kalkar.
   await db.query("update order_completion_codes set issued_at=now()-interval '3 minutes' where order_id=$1",[order.id]);
   checks.push('Arrival fallback: only the order customer can attest "provider is here"; the attested code bypasses the distance rule but never Face ID; audited; reissue after 2 minutes');
   await as('authenticated',owner);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
   await as('postgres');await db.query("update order_presence set recorded_at=now()-interval '10 seconds' where order_id=$1",[order.id]);
   await as('authenticated',owner);const near1=await share(order.id,near,30);assert.equal(near1.near,true);
   await as('authenticated',customer);const code=(await scalar('select trust_issue_service_code($1)',[order.id])).code;assert.match(code,/^[0-9]{6}$/);
   // Kod girilirken usta uzaklaşmışsa başlanamaz ve bu kod denemesi sayılmaz.
   await as('postgres');await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='provider'",[order.id,...far]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'presence_required');
   await as('postgres');assert.equal(await scalar('select failed_attempts from order_completion_codes where order_id=$1',[order.id]),0);
   await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='provider'",[order.id,...near]);
   // Eski (2 dk'dan eski) ya da kaba (doğruluk >150 m) konum doğrulama sayılmaz. Tazelik ölçüm zamanına (measured_at) bakar (23 Aralık).
   await db.query("update order_presence set recorded_at=now()-interval '3 minutes', measured_at=now()-interval '3 minutes' where order_id=$1 and side='customer'",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'presence_required','stale location rejected');
   await as('postgres');await db.query("update order_presence set recorded_at=now(),measured_at=now(),accuracy_m=400 where order_id=$1 and side='customer'",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'presence_required','coarse location rejected');
   await as('postgres');await db.query("update order_presence set accuracy_m=25 where order_id=$1 and side='customer'",[order.id]);
   // Usta Face ID (passkey): profilde kayıtlı cihazla son 10 dakikada onay yoksa başlanamaz; bu da kod denemesi sayılmaz.
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'face_verification_required','start needs a face check');
   await fails('select * from provider_passkeys',[],/permission denied/);await fails('select * from order_start_verifications',[],/permission denied/);
   await fails("insert into order_start_verifications(order_id,passkey_id) values($1,gen_random_uuid())",[order.id],/permission denied/);
   await as('postgres');
   const keyA=await scalar("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'test-credential-door-0001','pQECAyYgASFYIAAAAAAAAAAAAAAA','Usta A telefonu',$2) returning id",[pid,owner]);
   const keyB=await scalar("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'test-credential-door-0002','pQECAyYgASFYIAAAAAAAAAAAAAAB','Usta B telefonu',$2) returning id",[pid,owner]);
   const verify=async(key,age='0 seconds')=>{await as('postgres');await db.query("insert into order_start_verifications(order_id,passkey_id,verified_at) values($1,$2,now()-$3::interval) on conflict(order_id) do update set passkey_id=excluded.passkey_id,verified_at=excluded.verified_at,consumed_at=null",[order.id,key,age]);};
   await verify(keyA,'11 minutes');
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'face_verification_required','face check expires after 10 minutes');
   await verify(keyA);await as('postgres');await db.query("update provider_passkeys set revoked_at=now() where id=$1",[keyA]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code])).error,'face_verification_required','revoked device cannot approve');
   await as('postgres');assert.equal(await scalar('select failed_attempts from order_completion_codes where order_id=$1',[order.id]),0,'face check is not a code attempt');
   // Ekipteki başka bir ustanın kayıtlı cihazı da onay verebilir.
   await verify(keyB);
   await as('authenticated',owner);await scalar("select commerce_transition_order($1,'IN_PROGRESS',$2)",[order.id,code]);
   await as('postgres');assert.ok(await scalar('select consumed_at from order_start_verifications where order_id=$1',[order.id]),'face approval is single use');
   checks.push('Provider Face ID (passkey): start needs a fresh (≤10 min) approval from any active device on the provider profile; expired or revoked devices are rejected, approvals are single-use and server-only');
   // İş bitişinde çift doğrulama: usta iş yerinde bildirir, müşteri iş yerinde onaylar.
   await as('postgres');await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='provider'",[order.id,...far]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'COMPLETED')",[order.id])).error,'presence_required','provider must report done at the site');
   await as('postgres');await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='provider'",[order.id,...near]);
   await as('authenticated',owner);assert.equal((await scalar("select commerce_transition_order($1,'COMPLETED')",[order.id])).awaiting_customer,true);
   // Geç onay: randevu penceresi çoktan geçse de başlamış işte konum paylaşımı açık kalır (bitiş doğrulaması kilitlenmez).
   await as('postgres');await db.query("update commerce_orders set starts_at=now()-interval '3 days',ends_at=now()-interval '3 days'+interval '1 hour' where id=$1",[order.id]);
   await as('authenticated',customer);assert.equal((await share(order.id,home)).customer_at_site,true,'late confirmation can still verify at the site');
   await as('postgres');await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='customer'",[order.id,...far]);
   await as('authenticated',customer);assert.equal((await scalar("select commerce_transition_order($1,'COMPLETED')",[order.id])).error,'presence_required','customer confirms at the site');
   await as('postgres');await db.query("update order_presence set lat=$2,lng=$3,recorded_at=now() where order_id=$1 and side='customer'",[order.id,...home]);
   await as('authenticated',customer);const done=await scalar("select commerce_transition_order($1,'COMPLETED')",[order.id]);
   assert.equal(done.status,'COMPLETED');
   // Çift taraflı puanlama: usta müşteriyi bir kez puanlar; usta yalnızca toplamı görür.
   await as('authenticated',customer);await fails('select trust_rate_customer($1,5)',[order.id],/transition_forbidden/);
   assert.equal((await scalar('select order_call_request($1)',[order.id])).error,'call_closed','no calls after completion');
   await as('authenticated',owner);
   await fails("select trust_rate_customer($1,5,array['sahte']::text[])",[order.id],/invalid_selection/);
   await fails('select trust_rate_customer($1,6)',[order.id],/invalid_selection/);
   assert.equal((await scalar("select trust_rate_customer($1,5,array['nazik','adres_dogru']::text[],'Çok nazik, ara 0555 111 22 33')",[order.id])).ok,true);
   assert.equal((await scalar('select trust_rate_customer($1,4)',[order.id])).error,'already_rated');
   const cr=await scalar('select trust_customer_rating($1)',[order.id]);assert.equal(cr.count,1);assert.equal(cr.average,null,'average hidden until 3 ratings');assert.equal(cr.rated,true);assert.equal(cr.can_rate,false);
   await as('authenticated',customer);const myRating=await scalar('select trust_my_customer_rating()');assert.equal(Number(myRating.average),5);assert.equal(myRating.count,1);
   await fails('select trust_customer_rating($1)',[order.id],/transition_forbidden/);
   await as('postgres');assert.equal(await scalar('select comment from customer_ratings where order_id=$1',[order.id]),'Çok nazik, ara [numara gizlendi]');
   // Doğrulanmış yorum + usta yanıtı: yorum tamamlanmış siparişten gelir, herkese açık listede verified_live ile ve ustanın tek yanıtıyla görünür.
   await as('authenticated',customer);
   const reviewId=await scalar("select submit_service_review($1,$2,null,5::smallint,'TEST hizmetten memnunum')",[pid,order.id]);
   await as('authenticated',customer);await fails("select review_reply($1,'TEST müşteri yanıt veremez')",[reviewId],/transition_forbidden/);
   await as('authenticated',owner);
   assert.equal((await scalar("select review_reply($1,'x')",[reviewId])).error,'invalid_selection','reply too short');
   assert.equal((await scalar("select review_reply($1,'TEST teşekkür ederim')",[reviewId])).ok,true);
   assert.equal((await scalar("select review_reply($1,'TEST ikinci yanıt')",[reviewId])).error,'already_replied');
   await as('anon');
   const publicReviews=await scalar('select public_provider_reviews($1)',[pid]);
   const myReview=publicReviews.find(r=>r.id===reviewId);
   assert.ok(myReview && myReview.verified_live===true && myReview.provider_reply==='TEST teşekkür ederim','verified review with reply is public');
   assert.equal(Object.keys(myReview).some(k=>/user|customer|order/.test(k)),false,'no customer or order ids leak');
   await as('postgres');assert.equal(await scalar("select count(*)::int from audit_logs where entity_id=$1 and action='review.reply'",[reviewId]),1);
   checks.push('Verified reviews: public list only carries completed-order reviews with the provider reply; only the provider replies, once, 2–600 chars, audited');
   // FUWU Home: bakım hatırlatması yalnızca kendi tamamlanmış siparişi için, 1–24 ay; vadesi gelen bir kez talep edilir (service_role).
   await as('authenticated',other);await fails('select home_reminder_set($1,6)',[order.id],/transition_forbidden/);
   await as('authenticated',customer);
   assert.equal((await scalar('select home_reminder_set($1,30)',[order.id])).error,'invalid_selection');
   assert.equal((await scalar('select home_reminder_set($1,6)',[order.id])).months,6);
   assert.equal(await scalar('select months from home_maintenance_reminders where order_id=$1',[order.id]),6,'customer reads own reminder');
   await as('authenticated',other);assert.equal((await db.query('select * from home_maintenance_reminders')).rows.length,0,'others cannot read reminders');
   await as('authenticated',customer);
   await fails('insert into home_maintenance_reminders(order_id,user_id,months,remind_at) values($1,$2,6,now())',[order.id,customer],/permission denied/);
   await fails('update home_maintenance_reminders set months=1 where order_id=$1',[order.id],/permission denied/);
   await fails('delete from home_maintenance_reminders where order_id=$1',[order.id],/permission denied/);
   assert.equal(await scalar('select months from home_maintenance_reminders where order_id=$1',[order.id]),6,'customer cannot change the reminder outside home_reminder_set');
   await as('authenticated',customer);await fails('select * from commerce_claim_due_maintenance_reminders(10)',[],/permission denied/);
   await as('postgres');await db.query("update home_maintenance_reminders set remind_at=now()-interval '1 minute' where order_id=$1",[order.id]);
   await as('service_role');
   const dueHome=(await db.query('select * from commerce_claim_due_maintenance_reminders(10)')).rows.filter(r=>r.order_id===order.id);
   assert.equal(dueHome.length,1);assert.equal(dueHome[0].user_id,customer);
   assert.equal((await db.query('select * from commerce_claim_due_maintenance_reminders(10)')).rows.some(r=>r.order_id===order.id),false,'maintenance reminder is sent once');
   await as('authenticated',customer);assert.equal((await scalar('select home_reminder_set($1,null)',[order.id])).months,null);
   await as('postgres');assert.equal(await scalar('select count(*)::int from home_maintenance_reminders where order_id=$1',[order.id]),0);
   checks.push('FUWU Home: maintenance reminder is per own completed order, 1–24 months, readable only by its customer, claimed once by service_role, removable');
   // Yapay zekâ kullanımı: tablo sunucuya kapalı; admin RPC fiyat girilmeden maliyet uydurmaz.
   await as('authenticated',owner);await fails("insert into ai_usage(provider,model,input_tokens,output_tokens) values('openai','m',1,1)",[],/permission denied/);
   await fails('select admin_ai_usage(30)',[],/forbidden/);
   await as('postgres');await db.query("insert into ai_usage(provider,model,feature,input_tokens,output_tokens,cached_input_tokens) values('anthropic','claude-haiku-5-5','fuwi',1000,200,800)");
   const dpAdmin=randomUUID();await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'dp-admin@example.invalid',now())",[dpAdmin]);await db.query("update profiles set role='admin' where id=$1",[dpAdmin]);
   await as('authenticated',dpAdmin);
   let usage=await scalar('select admin_ai_usage(30)');assert.equal(usage.calls,1);assert.equal(usage.input_tokens,1000);assert.equal(usage.cost_micro_usd,null,'no price → no cost');
   await as('postgres');await db.query(`insert into app_settings(key,value) values('ai_model_prices','{"claude-haiku-5-5":{"input_per_m_usd":1,"cached_input_per_m_usd":0.1,"output_per_m_usd":5}}') on conflict(key) do update set value=excluded.value`);
   await as('authenticated',dpAdmin);usage=await scalar('select admin_ai_usage(30)');
   assert.equal(Number(usage.cost_micro_usd),Math.round(200*1+800*0.1+200*5),'cost = tokens × price per token (micro USD)');assert.equal(Number(usage.unpriced_calls),0);
   await as('postgres');await db.query("insert into ai_usage(provider,model,feature,input_tokens,output_tokens,cached_input_tokens) values('openai','gpt-unpriced','fuwi',500,50,0)");
   await as('authenticated',dpAdmin);usage=await scalar('select admin_ai_usage(30)');
   assert.equal(Number(usage.cost_micro_usd),Math.round(200*1+800*0.1+200*5),'unpriced model is not counted as $0');assert.equal(Number(usage.unpriced_calls),1,'unpriced calls are reported separately');
   await as('postgres');await db.query("update app_settings set value='not json' where key='ai_model_prices'");
   await as('authenticated',dpAdmin);usage=await scalar('select admin_ai_usage(30)');assert.equal(usage.calls,2);assert.equal(usage.cost_micro_usd,null,'invalid price JSON is ignored, tokens still reported');
   await as('postgres');await db.query("delete from ai_usage where model='gpt-unpriced'");

   // ---- Hesap askıya alma: veritabanı seviyesinde uygulanır ----
   await as('authenticated',customer);await fails("select admin_set_suspension($1,'test')",[other],/forbidden/);
   await as('authenticated',dpAdmin);
   assert.equal((await scalar("select admin_set_suspension($1,'test')",[dpAdmin])).error,'cannot_suspend_admin');
   assert.equal((await scalar("select admin_set_suspension($1,'E2E: şüpheli işlem')",[other])).suspended,true,'admin suspends a customer');
   await as('authenticated',other);
   await as('postgres');const freshSlots=(await db.query('select * from commerce_slots($1,$2,$3)',[offer,new Date(Date.now()+4*86400000).toISOString().slice(0,10),district])).rows;await as('authenticated',other);
   const plainQuote=await scalar("select commerce_quote_basket($1,'[]')",[offer]);
   await fails("select commerce_place_order($1,$2,$3,'TEST Askı Mah. No 1',$4,$5,'[]','PAY_AT_DOOR',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,freshSlots[0].starts_at,district,randomUUID(),plainQuote.total_minor],/account_suspended/);
   await as('authenticated',customer);
   await as('authenticated',dpAdmin);assert.equal((await scalar("select admin_set_suspension($1,'E2E: usta askı')",[owner])).suspended,true,'admin suspends the provider');
   await as('anon');assert.equal(await scalar('select provider_is_published($1)',[pid]),false,'suspended provider is unpublished');
   await as('authenticated',owner);
   await fails("select order_chat_send($1,'Askıdan mesaj')",[order.id],/account_suspended/);
   await fails("select commerce_transition_order($1,'COMPLETED')",[order.id],/account_suspended|transition_forbidden/);
   await as('authenticated',dpAdmin);
   assert.equal((await scalar("select admin_set_suspension($1,null)",[owner])).suspended,false,'admin lifts the suspension');
   assert.equal((await scalar("select admin_set_suspension($1,null)",[other])).suspended,false);
   await as('anon');assert.equal(await scalar('select provider_is_published($1)',[pid]),true,'provider is published again');
   await as('postgres');assert.equal(Number(await scalar("select count(*) from audit_logs where action in ('admin.user.suspended','admin.user.unsuspended')")),4,'every decision is audited');

   // ---- Onaysız usta: yayında değil, satın alınamaz ----
   await db.query("update providers set is_approved=false where id=$1",[pid]);
   await as('anon');assert.equal(await scalar('select provider_is_published($1)',[pid]),false,'unapproved provider is not published');
   await as('authenticated',customer);
   await fails("select commerce_place_order($1,$2,$3,'TEST Onay Mah. No 1',$4,$5,'[]','PAY_AT_DOOR',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,freshSlots[1].starts_at,district,randomUUID(),plainQuote.total_minor],/provider_unavailable|offering_unavailable|not_published|forbidden|unavailable/);
   await as('postgres');await db.query("update providers set is_approved=true where id=$1",[pid]);
   checks.push('AI usage: server-only table; admin RPC reports tokens, cost only when model prices are configured');
   // Sohbet iş bitiminden 24 saat sonra kapanır.
   await as('authenticated',customer);assert.ok((await scalar('select order_chat_send($1,$2)',[order.id,'Teşekkürler!'])).id,'chat stays open right after completion');
   await as('postgres');await db.query("update commerce_orders set updated_at=now()-interval '2 days' where id=$1",[order.id]);
   await as('authenticated',customer);assert.equal((await scalar('select order_chat_send($1,$2)',[order.id,'Merhaba'])).error,'chat_closed');
   await as('postgres');await db.query("update commerce_orders set updated_at=now()-interval '15 days' where id=$1",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar('select trust_customer_rating($1)',[order.id])).can_rate,false);
   await as('postgres');await db.query("delete from customer_ratings where order_id=$1",[order.id]);
   await as('authenticated',owner);assert.equal((await scalar('select trust_rate_customer($1,5)',[order.id])).error,'rating_closed','rating window is 14 days');
   await as('postgres');await db.query("update commerce_orders set updated_at=now() where id=$1",[order.id]);
   checks.push('Two-sided ratings: only the provider rates the customer, once, within 14 days, with fixed tags; providers see aggregates only; chat closes 24 h after completion');
   await as('postgres');
   assert.equal(Number(await scalar('select count(*) from order_presence where order_id=$1',[order.id])),0,'locations purged when order closes');
   assert.equal(Number(await scalar('select count(*) from fuwu_private.order_site where order_id=$1',[order.id])),0,'site purged when order closes');
   assert.equal(Number(await scalar("select count(*) from audit_logs where entity_id=$1 and action='trust.presence.verified' and not (metadata ? 'lat') and not (metadata ? 'lng')",[order.id])),2,'audit keeps steps and distance, never coordinates');
   await as('authenticated',customer);assert.equal((await scalar('select trust_share_location($1,41,29,10)',[order.id])).error,'presence_closed','no sharing after completion');
   checks.push('Two-sided location: code only when both near (≤200 m, fresh, accurate), start and finish re-verified at the site, coordinates never exposed and purged on close');
   await as('postgres');
   const paid=await row('select payment_status,door_payment_collected_at from commerce_orders where id=$1',[order.id]);
   assert.equal(paid.payment_status,'PAID');assert.ok(paid.door_payment_collected_at);
   await as('authenticated',owner);
   const fin=await scalar('select commerce_provider_finance($1)',[pid]);
   assert.equal(Number(fin.door_completed_count),1);assert.equal(Number(fin.door_collected_minor),quote.total_minor);
   assert.equal(Number(fin.door_platform_due_minor),quote.commission_minor+quote.customer_fee_minor);
   assert.equal(Number(fin.pending_minor),0,'no card payout is promised for door orders');
   await as('authenticated',admin);
   assert.equal((await scalar('select commerce_admin_reconciliation(1)')).orders.some(o=>o.id===order.id),false);
   checks.push('Direct purchase: door code → start → completion → customer confirmation marks pay-at-door PAID once; provider sees collected amount and FUWU share, never a card payout');
   // Admin iş kuyruğu ve sipariş dosyası: yalnızca admin; yazışma yalnızca uyuşmazlıkta görünür ve her okuma kayda geçer.
   const queue=await scalar('select admin_work_queue()');
   for(const key of ['applications','documents','publication','disputes','overdue','refunds','support','orders_today','gmv_today_minor','active_now']) assert.ok(Number.isFinite(Number(queue[key])),key);
   const file=await scalar('select admin_order_file($1)',[order.id]);
   assert.equal(file.order.id,order.id);assert.ok(file.timeline.length>0,'timeline comes from the audit log');assert.ok(Number(file.message_count)>0);
   assert.equal(file.messages,null,'chat stays private unless the order is disputed');assert.equal(file.messages_readable,false);
   assert.ok(file.timeline.some(e=>e.action==='trust.presence.verified'&&['customer','provider'].includes(e.actor)),'timeline attributes actors');
   await as('authenticated',customer);await fails('select admin_work_queue()',[],/forbidden/);await fails('select admin_order_file($1)',[order.id],/forbidden/);
   await scalar("select commerce_transition_order($1,'DISPUTED')",[order.id]);
   await as('authenticated',admin);const disputedFile=await scalar('select admin_order_file($1)',[order.id]);
   assert.equal(disputedFile.order.status,'DISPUTED');assert.ok(disputedFile.messages.length>0,'disputes expose the chat to admins');
   assert.ok(Number((await scalar('select admin_work_queue()')).disputes)>=1);
   await as('postgres');assert.equal(Number(await scalar("select count(*) from audit_logs where entity_id=$1 and action='admin.order.chat_viewed'",[order.id])),1,'every chat read is audited');
   checks.push('Admin work queue and order file: admin-only counts and timeline; order chat readable only in disputes and every read is audited');
  }

  // İptal: başlamadan önce kapıda ödemeli sipariş ücretsiz iptal edilir, iade süreci açılmaz.
  await as('authenticated',customer);
  const later=slots.find(s=>new Date(s.starts_at)-Date.now()>6*3600*1000) ?? slots[Math.floor(slots.length/2)];
  const cancelMe=await place(later.starts_at,100000,[],'PAY_AT_DOOR',randomUUID());
  const cancelled=await scalar("select commerce_transition_order($1,'CANCELLED')",[cancelMe.id]);
  assert.equal(cancelled.status,'CANCELLED');
  checks.push('Direct purchase: customer cancels an upcoming pay-at-door order without a refund process');

  // Admin ekstra yönetimi: yalnızca admin, denetim kaydıyla.
  await as('authenticated',other);
  await fails("select commerce_admin_save_addon($1)",[JSON.stringify({service_id:service,slug:'yeni',name:'TEST Yeni',price_minor:'20000'})],/forbidden/);
  await fails('insert into service_addons(service_id,slug,name,price_minor) values($1,$2,$3,$4)',[service,'x','TEST x',100],/permission denied/);
  await as('authenticated',admin);
  const saved=await scalar("select commerce_admin_save_addon($1)",[JSON.stringify({service_id:service,slug:'yeni',name:'TEST Yeni',price_minor:'20000',max_quantity:'2'})]);
  await fails("select commerce_admin_save_addon($1)",[JSON.stringify({service_id:service,slug:'Bad Slug',name:'TEST',price_minor:'20000'})],/invalid_addon/);
  await as('postgres');
  assert.equal(Number(await scalar("select count(*) from audit_logs where action='catalog.addon.saved' and metadata->>'addon_id'=$1",[saved])),1);
  await as('anon');
  assert.equal(Number(await scalar('select count(*) from service_addons where id=$1',[hidden])),0,'inactive extras hidden from public');
  checks.push('Direct purchase: only admins manage extras (audited); browsers cannot write; inactive extras are not public');

  // Kapıda ödeme admin ayarıyla kapatılabilir.
  await as('postgres');await db.query("update app_settings set value='false' where key='pay_at_door_enabled'");
  await as('authenticated',customer);
  await fails("select commerce_place_order($1,$2,$3,'TEST Moda Mah. Örnek Sok. No 1 D 2',$4,100000,'[]','PAY_AT_DOOR',null,false,'fuwu-fees-v1','mesafeli-hizmet-2026-11-24',true)",[offer,slots[Math.max(1,slots.length-3)].starts_at,district,randomUUID()],/pay_at_door_closed/);
  checks.push('Direct purchase: pay-at-door can be switched off from app settings without a deploy');
 } finally {
  await db.query('reset role');
  await db.query('rollback');
 }
}
