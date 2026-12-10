import fs from "node:fs/promises";
import path from "node:path";
import { postgresRuntime } from "./testing/postgres.mjs";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import net from "node:net";
import assert from "node:assert/strict";
import { securitySchemaChecks } from "./security-schema-checks.mjs";
import { compareProviderSchema } from "./compare-provider-schema.mjs";
import { providerControlChecks, providerControlRace } from "./provider-control-db-checks.mjs";
import { prelaunchChecks } from "./prelaunch-db-checks.mjs";
import { trustChecks } from "./trust-db-checks.mjs";
import { auditAdvisorChecks } from "./audit-advisor-db-checks.mjs";
import { bolaChecks } from "./bola-db-checks.mjs";
import { directPurchaseChecks } from "./direct-purchase-db-checks.mjs";
import { distanceContractChecks } from "./distance-contract-db-checks.mjs";
import { locationChecks } from "./location-db-checks.mjs";
import { accountClosureChecks } from "./account-closure-db-checks.mjs";
import { crewChecks } from "./crew-db-checks.mjs";
import { aiHealthChecks } from "./ai-health-db-checks.mjs";
import { phoneAccountChecks } from "./phone-account-db-checks.mjs";
import { legacySnapshot as snapshotLegacy, verifyLegacyPreservation } from "./testing/legacy-preservation.mjs";
import { sourceHash, writeArtifactFile } from "./testing/evidence.mjs";

