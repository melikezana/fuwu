import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Hesap kapatma: yalnızca çağıranın hesabı kapanır; süren iş varken reddedilir; kişisel veriler silinir;
// sipariş kaydı varsa kimlik kaydı saklanır (retain), yoksa silinebilir (erase).
// Ayrıca gevşek ekleme politikalarının (with check true) zincirde bulunmadığını doğrular.
// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function accountClosureChecks(db, checks) {
 const plain=randomUUID(),owner=randomUUID(),admin=randomUUID(),pid=randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.query(`set role ${role}`);};
 await as('postgres');

 const loose=(await db.query(`select tablename,policyname from pg_policies where schemaname='public' and cmd in ('INSERT','ALL')
  and coalesce(with_check,'')='true' and (roles && array['anon','authenticated','public']::name[])`)).rows;
 assert.deepEqual(loose,[],'anon/authenticated için koşulsuz ekleme politikası olmamalı');

 await db.query("insert into auth.users(id,email) values($1,'close-plain@example.invalid'),($2,'close-owner@example.invalid'),($3,'close-admin@example.invalid')",[plain,owner,admin]);
 await db.query("update auth.users set email_confirmed_at=now() where id=$1",[plain]);
 await db.query("insert into profiles(id,role) values($1,'customer'),($2,'customer'),($3,'admin') on conflict(id) do update set role=excluded.role",[plain,owner,admin]);
 await db.query("update profiles set full_name='TEST Kişi',phone='+905550003333' where id in ($1,$2)",[plain,owner]);
 const cat=await scalar("insert into service_categories(name,slug) values('TEST Closure Category','test-close-'||gen_random_uuid()) returning id");
 const district=await scalar("insert into districts(name,slug) values('TEST Closure District','test-close-'||gen_random_uuid()) returning id");
 await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,whatsapp,is_active,is_approved) values($1,$2,'TEST Closure Provider','+905550004444',$3,$4,'TEST factual provider service description.','+905550004444',true,true)",[pid,owner,cat,district]);
 await db.query("insert into fuwu_private.provider_base_location(provider_id,lat,lng) values($1,41.0,29.0)",[pid]);

 await as('anon');
 await assert.rejects(db.query("select account_close_self('HESABIMI_SIL')"),/permission denied/,'anonim çağıramaz');
 await as('authenticated',plain);
 await assert.rejects(db.query("select account_close_self('evet')"),/confirmation_required/,'onay metni olmadan kapanmaz');
 await as('authenticated',admin);
 assert.equal((await scalar("select account_close_self('HESABIMI_SIL')")).error,'admin_account','yönetici hesabı uygulamadan kapanmaz');

 // Kişisel veri silinir, usta yayından kalkar, başkasının verisine dokunulmaz.
 await as('authenticated',owner);
 const closed=await scalar("select account_close_self('HESABIMI_SIL')");
 assert.deepEqual(closed,{ok:true,mode:'erase'},'sipariş kaydı yoksa erase');
 await as('postgres');
 const prof=(await db.query('select full_name,phone from profiles where id=$1',[owner])).rows[0];
 assert.deepEqual(prof,{full_name:'Silinmiş kullanıcı',phone:null});
 const prov=(await db.query('select is_active,description,whatsapp from providers where id=$1',[pid])).rows[0];
 assert.deepEqual(prov,{is_active:false,description:null,whatsapp:null});
 assert.equal(await scalar('select count(*)::int from fuwu_private.provider_base_location where provider_id=$1',[pid]),0);
 assert.equal(await scalar("select mode from fuwu_private.account_closures where user_id=$1",[owner]),'erase');
 assert.equal((await db.query('select full_name from profiles where id=$1',[plain])).rows[0].full_name,'TEST Kişi','başkasının profili değişmez');

 // Sipariş kaydı (bitmiş) varsa retain; süren sipariş varsa reddedilir.
 const seller=randomUUID(),pid2=randomUUID();
 await db.query("insert into auth.users(id,email) values($1,'close-seller@example.invalid')",[seller]);
 await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,is_active,is_approved) values($1,$2,'TEST Closure Seller','+905550005555',$3,$4,'TEST factual provider service description.',true,true)",[pid2,seller,cat,district]);
 const service=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-close-'||gen_random_uuid(),'TEST Closure Service','TEST Description','TEST scope','/test.png','FIXED_PRICE') returning id",[cat]);
 const offer=await scalar("insert into provider_service_offerings(provider_id,service_id,price_minor,duration_minutes,district_ids) values($1,$2,10000,60,array[$3]::uuid[]) returning id",[pid2,service,district]);
 const order=await scalar("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '2 hours',now()+interval '3 hours',10000,1000,9000,'CONFIRMED',now()+interval '10 minutes',gen_random_uuid()) returning id",[plain,pid2,offer,district]);
 await as('authenticated',plain);
 assert.equal((await scalar("select account_close_self('HESABIMI_SIL')")).error,'active_orders','süren sipariş varken müşteri hesabı kapanmaz');
 await as('authenticated',seller);
 assert.equal((await scalar("select account_close_self('HESABIMI_SIL')")).error,'active_orders','süren sipariş varken usta hesabı kapanmaz');
 await as('postgres');
 await db.query("update commerce_orders set status='CANCELLED' where id=$1",[order]);
 await as('authenticated',plain);
 assert.equal((await scalar("select account_close_self('HESABIMI_SIL')")).mode,'retain','geçmiş sipariş varsa kimlik kaydı saklanır');
 await as('postgres');
 assert.equal(await scalar('select count(*)::int from commerce_orders where id=$1',[order]),1,'sipariş kaydı yasal süre boyunca kalır');
 checks.push('Account closure: refuses active orders for both sides, retains identity and order record when retention applies');
 await as('postgres');
 checks.push('Account closure: session-only, admin refused, personal data erased, provider unpublished, no unconditional insert policies');
}
