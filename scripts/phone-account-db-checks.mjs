import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Telefonla hesap: SMS ile doğrulanan numara profile yazılır, doğrulanmamış numara yazılmaz; ilk giriş adı ve
// izinleri yalnızca oturum sahibi kaydeder; izin kayıtları istemciye kapalıdır; SMS sağlık kaydı yalnızca sunucudan.
// Invoked ONLY with the disposable loopback PostgreSQL created by the chain runner.
export async function phoneAccountChecks(db, checks) {
 const user=randomUUID(),other=randomUUID();
 const as=async(role,id='')=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.query(`set role ${role}`);};
 const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 await as('postgres');

 // Supabase numarayı kod gönderilirken yazar, kod doğrulanınca onaylar.
 await db.query("insert into auth.users(id,phone) values($1,'905551112233'),($2,'905551114455')",[user,other]);
 await db.query("insert into profiles(id,role) values($1,'customer'),($2,'customer') on conflict(id) do nothing",[user,other]);
 assert.equal(await one('select phone from profiles where id=$1',[user]),null,'doğrulanmamış numara profile yazılmaz');
 await db.query('update auth.users set phone_confirmed_at=now() where id=$1',[user]);
 assert.equal(await one('select phone from profiles where id=$1',[user]),'+905551112233','doğrulanan numara profile yazılır');
 // Telefon değişikliği: yeni numara doğrulanınca profil güncellenir.
 await db.query("update auth.users set phone='905559998877',phone_confirmed_at=now() where id=$1",[user]);
 assert.equal(await one('select phone from profiles where id=$1',[user]),'+905559998877');

 await as('anon');
 await assert.rejects(db.query('select account_profile_state()'),/permission denied/);
 await assert.rejects(db.query("select account_complete_profile('Ayşe Yılmaz',true,'2026-12','ios')"),/permission denied/);
 await assert.rejects(db.query("select account_set_marketing(true,'ios')"),/permission denied/);

 await as('authenticated',user);
 let state=await one('select account_profile_state()');
 assert.equal(state.needs_name,true); assert.equal(state.phone_verified,true); assert.equal(state.marketing,false); assert.equal(state.role,'customer');
 for (const bad of ['A','<script>','Ali 123','x'.repeat(81),'   ']) {
  assert.equal((await one('select account_complete_profile($1,false,$2,$3)',[bad,'2026-12','ios'])).error,'invalid_name',bad);
 }
 assert.equal((await one("select account_complete_profile('Ayşe Yılmaz',false,'bad version!','ios')")).error,'invalid_request');
 assert.equal((await one("select account_complete_profile('Ayşe Yılmaz',false,'2026-12','desktop')")).error,'invalid_request');
 const done=await one("select account_complete_profile('  Ayşe   Nur Yılmaz-Öztürk ',true,'2026-12','ios')");
 assert.equal(done.ok,true); assert.equal(done.full_name,'Ayşe Nur Yılmaz-Öztürk');
 state=await one('select account_profile_state()');
 assert.equal(state.needs_name,false); assert.equal(state.marketing,true); assert.equal(state.full_name,'Ayşe Nur Yılmaz-Öztürk');
 assert.equal((await one("select account_set_marketing(false,'android')")).ok,true);
 assert.equal((await one('select account_profile_state()')).marketing,false);
 await assert.rejects(db.query('select * from account_consent_events limit 1'),/permission denied/);
 await assert.rejects(db.query("insert into account_consent_events(user_id,kind,granted,version,source) values($1,'marketing',true,'x','ios')",[other]),/permission denied/);
 // Rol bu yoldan değişmez; başkasının profiline dokunulmaz.
 assert.equal(await one('select role from profiles where id=$1',[user]),'customer');

 await as('authenticated',other);
 assert.equal((await one('select account_profile_state()')).phone_verified,false);
 await as('postgres');
 assert.equal(await one('select full_name from profiles where id=$1',[other]),null);
 const events=(await db.query('select kind,granted,source from account_consent_events where user_id=$1 order by id',[user])).rows.map(r=>`${r.kind}:${r.granted}:${r.source}`);
 assert.deepEqual(events,['terms:true:ios','marketing:true:ios','marketing:false:android']);
 const restrictive=await one("select count(*)::int from pg_policies where tablename='account_consent_events' and permissive='RESTRICTIVE' and qual='false'");
 assert.equal(restrictive,1);

 // Çok sık çağrı kaydı şişiremez.
 await as('authenticated',user);
 let limited=false;
 for (let i=0;i<45&&!limited;i++) limited=(await one("select account_set_marketing(true,'ios')")).error==='rate_limited';
 assert.equal(limited,true,'saatlik sınır');

 // SMS sağlık kanıtı
 await assert.rejects(db.query("select commerce_record_health('sms',true,'spoof')"),/permission denied/);
 await as('service_role');
 await db.query("select commerce_record_health('sms',false,'TEST Netgsm 30')");
 await as('postgres');
 assert.equal(await one("select passed from operations_health_checks where name='sms'"),false);
 await db.query("delete from operations_health_checks where name='sms'");
 await db.query('delete from account_consent_events where user_id in ($1,$2)',[user,other]);
 checks.push('Phone accounts: verified phone syncs to profile, unverified does not; name/consent RPC owner-only with validation and rate limit; consent log server-only; sms health service_role only');
}