// No env file or remote URL is read. Bind only loopback, always stop our own cluster.
const runtime = path.resolve("artifacts/commerce-test-runtime");
await fs.mkdir(runtime, { recursive: true });
const { initdb, postgres, pg_ctl, Client } = postgresRuntime();
const data = path.join(runtime, `reliability-${Date.now()}`);
const output = path.resolve(process.env.MIGRATION_OUTPUT_DIR || "artifacts/backend-reliability");
await fs.mkdir(output, { recursive: true });
const listener = net.createServer(); await new Promise(r => listener.listen(0,"127.0.0.1",r));
const port = listener.address().port; await new Promise(r => listener.close(r));
const upgrade = process.argv.includes("--upgrade");
const productionUpgrade = process.argv.includes("--production-upgrade");
const observedOrders = process.argv.includes("--observed-orders");
if (observedOrders && !productionUpgrade) throw new Error("--observed-orders requires --production-upgrade");
const report = { sourceHash: sourceHash(), startedAt: new Date().toISOString(), scope: "Disposable PostgreSQL + platform DDL shim. Production-version replay excludes untracked schema drift unless explicitly overlaid; never hosted staging/Auth/Storage E2E", scenario: observedOrders ? "production_versions_with_observed_legacy_graph" : productionUpgrade ? "production_ledger_replay_only" : upgrade ? "populated_upgrade" : "clean_install", version: null, migrations: [], checks: [], failure: null };
let server, db;
try {
  execFileSync(initdb,["-D",data,"-U","postgres","-A","trust","--encoding=UTF8","--locale=C"],{windowsHide:true,stdio:"pipe"});
  const log = await fs.open(path.join(data,"server.log"),"a");
  server = spawn(postgres,["-D",data,"-h","127.0.0.1","-p",String(port),"-F","-c","unix_socket_directories=","-c","wal_level=logical"],{windowsHide:true,stdio:["ignore",log.fd,log.fd]});
  let lastConnectionError; for (let i=0;i<150;i++) { const c=new Client({host:"127.0.0.1",port,user:"postgres",database:"postgres",password:"isolated-local-only",connectionTimeoutMillis:1000}); try {await c.connect();db=c;break;}catch(e){lastConnectionError=e.message;await c.end().catch(()=>{});await delay(200);} }
  assert.ok(db,"isolated PostgreSQL must start: "+lastConnectionError);
  report.version=(await db.query("select version() v")).rows[0].v;
  await db.query(await fs.readFile("e2e/fixtures/supabase-platform.sql","utf8"));
  const files=(await fs.readdir("supabase/migrations")).filter(f=>/^\d+.*\.sql$/.test(f)).sort();
  const applied=productionUpgrade ? new Set(JSON.parse(await fs.readFile('e2e/fixtures/production-migration-ledger.json','utf8'))) : new Set();
  const planned=productionUpgrade ? [...files.filter(f=>applied.has(f.split('_')[0])),...files.filter(f=>!applied.has(f.split('_')[0]))] : files;
  let current;
  let snapshot;
  let legacySnapshot;
  let observedSnapshot;
  const legacyTables=['profiles','providers','provider_applications','reviews','service_requests','payments'];
  const legacyRows=async()=>Object.fromEntries(await Promise.all(legacyTables.map(async table=>[table,(await db.query(`select to_jsonb(t) row from public.${table} t order by id`)).rows.map(r=>r.row)])));
  const preserved=async()=>{
    const tables=['commerce_orders','reviews','payment_transactions','providers','service_categories'];
    const result={};
    for(const table of tables) result[table]=(await db.query(`select to_jsonb(t) row from public.${table} t order by id`)).rows;
    return result;
  };
  for (const file of planned) {
    current=file;
    if (productionUpgrade && !legacySnapshot && !applied.has(file.split('_')[0])) {
      await db.query(await fs.readFile('e2e/fixtures/provider-production-upgrade.sql','utf8'));
      legacySnapshot=await legacyRows();
      if (observedOrders) {
        await db.query(await fs.readFile('e2e/fixtures/legacy-production-overlay.sql','utf8'));
        await db.query(await fs.readFile('e2e/fixtures/legacy-production-indexes.sql','utf8'));
        await db.query(await fs.readFile('e2e/fixtures/legacy-production-data.sql','utf8'));
        observedSnapshot=await snapshotLegacy(db);
        report.checks.push('Observed legacy DDL including all dependent FKs, policies and triggers installed with synthetic data only');
      }
    }
    if (upgrade && file === '20261029000100_backend_reliability.sql') {
      await db.query(await fs.readFile('e2e/fixtures/backend-upgrade.sql','utf8'));
      snapshot=await preserved();
    }
    try { await db.query(await fs.readFile(path.join("supabase/migrations",file),"utf8")); }
    catch (e) { report.failure={ migration:current, code:e.code, message:e.message }; throw e; }
    report.migrations.push(file);
  }
  if(observedSnapshot) await verifyLegacyPreservation(db,observedSnapshot,report.checks);
  const contractGuard=await fs.readFile('supabase/migrations/20261031105613_critical_backend_contract_guard.sql','utf8');
  await db.query(contractGuard); await db.query(contractGuard);
  report.checks.push('Contract guard can be reapplied without rewriting data or migration ledger');
  await db.query('begin');
  await db.query('alter table public.payment_transactions drop constraint payment_transactions_order_id_fkey');
  await assert.rejects(db.query(contractGuard.replace(/^begin;/m,'').replace(/^commit;/m,'')),/commerce_fk_contract_missing/);
  await db.query('rollback');
  assert.equal((await db.query("select count(*)::int n from pg_constraint where conrelid='payment_transactions'::regclass and confrelid='commerce_orders'::regclass")).rows[0].n,1);
  report.checks.push('Incomplete FK contract fails closed and transaction rollback restores the constraint');
  const expected=["service_catalog","service_variants","commerce_orders","payment_transactions","customer_favorite_providers","commerce_settlement_operations"];
  for (const table of expected) assert.equal((await db.query("select relrowsecurity from pg_class where oid=to_regclass($1)",["public."+table])).rows[0]?.relrowsecurity,true,table+" RLS");
  report.checks.push("Complete migration chain and critical relation RLS");
  if (productionUpgrade) {
    const after=await legacyRows();
    for (const [table,rows] of Object.entries(legacySnapshot)) for (const original of rows) {
      const record=after[table].find(r=>r.id===original.id);assert.ok(record,table+' original row exists');
      assert.deepEqual(Object.fromEntries(Object.keys(original).map(key=>[key,record[key]])),original,table+' original columns preserved');
    }
    report.checks.push('Production ledger replay plus synthetic providers/applications/reviews/requests preserves their columns. This does not validate untracked production schema or hosted staging');
  }
  if (upgrade) {
    const upgraded=await preserved();
    for (const [table,rows] of Object.entries(snapshot)) for (const original of rows) {
      const after=upgraded[table].find(r=>r.row.id===original.row.id)?.row;
      assert.ok(after,table+' historical row remains');
      assert.deepEqual(Object.fromEntries(Object.keys(original.row).map(k=>[k,after[k]])),original.row,table+' original columns preserved');
    }
    assert.equal((await db.query("select state from commerce_settlement_operations where order_id='97000000-0000-4000-8000-000000000001'")).rows[0]?.state,'MANUAL_REVIEW');
    assert.equal((await db.query("select commerce_claim_settlement('97000000-0000-4000-8000-000000000001','release') claim")).rows[0].claim.claimed,false);
    report.checks.push("Populated real-schema upgrade preserves commerce_orders/reviews/transactions/providers/categories byte-for-byte and quarantines historical IN_FLIGHT");
  }
  await db.query("set role authenticated");
  await assert.rejects(db.query("select iyzico_checkout_token from payments"),/permission denied/);
  await assert.rejects(db.query("insert into payments(request_id,payment_method,status) values(gen_random_uuid(),'iyzico','escrow_held')"),/server_payment_only|row-level security/);
  await db.query("reset role");
  report.checks.push("Actual legacy schema denies browser token access and fabricated online payments");
  const schema=await db.query("select c.relname,pg_get_constraintdef(k.oid) definition from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' order by c.relname,k.conname");
  await securitySchemaChecks(db, report.checks);
  await prelaunchChecks(db, report.checks);
  await providerControlChecks(db, report.checks);
  await providerControlRace(db, report.checks);
  await trustChecks(db, report.checks);
  await auditAdvisorChecks(db, report.checks);
  await bolaChecks(db, report.checks);
  await directPurchaseChecks(db, report.checks);
  await distanceContractChecks(db, report.checks);
  await locationChecks(db, report.checks);
  await accountClosureChecks(db, report.checks);
  await crewChecks(db, report.checks);
  await aiHealthChecks(db, report.checks);
  await phoneAccountChecks(db, report.checks);
  await compareProviderSchema(db, output);
  writeArtifactFile(path.join(output,"isolated-constraints.json"),JSON.stringify(schema.rows,null,2));
  console.log(`PASS ${files.length} migrations, ${report.scenario}, ${report.checks.length} checks`);
} catch (e) { report.failure ??= { code:e.code??null,message:e.message }; console.error(JSON.stringify(report.failure));console.error(e.stack);process.exitCode=1; }
finally { await db?.end().catch(()=>{});if(server){try{execFileSync(pg_ctl,["-D",data,"-m","fast","-w","stop"],{windowsHide:true,stdio:"pipe"});}catch{server.kill();}}writeArtifactFile(path.join(output,productionUpgrade?"migration-production-upgrade.json":upgrade?"migration-upgrade.json":"migration-chain.json"),JSON.stringify(report,null,2)); }
