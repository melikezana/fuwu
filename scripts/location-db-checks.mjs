import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Konum: ustanın çalışma noktası yalnızca yaklaşık uzaklık olarak döner; siparişin varış noktası yalnızca
// müşterisine ve aktif siparişte ustasına görünür, sipariş bitince silinir.
// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function locationChecks(db, checks) {
 const owner=randomUUID(),customer=randomUUID(),other=randomUUID(),pid=randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.query(`set role ${role}`);};
 await as('postgres');
 await db.query("insert into auth.users(id,email) values($1,'loc-owner@example.invalid'),($2,'loc-customer@example.invalid'),($3,'loc-other@example.invalid')",[owner,customer,other]);
 await db.query("update auth.users set email_confirmed_at=now() where id=$1",[customer]);
 const cat=await scalar("insert into service_categories(name,slug) values('TEST Location Category','test-loc-'||gen_random_uuid()) returning id");
 const district=await scalar("insert into districts(name,slug) values('TEST Location District','test-loc-'||gen_random_uuid()) returning id");
 await db.query("insert into providers(id,user_id,name,phone,category_id,district_id,description,is_active,is_approved) values($1,$2,'TEST Location Provider','+905550002222',$3,$4,'TEST factual provider service description.',true,true)",[pid,owner,cat,district]);

 // Usta olmayan kullanıcı çalışma noktası kaydedemez; usta Türkiye dışı nokta kaydedemez.
 await as('authenticated',other);
 await assert.rejects(db.query('select provider_set_base_location(41.0,29.0)'),/provider_required/);
 await as('authenticated',owner);
 assert.equal((await scalar('select provider_set_base_location(48.85,2.35)')).error,'outside_service_area');
 assert.equal((await scalar('select provider_set_base_location(40.99123456,29.02678912)')).saved,true);
 const own=await scalar('select provider_base_location()');
 assert.deepEqual([own.lat,own.lng],[40.9912,29.0268],'nokta 4 basamağa yuvarlanır');
 await as('authenticated',other);
 assert.equal(await scalar('select provider_base_location()'),null,'başkasının noktası görünmez');

 // Uzaklık: anonim çağrı yalnızca 100 m'ye yuvarlı uzaklık ve ilçe döndürür, koordinat döndürmez.
 await as('anon');
 const rows=(await db.query('select * from commerce_provider_distances(41.0001,29.0268,array[$1]::uuid[])',[pid])).rows;
 assert.equal(rows.length,1);
 assert.deepEqual(Object.keys(rows[0]).sort(),['distance_m','district_id','provider_id']);
 assert.equal(rows[0].distance_m,1000,'≈990 m → 1000 m');
 assert.equal((await db.query('select * from commerce_provider_distances(48.85,2.35,array[$1]::uuid[])',[pid])).rowCount,0,'hizmet bölgesi dışı sorgu boş');
 await as('postgres');
 await db.query('update providers set is_approved=false where id=$1',[pid]);
 await as('anon');
 assert.equal((await db.query('select * from commerce_provider_distances(41.0,29.0,array[$1]::uuid[])',[pid])).rowCount,0,'onaysız usta listelenmez');
 await as('postgres');
 await db.query('update providers set is_approved=true where id=$1',[pid]);

 // Varış noktası: yalnızca müşteri yazar; müşteri ve aktif siparişte usta okur; yabancı okuyamaz; iş bitince silinir.
 const service=await scalar("insert into service_catalog(category_id,slug,name,description,scope,image_url,pricing_type) values($1,'test-loc-'||gen_random_uuid(),'TEST Location Service','TEST Description','TEST scope','/test.png','FIXED_PRICE') returning id",[cat]);
 const offer=await scalar("insert into provider_service_offerings(provider_id,service_id,price_minor,duration_minutes,district_ids) values($1,$2,10000,60,array[$3]::uuid[]) returning id",[pid,service,district]);
 const order=await scalar("insert into commerce_orders(customer_id,provider_id,offering_id,service_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,total_minor,commission_minor,provider_gross_minor,status,expires_at,idempotency_key) values($1,$2,$3,'TEST Service','TEST scope','TEST Provider',$4,'TEST District','TEST Isolated address only',now()+interval '2 hours',now()+interval '3 hours',10000,1000,9000,'CONFIRMED',now()+interval '10 minutes',gen_random_uuid()) returning id",[customer,pid,offer,district]);
 await as('authenticated',other);
 await assert.rejects(db.query('select commerce_set_order_destination($1,41.0,29.0)',[order]),/transition_forbidden/);
 assert.equal(await scalar('select commerce_order_destination($1)',[order]),null);
 await as('authenticated',owner);
 await assert.rejects(db.query('select commerce_set_order_destination($1,41.0,29.0)',[order]),/transition_forbidden/,'usta varış noktası yazamaz');
 await as('authenticated',customer);
 assert.equal((await scalar('select commerce_set_order_destination($1,48.85,2.35)',[order])).error,'outside_service_area');
 assert.equal((await scalar('select commerce_set_order_destination($1,40.9876543,29.0281234)',[order])).saved,true);
 assert.deepEqual(await scalar('select commerce_order_destination($1)',[order]),{lat:40.98765,lng:29.02812});
 await as('authenticated',owner);
 assert.deepEqual(await scalar('select commerce_order_destination($1)',[order]),{lat:40.98765,lng:29.02812},'onaylı siparişte usta görür');
 await as('postgres');
 await db.query("update commerce_orders set status='CANCELLED' where id=$1",[order]);
 assert.equal(await scalar('select count(*)::int from fuwu_private.order_destination where order_id=$1',[order]),0,'sipariş kapanınca nokta silinir');
 await as('authenticated',customer);
 assert.equal((await scalar('select commerce_set_order_destination($1,41.0,29.0)',[order])).error,'order_not_active');
 await as('postgres');
 checks.push('Location: provider base point only via own session and inside Turkey; public distance rounded to 100 m without coordinates and only for approved providers; order destination writable only by the customer, readable by customer and active provider, purged when the order leaves active states');
}
