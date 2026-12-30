import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Usta ekibi: atanmamış üye ve yabancı hiçbir şey göremez/yapamaz; atanan üye saha adımlarını yapar ama ücret alanlarını
// görmez; atama varsa işe başlama yalnızca o üyenin Face ID'siyle olur; ekipten çıkarılan üye erişimini hemen kaybeder.
// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function crewChecks(db, checks) {
 const owner=randomUUID(),member=randomUUID(),outsider=randomUUID(),customer=randomUUID(),pid=randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.query(`set role ${role}`);};
 await as('postgres');
 await db.query("insert into auth.users(id,email) values($1,'crew-owner@example.invalid'),($2,'crew-member@example.invalid'),($3,'crew-outsider@example.invalid'),($4,'crew-customer@example.invalid')",[owner,member,outsider,customer]);
 await db.query("update auth.users set email_confirmed_at=now() where id=$1",[customer]);
 await db.query("insert into profiles(id,role) values($1,'customer'),($2,'customer'),($3,'customer'),($4,'customer') on conflict(id) do nothing",[owner,member,outsider,customer]);
 const cat=await scalar("insert into service_categories(name,slug) values('TEST Crew Category','test-crew-'||gen_random_uuid()) returning id");
 const district=await scalar("insert into districts(name,slug) values('TEST Crew District','test-crew-'||gen_random_uuid()) returning id");
 await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,is_active,is_approved) values($1,$2,'TEST Crew Provider','+905550006666',$3,$4,'TEST factual provider service description.',true,true)",[pid,owner,cat,district]);
 const service=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-crew-'||gen_random_uuid(),'TEST Crew Service','TEST Description','TEST scope','/test.png','FIXED_PRICE') returning id",[cat]);
 const offer=await scalar("insert into provider_service_offerings(provider_id,service_id,price_minor,duration_minutes,district_ids) values($1,$2,10000,60,array[$3]::uuid[]) returning id",[pid,service,district]);
 const order=await scalar("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '30 minutes',now()+interval '90 minutes',10000,1000,9000,'CONFIRMED',now()+interval '10 minutes',gen_random_uuid()) returning id",[customer,pid,offer,district]);
 const mid=await scalar("insert into provider_team_members(provider_id,user_id,display_name,status,joined_at,created_by) values($1,$2,'TEST Çırak','active',now(),$3) returning id",[pid,member,owner]);

 // Atanmadan önce üye de yabancı gibidir.
 await as('authenticated',member);
 assert.equal(await scalar('select crew_order_view($1)',[order]),null,'atanmamış üye siparişi göremez');
 await assert.rejects(db.query("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order]),/transition_forbidden/,'atanmamış üye durum değiştiremez');
 await assert.rejects(db.query('select trust_share_location($1,41.0,29.0,10)',[order]),/forbidden/,'atanmamış üye konum paylaşamaz');
 assert.deepEqual(await scalar('select crew_my_orders()'),[]);
 await as('authenticated',customer);
 assert.equal(await scalar('select commerce_order_crew($1)',[order]),null,'atama yokken müşteri ekip bilgisi görmez');

 await as('postgres');
 await db.query("insert into order_crew_assignments(order_id,member_id,assigned_by) values($1,$2,$3)",[order,mid,owner]);
 await as('authenticated',customer);
 const pendingCrew=await scalar('select commerce_order_crew($1)',[order]);
 assert.equal(pendingCrew.name,'TEST Çırak','müşteri gelecek kişinin adını görür');assert.equal(pendingCrew.face_ready,false);assert.equal(pendingCrew.decision,'pending','atama müşteri onayı bekler');
 // Müşteri onaylamadan üye hiçbir şey göremez, yola çıkamaz (20261230100000).
 await as('authenticated',member);
 assert.equal(await scalar('select crew_order_view($1)',[order]),null,'onaysız üye siparişi göremez');
 await assert.rejects(db.query("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order]),/transition_forbidden/,'onaysız üye durum değiştiremez');
 await as('postgres');
 await db.query("update order_crew_assignments set customer_decision='approved',customer_decided_at=now() where order_id=$1",[order]);
 await as('authenticated',customer);
 assert.equal((await scalar('select commerce_order_crew($1)',[order])).decision,'approved','müşteri onayı görünür');

 await as('authenticated',outsider);
 assert.equal(await scalar('select crew_order_view($1)',[order]),null,'yabancı atanmış siparişi göremez');
 assert.equal(await scalar('select commerce_order_crew($1)',[order]),null,'yabancı ekip bilgisini göremez');
 await assert.rejects(db.query("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order]),/transition_forbidden/);

 await as('authenticated',member);
 const view=await scalar('select crew_order_view($1)',[order]);
 assert.equal(view.order.id,order);
 assert.equal(view.order.customer_id,null,'ekip üyesi müşteri kimliğini görmez');
 for(const key of ['commission_minor','provider_gross_minor','processor_fee_minor','idempotency_key','legal_parties']) assert.equal(key in view.order,false,`ekip üyesi ${key} görmez`);
 assert.equal(view.member_name,'TEST Çırak');
 assert.equal((await scalar('select crew_my_orders()'))[0].id,order);
 await as('postgres');
 const ownerDepartKey=await scalar("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'crew-owner-depart-0001','crew-owner-depart-public-01','Usta telefonu 2',$2) returning id",[pid,owner]);
 const memberDepartKey=await scalar("insert into provider_passkeys(provider_id,member_id,credential_id,public_key,label,created_by) values($1,$2,'crew-member-depart-001','crew-member-depart-public-1','Çırak telefonu 2',$3) returning id",[pid,mid,member]);
 // Yedek yol (e-posta kodu): atama varken ustanın kendi hesabıyla verdiği onay üyeye geçmez.
 await db.query("insert into order_depart_verifications(order_id,passkey_id,method,user_id) values($1,null,'email',$2)",[order,owner]);
 await as('authenticated',member);
 assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order])).error,'face_verification_required','atama varken ustanın e-posta onayı üyeye geçmez');
 await as('postgres');
 await db.query("update order_depart_verifications set method='passkey',user_id=null,passkey_id=$2,verified_at=now(),consumed_at=null where order_id=$1",[order,ownerDepartKey]);
 await as('authenticated',member);
 assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order])).error,'face_verification_required','atama varken başka cihazın yola çıkış onayı geçmez');
 await as('postgres');
 await db.query("update order_depart_verifications set passkey_id=$2,verified_at=now(),consumed_at=null where order_id=$1",[order,memberDepartKey]);
 await as('authenticated',member);
 assert.equal((await scalar("select commerce_transition_order($1,'PROVIDER_ON_THE_WAY')",[order])).status,'PROVIDER_ON_THE_WAY','atanan üye kendi Face ID onayıyla yola çıkar');
 assert.equal((await scalar('select trust_share_location($1,41.0,29.0,10)',[order])).side ?? 'provider','provider');
 await assert.rejects(db.query("select commerce_transition_order($1,'CANCELLED')",[order]),/transition_forbidden/,'ekip üyesi siparişi iptal edemez');

 // Face ID: atama varken ustanın kendi cihazı yetmez; yalnızca atanan üyenin cihazı geçerli.
 await as('postgres');
 const ownerKey=await scalar("insert into provider_passkeys(provider_id,credential_id,public_key,label,created_by) values($1,'crew-owner-credential-0001','crew-owner-public-key-0001','Usta telefonu',$2) returning id",[pid,owner]);
 const memberKey=await scalar("insert into provider_passkeys(provider_id,member_id,credential_id,public_key,label,created_by) values($1,$2,'crew-member-credential-001','crew-member-public-key-001','Çırak telefonu',$3) returning id",[pid,mid,member]);
 await db.query("insert into order_presence(order_id,side,lat,lng,accuracy_m) values($1,'customer',41.0,29.0,10),($1,'provider',41.0001,29.0001,10) on conflict(order_id,side) do update set lat=excluded.lat,lng=excluded.lng,recorded_at=now()",[order]);
 await db.query("insert into order_start_verifications(order_id,passkey_id,verified_at) values($1,$2,now()) on conflict(order_id) do update set passkey_id=excluded.passkey_id,verified_at=now(),consumed_at=null",[order,ownerKey]);
 await as('authenticated',member);
 assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS','123456')",[order])).error,'face_verification_required','atama varken başka cihazın onayı geçmez');
 await as('postgres');
 await db.query("update order_start_verifications set passkey_id=$2,verified_at=now(),consumed_at=null where order_id=$1",[order,memberKey]);
 await as('authenticated',member);
 assert.equal((await scalar("select commerce_transition_order($1,'IN_PROGRESS','123456')",[order])).error,'invalid_service_code','atanan üyenin Face ID onayı geçer; sıradaki adım kapı kodu');
 await as('authenticated',customer);
 assert.equal((await scalar('select commerce_order_crew($1)',[order])).face_ready,true);

 // Ekipten çıkarılan üye erişimini hemen kaybeder.
 await as('postgres');
 await db.query("update provider_team_members set status='removed',removed_at=now() where id=$1",[mid]);
 await as('authenticated',member);
 assert.equal(await scalar('select crew_order_view($1)',[order]),null,'çıkarılan üye siparişi göremez');
 await assert.rejects(db.query("select commerce_transition_order($1,'IN_PROGRESS','123456')",[order]),/transition_forbidden/,'çıkarılan üye işlem yapamaz');
 await as('anon');
 await assert.rejects(db.query('select crew_my_orders()'),/permission denied/);
 await assert.rejects(db.query('select count(*) from provider_team_members'),/permission denied/,'ekip tablosu doğrudan okunamaz');
 await as('postgres');
 checks.push('Crew: unassigned/outsider/removed members denied; assigned member does field steps without finance fields; start Face ID bound to the assigned member');
}
