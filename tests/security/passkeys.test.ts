import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Usta Face ID (WebAuthn passkey) akışı: gerçek P-256 imzası üreten yazılım doğrulayıcıyla uçtan uca.
// Veritabanı, service_role istemcisinin kullandığı sorgu zincirini taklit eden bellek içi bir sahteyle değiştirilir.
vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: vi.fn() }));
// Hız sınırı ayrı testlerde doğrulanır; burada her senaryo aynı ustayla çok sayıda istek atar.
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: vi.fn().mockResolvedValue(null) }));
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private sort: [string, boolean] | null = null;
  private max = Infinity;
  private patch: Row | null = null;
  private rows: Row[] | null = null;
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private conflict = "id";
  constructor(private table: string) { tables[table] ??= []; }
  select() { return this; }
  insert(row: Row) { this.op = "insert"; this.rows = [{ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }]; return this; }
  upsert(row: Row, options: { onConflict: string }) { this.op = "upsert"; this.rows = [row]; this.conflict = options.onConflict; return this; }
  update(patch: Row) { this.op = "update"; this.patch = patch; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push(r => r[c] === v); return this; }
  is(c: string, v: unknown) { this.filters.push(r => (r[c] ?? null) === v); return this; }
  not(c: string, _o: string, v: unknown) { this.filters.push(r => (r[c] ?? null) !== v); return this; }
  lt(c: string, v: string) { this.filters.push(r => String(r[c]) < v); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.sort = [c, o?.ascending !== false]; return this; }
  limit(n: number) { this.max = n; return this; }
  private run(): Row[] {
    const t = tables[this.table];
    if (this.op === "insert" || this.op === "upsert") {
      for (const row of this.rows!) { const i = t.findIndex(r => r[this.conflict] === row[this.conflict]); if (i >= 0) t[i] = { ...t[i], ...row }; else t.push(row); }
      return this.rows!;
    }
    let hit = t.filter(r => this.filters.every(f => f(r)));
    if (this.op === "delete") { tables[this.table] = t.filter(r => !hit.includes(r)); return hit; }
    if (this.op === "update") { hit.forEach(r => Object.assign(r, this.patch)); return hit; }
    if (this.sort) { const [c, asc] = this.sort; hit = [...hit].sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (asc ? 1 : -1)); }
    return hit.slice(0, this.max);
  }
  maybeSingle() { return Promise.resolve({ data: this.run()[0] ?? null, error: null }); }
  single() { return Promise.resolve({ data: this.run()[0], error: null }); }
  then(ok?: (v: { data: unknown; error: null }) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve({ data: this.run(), error: null as null }).then(ok, bad); }
}
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: () => ({ from: (t: string) => new Query(t) }) }));
import { getServerAuthContext } from "@/services/auth/server";
import { POST as face } from "@/app/api/commerce/orders/[id]/face/route";
import { DELETE as removeDevice, GET as listDevices, POST as addDevice } from "@/app/api/provider/passkeys/route";

const auth = vi.mocked(getServerAuthContext);
const owner = "50000000-0000-4000-8000-000000000001", pid = "50000000-0000-4000-8000-000000000002", oid = "50000000-0000-4000-8000-000000000003";
const b64 = (b: Buffer) => b.toString("base64url");
const call = (body: unknown, origin = "https://fuwu.test") => face(new NextRequest(`https://fuwu.test/api/commerce/orders/${oid}/face`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: oid }) });

// Yazılım doğrulayıcı: P-256 anahtarı, COSE açık anahtarı ve WebAuthn "get" imzası.
const keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = keys.publicKey.export({ format: "jwk" }) as { x: string; y: string };
const cbor = (n: number) => (n >= 0 ? Buffer.from([n]) : Buffer.from([0x20 + (-1 - n)]));
const bytes = (b: Buffer) => Buffer.concat([Buffer.from([0x58, b.length]), b]);
const cose = Buffer.concat([Buffer.from([0xa5]), cbor(1), cbor(2), cbor(3), cbor(-7), cbor(-1), cbor(1), cbor(-2), bytes(Buffer.from(jwk.x, "base64url")), cbor(-3), bytes(Buffer.from(jwk.y, "base64url"))]);
const credentialId = b64(Buffer.from("fuwu-test-credential-0001"));
function assertion(challenge: string, { rpID = "fuwu.test", origin = "https://fuwu.test", flags = 0x05, tamper = false } = {}) {
  const authData = Buffer.concat([createHash("sha256").update(rpID).digest(), Buffer.from([flags]), Buffer.from([0, 0, 0, 0])]);
  const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
  const signature = sign("sha256", Buffer.concat([authData, createHash("sha256").update(clientData).digest()]), keys.privateKey);
  if (tamper) signature[signature.length - 1] ^= 1;
  return { id: credentialId, rawId: credentialId, type: "public-key", clientExtensionResults: {}, response: { authenticatorData: b64(authData), clientDataJSON: b64(clientData), signature: b64(signature) } };
}

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  tables.providers = [{ id: pid, user_id: owner, name: "TEST Usta", created_at: "2026-01-01" }];
  tables.commerce_orders = [{ id: oid, provider_id: pid, customer_id: "50000000-0000-4000-8000-000000000009", status: "PROVIDER_ON_THE_WAY" }];
  tables.provider_passkeys = [{ id: "50000000-0000-4000-8000-000000000004", provider_id: pid, credential_id: credentialId, public_key: b64(cose), counter: 0, transports: ["internal"], label: "Usta A telefonu", created_at: "2026-01-01", last_used_at: null, revoked_at: null, device_type: "multiDevice" }];
  auth.mockResolvedValue({ user: { id: owner }, profile: null, supabase: null, error: null, isConfigured: true } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
});

