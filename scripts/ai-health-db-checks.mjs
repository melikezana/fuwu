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
}
