import assert from 'node:assert/strict';

// Yapay zekâ sağlayıcı sağlığı: yalnızca service_role yazar, yalnızca bilinen adlar kabul edilir,
// katılımcılar sahte kanıt yazamaz ve okuyamaz.
// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function aiHealthChecks(db, checks) {
 const as=async(role)=>{await db.query('reset role');await db.query(`set role ${role}`);};
 await as('service_role');
 await db.query("select commerce_record_health('ai_anthropic',false,'TEST credit')");
 await db.query("select commerce_record_health('ai_openai',true,'TEST ok')");
 await assert.rejects(db.query("select commerce_record_health('ai_unknown',true,'TEST')"),/check constraint/);
 await as('authenticated');
 await assert.rejects(db.query("select commerce_record_health('ai_openai',true,'spoof')"),/permission denied/);
 await as('anon');
 await assert.rejects(db.query("select commerce_record_health('ai_openai',true,'spoof')"),/permission denied/);
 await as('postgres');
 const rows=(await db.query("select name,passed,detail from operations_health_checks where name like 'ai\\_%' order by name")).rows;
 assert.deepEqual(rows.map(r=>[r.name,r.passed,r.detail]),[['ai_anthropic',false,'TEST credit'],['ai_openai',true,'TEST ok']]);
 await db.query("delete from operations_health_checks where name like 'ai\\_%'");
 checks.push('AI health: only service_role records ai_anthropic/ai_openai evidence; unknown names and participant writes rejected');

 // Müşteri hazırlık kartı önbelleği: istemciye tamamen kapalı, yalnızca sunucu.
 for (const role of ['anon','authenticated']) {
  await as(role);
  await assert.rejects(db.query('select * from order_customer_guides limit 1'),/permission denied/);
  await assert.rejects(db.query("insert into order_customer_guides(order_id,input_hash,guide) values (gen_random_uuid(),repeat('a',64),'{}')"),/permission denied/);
 }
 await as('service_role');
 await db.query('select count(*) from order_customer_guides');
 await as('postgres');
 const restrictive=(await db.query("select count(*)::int n from pg_policies where tablename='order_customer_guides' and permissive='RESTRICTIVE' and qual='false'")).rows[0].n;
 assert.equal(restrictive,1);
 // Admin kontrollü bildirim fonksiyonu anon tarafından çağrılamaz.
 const anonNotify=(await db.query("select has_function_privilege('anon','public.notify_eligible_providers_for_request(uuid)','execute') v")).rows[0].v;
 assert.equal(anonNotify,false);
 checks.push('Fuwi panels: order_customer_guides is server-only; anon cannot execute notify_eligible_providers_for_request');

 // Bildirim token'ları: istemciye kapalı; biçimi dışındaki değer reddedilir.
 for (const role of ['anon','authenticated']) {
  await as(role);
  await assert.rejects(db.query('select * from push_tokens limit 1'),/permission denied/);
  await assert.rejects(db.query('select * from web_push_subscriptions limit 1'),/permission denied/);
 }
 await as('service_role');
 await assert.rejects(db.query("insert into push_tokens(token,user_id,platform) values ('not-a-token',gen_random_uuid(),'ios')"),/check constraint|violates/);
 await as('postgres');
 await as('service_role');
 await assert.rejects(db.query("insert into web_push_subscriptions(endpoint,user_id,p256dh,auth) values ('http://169.254.169.254/x',gen_random_uuid(),repeat('B',87),repeat('a',22))"),/check constraint|violates/);
 await as('postgres');
 checks.push('Push tokens and web push subscriptions: server-only tables, malformed tokens and non-https endpoints rejected');
}