const options = async () => { const r = await call({ step: "options" }); expect(r.status).toBe(200); return (await r.json()).options as { challenge: string; rpId: string; userVerification: string; allowCredentials: { id: string }[] }; };

describe("provider Face ID before starting a job", () => {
  it("requires a session and a valid step", async () => {
    auth.mockResolvedValueOnce({ user: null, profile: null, supabase: null, error: null, isConfigured: true });
    expect((await call({ step: "options" })).status).toBe(401);
    expect((await call({ step: "hack" })).status).toBe(400);
  });

  it("asks for user verification with the provider's registered devices only", async () => {
    const o = await options();
    expect(o.rpId).toBe("fuwu.test"); expect(o.userVerification).toBe("required");
    expect(o.allowCredentials.map(c => c.id)).toEqual([credentialId]);
  });

  it("records a single approval after a valid signature and refuses replays", async () => {
    const o = await options();
    const signed = assertion(o.challenge);
    const ok = await call({ step: "verify", response: signed });
    expect(ok.status).toBe(200); expect((await ok.json()).device).toBe("Usta A telefonu");
    expect(tables.order_start_verifications).toEqual([expect.objectContaining({ order_id: oid, passkey_id: "50000000-0000-4000-8000-000000000004", consumed_at: null })]);
    expect(tables.audit_logs.at(-1)).toEqual(expect.objectContaining({ action: "trust.face.verified", entity_id: oid }));
    const replay = await call({ step: "verify", response: signed });
    expect(replay.status).toBe(409); expect((await replay.json()).error).toBe("passkey_expired");
  });

  it("rejects a tampered signature, another site, or a check without biometric/PIN verification", async () => {
    for (const bad of [{ tamper: true }, { rpID: "evil.test" }, { origin: "https://evil.test" }, { flags: 0x01 }]) {
      const o = await options();
      const r = await call({ step: "verify", response: assertion(o.challenge, bad) });
      expect(r.status).toBe(400); expect((await r.json()).error).toBe("passkey_failed");
    }
    expect(tables.order_start_verifications ?? []).toEqual([]);
  });

  it("refuses revoked devices, other providers' orders and orders not confirmed or on the way", async () => {
    tables.provider_passkeys[0].revoked_at = "2026-01-02";
    const none = await call({ step: "options" });
    expect(none.status).toBe(409); expect((await none.json()).error).toBe("passkey_missing");
    tables.provider_passkeys[0].revoked_at = null;
    // Onaylı sipariş: yola çıkış onayı istenir (amaç sipariş durumundan çıkar, istemci seçemez).
    tables.commerce_orders[0].status = "CONFIRMED";
    expect((await call({ step: "options" })).status).toBe(200);
    expect(tables.webauthn_challenges.at(-1)).toEqual(expect.objectContaining({ purpose: "depart", order_id: oid }));
    for (const status of ["IN_PROGRESS", "COMPLETED", "PENDING_PAYMENT", "CANCELLED"]) {
      tables.commerce_orders[0].status = status;
      expect((await call({ step: "options" })).status).toBe(403);
    }
    tables.commerce_orders[0].status = "PROVIDER_ON_THE_WAY"; tables.commerce_orders[0].provider_id = "50000000-0000-4000-8000-000000000099";
    expect((await call({ step: "options" })).status).toBe(403);
  });

  it("rejects cross-site requests before any database work", async () => {
    expect((await call({ step: "options" }, "https://evil.test")).status).toBe(403);
    expect(tables.webauthn_challenges ?? []).toEqual([]);
  });
});

describe("provider Face ID devices", () => {
  const req = (method: string, body?: unknown) => new NextRequest("https://fuwu.test/api/provider/passkeys", { method, headers: { origin: "https://fuwu.test", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  it("lists only active devices without keys", async () => {
    const data = await (await listDevices(req("GET"))).json();
    expect(data.devices).toEqual([expect.objectContaining({ label: "Usta A telefonu" })]);
    expect(JSON.stringify(data)).not.toContain("public_key"); expect(JSON.stringify(data)).not.toContain(credentialId);
  });
  it("needs a readable device name and offers a platform authenticator with required verification", async () => {
    expect((await addDevice(req("POST", { step: "options", label: " " }))).status).toBe(400);
    expect((await addDevice(req("POST", { step: "options", label: "<b>" }))).status).toBe(400);
    const r = await addDevice(req("POST", { step: "options", label: "Mehmet - iPhone" }));
    const { options } = await r.json();
    expect(options.rp.id).toBe("fuwu.test");
    expect(options.authenticatorSelection).toEqual(expect.objectContaining({ authenticatorAttachment: "platform", userVerification: "required" }));
    expect(options.excludeCredentials.map((c: { id: string }) => c.id)).toEqual([credentialId]);
    expect(tables.webauthn_challenges).toHaveLength(1);
  });
  it("revokes only the signed-in provider's own devices", async () => {
    expect((await removeDevice(req("DELETE", { id: "50000000-0000-4000-8000-000000000077" }))).status).toBe(400);
    expect((await removeDevice(req("DELETE", { id: "50000000-0000-4000-8000-000000000004" }))).status).toBe(200);
    expect(tables.provider_passkeys[0].revoked_at).toBeTruthy();
    auth.mockResolvedValue({ user: { id: "50000000-0000-4000-8000-000000000055" }, profile: null, supabase: null, error: null, isConfigured: true } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
    expect((await listDevices(req("GET"))).status).toBe(403);
  });
});
