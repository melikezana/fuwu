import { createHash, randomBytes } from "node:crypto";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";

// Usta ekibi (çırak / kalfa): davet, katılma, ayrılma, işe atama.
// Ekip tabloları RLS ile istemciye tamamen kapalıdır; tüm işlemler burada service_role ile, sahiplik kontrolüyle yapılır.

export class TeamError extends Error {
  constructor(public code: "provider_required" | "member_limit" | "invite_invalid" | "invite_expired" | "already_member" | "own_team" | "not_found" | "face_not_registered" | "order_locked" | "invalid_selection" | "service_unavailable" | "adult_required" | "qualification_required" | "customer_only" | "decision_closed") {
    super(code);
  }
}

export type MemberRole = "usta" | "cirak" | "yardimci";
export const MEMBER_ROLES: MemberRole[] = ["usta", "cirak", "yardimci"];
export const roleLabels: Record<MemberRole, string> = { usta: "Usta", cirak: "Çırak", yardimci: "Yardımcı personel" };
/** Tehlikeli işler: rol ne olursa olsun yetkinlik (MYK belgesi) işaretli değilse tek başına gönderilemez (6331 sayılı Kanun; MYK zorunlu meslekler). */
export const HAZARDOUS_CATEGORIES = new Set(["elektrik-hizmeti", "tesisat", "klima-beyaz-esya"]);
export type TeamMember = { id: string; name: string; status: "invited" | "active"; joined_at: string | null; invite_expires_at: string | null; expired: boolean; devices: number; role: MemberRole; adultAttested: boolean; qualifiedCategories: string[] };
export type CrewChoice = { id: string; name: string; faceReady: boolean; role: MemberRole; eligible: boolean; reason: string | null };
export type CustomerDecision = "pending" | "approved" | "rejected";

/**
 * Bu üye bu kategorideki işe TEK BAŞINA gidebilir mi? (atama = ana usta yerine gitmek)
 *  - 18 yaş beyanı yoksa hayır (reşit olmayan bağımsız iş alamaz).
 *  - Çırak / yardımcı yalnızca ana ustanın yetkinlik işaretlediği kategoride.
 *  - Tehlikeli kategori (elektrik, tesisat/gaz, klima-beyaz eşya) her rol için yetkinlik ister.
 * Saf fonksiyon: birim testi tests/unit/crew-eligibility.test.ts.
 */
export function assignmentEligibility(member: { role: MemberRole; adultAttested: boolean; qualifiedCategories: string[]; devices: number }, categorySlug: string | null): { eligible: boolean; code: TeamError["code"] | null; reason: string | null } {
  if (!member.adultAttested) return { eligible: false, code: "adult_required", reason: "18 yaş beyanı yok; tek başına işe gidemez." };
  if (!member.devices) return { eligible: false, code: "face_not_registered", reason: "Face ID cihazı kayıtlı değil." };
  const qualified = Boolean(categorySlug) && member.qualifiedCategories.includes(categorySlug as string);
  if (categorySlug && HAZARDOUS_CATEGORIES.has(categorySlug) && !qualified) return { eligible: false, code: "qualification_required", reason: "Bu iş mesleki yeterlilik ister; Ekip sayfasından yetkinliğini işaretle." };
  if (member.role !== "usta" && !qualified) return { eligible: false, code: "qualification_required", reason: `${roleLabels[member.role]} bu kategoride tek başına gidemez; yetkinliğini işaretle ya da kendin git.` };
  return { eligible: true, code: null, reason: null };
}

const INVITE_TTL_MS = 72 * 60 * 60_000;
const MAX_MEMBERS = 10;
const ASSIGNABLE: ("CONFIRMED" | "PROVIDER_ON_THE_WAY")[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY"];

type MemberRow = { id: string; provider_id: string; user_id: string | null; display_name: string; status: "invited" | "active" | "removed"; joined_at: string | null; invite_expires_at: string | null; role: MemberRole; adult_attested_at: string | null; qualified_categories: string[] | null };
const MEMBER_COLUMNS = "id,provider_id,user_id,display_name,status,joined_at,invite_expires_at,role,adult_attested_at,qualified_categories";

function db() {
  const client = createSupabaseServiceRoleClient();
  if (!client) throw new TeamError("service_unavailable");
  return client;
}
// Ekip tabloları üretilmiş tiplerde yok; sorgular burada tek yerden gevşek tiple yapılır.
const table = (name: "provider_team_members" | "order_crew_assignments" | "provider_passkeys") => db().from(name as never) as unknown as ReturnType<ReturnType<typeof db>["from"]>;

export const inviteHash = (token: string) => createHash("sha256").update(token).digest("hex");

export function cleanName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 60 ? name : null;
}

async function audit(userId: string, entityType: "provider" | "order", entityId: string, action: string, metadata: Record<string, string | null>) {
  await db().from("audit_logs").insert({ actor_user_id: userId, entity_type: entityType, entity_id: entityId, action, metadata });
}

async function ownerProvider(userId: string) {
  const { data, error } = await db().from("providers").select("id,name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!data) throw new TeamError("provider_required");
  return data as { id: string; name: string };
}

async function deviceCounts(memberIds: string[]) {
  if (!memberIds.length) return new Map<string, number>();
  const { data } = await table("provider_passkeys").select("member_id").in("member_id", memberIds).is("revoked_at", null);
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as unknown as { member_id: string }[]) counts.set(row.member_id, (counts.get(row.member_id) ?? 0) + 1);
  return counts;
}

/** Ustanın ekibi: etkin üyeler ve bekleyen davetler. */
export async function listTeam(userId: string) {
  const provider = await ownerProvider(userId);
  const { data, error } = await table("provider_team_members").select(MEMBER_COLUMNS).eq("provider_id", provider.id).in("status", ["invited", "active"]).order("created_at");
  if (error) throw new TeamError("service_unavailable");
  const rows = (data ?? []) as unknown as MemberRow[];
  const counts = await deviceCounts(rows.map(r => r.id));
  const now = Date.now();
  const members: TeamMember[] = rows.map(r => ({
    id: r.id, name: r.display_name, status: r.status as "invited" | "active", joined_at: r.joined_at, invite_expires_at: r.invite_expires_at,
    expired: r.status === "invited" && (!r.invite_expires_at || Date.parse(r.invite_expires_at) <= now), devices: counts.get(r.id) ?? 0,
    role: r.role ?? "usta", adultAttested: Boolean(r.adult_attested_at), qualifiedCategories: r.qualified_categories ?? [],
  }));
  return { provider, members };
}

/** Davet bağlantısı üretir. Bağlantı yalnızca bir kez gösterilir; veritabanında yalnızca özeti (SHA-256) tutulur. */
export async function inviteMember(userId: string, name: string, origin: string) {
  const { provider, members } = await listTeam(userId);
  if (members.filter(m => !m.expired).length >= MAX_MEMBERS) throw new TeamError("member_limit");
  const token = randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + INVITE_TTL_MS).toISOString();
  const { data, error } = await table("provider_team_members").insert({ provider_id: provider.id, display_name: name, status: "invited", invite_hash: inviteHash(token), invite_expires_at: expires, created_by: userId } as never).select("id").single();
  if (error || !data) throw new TeamError("service_unavailable");
  await audit(userId, "provider", provider.id, "team.member.invited", { name });
  return { id: (data as unknown as { id: string }).id, link: `${origin}/ekip?davet=${encodeURIComponent(token)}`, expires_at: expires, provider: provider.name };
}

async function closeMembership(memberId: string) {
  const client = db();
  // Cihazları kapanır; başlamamış işlerdeki ataması kalkar (iş yeniden ustaya döner).
  await client.from("provider_passkeys").update({ revoked_at: new Date().toISOString() }).eq("member_id" as never, memberId as never).is("revoked_at", null);
  const { data: assigned } = await table("order_crew_assignments").select("order_id").eq("member_id", memberId);
  const orderIds = ((assigned ?? []) as unknown as { order_id: string }[]).map(a => a.order_id);
  if (orderIds.length) {
    const { data: open } = await client.from("commerce_orders").select("id").in("id", orderIds).in("status", ASSIGNABLE).is("arrival_verified_at", null);
    const ids = (open ?? []).map(o => o.id);
    if (ids.length) await table("order_crew_assignments").delete().in("order_id", ids).eq("member_id", memberId);
  }
}

/** Usta bir üyeyi ya da bekleyen daveti kaldırır. */
export async function removeMember(userId: string, memberId: string) {
  const provider = await ownerProvider(userId);
  const { data, error } = await table("provider_team_members").update({ status: "removed", removed_at: new Date().toISOString(), invite_hash: null } as never).eq("id", memberId).eq("provider_id", provider.id).in("status", ["invited", "active"]).select("display_name").maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!data) throw new TeamError("not_found");
  await closeMembership(memberId);
  await audit(userId, "provider", provider.id, "team.member.removed", { name: (data as unknown as { display_name: string }).display_name });
}

async function inviteRow(token: string) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new TeamError("invite_invalid");
  const { data, error } = await table("provider_team_members").select(MEMBER_COLUMNS).eq("invite_hash", inviteHash(token)).maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  const row = data as unknown as MemberRow | null;
  if (!row || row.status !== "invited") throw new TeamError("invite_invalid");
  if (!row.invite_expires_at || Date.parse(row.invite_expires_at) <= Date.now()) throw new TeamError("invite_expired");
  return row;
}

/** Davet sayfası için: hangi usta, hangi ad için davet etmiş? */
export async function invitePreview(token: string) {
  const row = await inviteRow(token);
  const { data: provider } = await db().from("providers").select("name").eq("id", row.provider_id).maybeSingle();
  return { name: row.display_name, provider: provider?.name ?? "FUWU ustası" };
}

/** Davetli kişi kendi hesabıyla ekibe katılır. */
export async function joinTeam(userId: string, token: string, adultAttested = false) {
  if (!adultAttested) throw new TeamError("adult_required");
  const row = await inviteRow(token);
  const { data: own } = await db().from("providers").select("id").eq("user_id", userId).limit(1).maybeSingle();
  if (own) throw new TeamError(own.id === row.provider_id ? "own_team" : "already_member");
  const { data, error } = await table("provider_team_members").update({ user_id: userId, status: "active", joined_at: new Date().toISOString(), adult_attested_at: new Date().toISOString(), invite_hash: null, invite_expires_at: null } as never).eq("id", row.id).eq("status", "invited").eq("invite_hash", inviteHash(token)).select("id").maybeSingle();
  if (error) throw new TeamError(error.code === "23505" ? "already_member" : "service_unavailable");
  if (!data) throw new TeamError("invite_invalid");
  await audit(userId, "provider", row.provider_id, "team.member.joined", { name: row.display_name });
  return membership(userId);
}

/** Ana usta üyenin rolünü ve yetkinlik kategorilerini işaretler (MYK belgesi vb. kendi sorumluluğunda; denetim kaydı tutulur). */
export async function setMemberRole(userId: string, memberId: string, role: MemberRole, qualifiedCategories: string[]) {
  const provider = await ownerProvider(userId);
  if (!MEMBER_ROLES.includes(role)) throw new TeamError("invalid_selection");
  const slugs = [...new Set(qualifiedCategories.filter(v => typeof v === "string" && /^[a-z0-9-]{2,40}$/.test(v)))].slice(0, 20);
  const { data, error } = await table("provider_team_members").update({ role, qualified_categories: slugs } as never).eq("id", memberId).eq("provider_id", provider.id).in("status", ["invited", "active"]).select("id,display_name").maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!data) throw new TeamError("not_found");
  await audit(userId, "provider", provider.id, "team.member.role", { member: (data as unknown as { display_name: string }).display_name, role, qualified: slugs.join(",") });
  return listTeam(userId);
}

/** Çağıranın etkin ekip üyeliği (yoksa null). */
export async function membership(userId: string) {
  const { data, error } = await table("provider_team_members").select(MEMBER_COLUMNS).eq("user_id", userId).eq("status", "active").maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  const row = data as unknown as MemberRow | null;
  if (!row) return null;
  const { data: provider } = await db().from("providers").select("id,name").eq("id", row.provider_id).maybeSingle();
  return { id: row.id, name: row.display_name, joined_at: row.joined_at, provider: { id: row.provider_id, name: provider?.name ?? "FUWU ustası" } };
}

/** Üye ekipten kendisi ayrılır. */
export async function leaveTeam(userId: string) {
  const member = await membership(userId);
  if (!member) throw new TeamError("not_found");
  await table("provider_team_members").update({ status: "removed", removed_at: new Date().toISOString() } as never).eq("id", member.id).eq("status", "active");
  await closeMembership(member.id);
  await audit(userId, "provider", member.provider.id, "team.member.left", { name: member.name });
}

async function ownedOrder(userId: string, orderId: string) {
  const provider = await ownerProvider(userId);
  const { data: order, error } = await db().from("commerce_orders").select("id,provider_id,customer_id,status,arrival_verified_at,offering_id").eq("id", orderId).maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!order || order.provider_id !== provider.id || order.customer_id === userId) throw new TeamError("not_found");
  return { provider, order };
}

/** Siparişin hizmet kategorisi (slug) — yetkinlik kuralı için. */
async function orderCategorySlug(offeringId: string): Promise<string | null> {
  const { data } = await db().from("provider_service_offerings").select("service_catalog(service_categories(slug))").eq("id", offeringId).maybeSingle();
  const slug = (data as unknown as { service_catalog?: { service_categories?: { slug?: string } | null } | null } | null)?.service_catalog?.service_categories?.slug;
  return typeof slug === "string" ? slug : null;
}

/** Sipariş ekranındaki "Bu işe kim gidecek?" seçenekleri. */
export async function crewChoices(userId: string, orderId: string) {
  const { provider, order } = await ownedOrder(userId, orderId);
  const { members } = await listTeam(userId);
  const { data: assigned } = await table("order_crew_assignments").select("member_id,customer_decision").eq("order_id", orderId).maybeSingle();
  const slug = await orderCategorySlug(order.offering_id);
  const active = members.filter(m => m.status === "active");
  const row = assigned as unknown as { member_id: string; customer_decision: CustomerDecision } | null;
  const current = row?.member_id ?? null;
  return {
    provider: provider.name,
    editable: (ASSIGNABLE as string[]).includes(order.status) && !order.arrival_verified_at,
    assigned: current ? active.find(m => m.id === current)?.id ?? null : null,
    decision: current ? row?.customer_decision ?? null : null,
    category: slug,
    members: active.map<CrewChoice>(m => {
      const check = assignmentEligibility(m, slug);
      return { id: m.id, name: m.name, faceReady: m.devices > 0, role: m.role, eligible: check.eligible, reason: check.reason };
    }),
  };
}

/**
 * Usta işi bir ekip üyesine atar (ya da memberId=null ile kendine geri alır).
 * Kurallar: üye uygun olmalı (assignmentEligibility); atama "pending" doğar, müşteri onaylayınca üye işi görür ve gidebilir.
 * Değişiklik = yeni atama → yeni onay. Habersiz kişi değişimi yoktur.
 */
export async function assignCrew(userId: string, orderId: string, memberId: string | null) {
  const { provider, order } = await ownedOrder(userId, orderId);
  if (!(ASSIGNABLE as string[]).includes(order.status) || order.arrival_verified_at) throw new TeamError("order_locked");
  const { data: previousRow } = await table("order_crew_assignments").select("member_id").eq("order_id", orderId).maybeSingle();
  const previous = (previousRow as unknown as { member_id: string } | null)?.member_id ?? null;
  if (memberId === null) {
    await table("order_crew_assignments").delete().eq("order_id", orderId);
    await audit(userId, "order", orderId, "order.crew.unassigned", {});
    return { assigned: null, changed: Boolean(previous), member: null, decision: null as CustomerDecision | null };
  }
  const { data: member } = await table("provider_team_members").select(MEMBER_COLUMNS).eq("id", memberId).eq("provider_id", provider.id).eq("status", "active").maybeSingle();
  const row = member as unknown as MemberRow | null;
  if (!row) throw new TeamError("not_found");
  const counts = await deviceCounts([row.id]);
  const check = assignmentEligibility({ role: row.role ?? "usta", adultAttested: Boolean(row.adult_attested_at), qualifiedCategories: row.qualified_categories ?? [], devices: counts.get(row.id) ?? 0 }, await orderCategorySlug(order.offering_id));
  if (!check.eligible) throw new TeamError(check.code ?? "invalid_selection");
  if (previous === row.id) {
    const { data: same } = await table("order_crew_assignments").select("customer_decision").eq("order_id", orderId).maybeSingle();
    return { assigned: row.id, changed: false, member: { name: row.display_name, userId: row.user_id }, decision: ((same as unknown as { customer_decision: CustomerDecision } | null)?.customer_decision ?? "pending") as CustomerDecision | null };
  }
  const { error } = await table("order_crew_assignments").upsert({ order_id: orderId, member_id: row.id, assigned_by: userId, assigned_at: new Date().toISOString(), customer_decision: "pending", customer_decided_at: null } as never, { onConflict: "order_id" });
  if (error) throw new TeamError("service_unavailable");
  await audit(userId, "order", orderId, previous ? "order.crew.changed" : "order.crew.assigned", { member: row.display_name, role: row.role ?? "usta" });
  return { assigned: row.id, changed: true, member: { name: row.display_name, userId: row.user_id }, decision: "pending" as CustomerDecision | null };
}

/** Müşteri gelecek kişiyi onaylar ya da reddeder. Red: atama silinir, ana usta kendisi gider (ya da başka üye atar → yeni onay). */
export async function decideCrew(customerId: string, orderId: string, decision: "approved" | "rejected") {
  const { data: order, error } = await db().from("commerce_orders").select("id,customer_id,status,arrival_verified_at").eq("id", orderId).maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!order || order.customer_id !== customerId) throw new TeamError("not_found");
  if (!(ASSIGNABLE as string[]).includes(order.status) || order.arrival_verified_at) throw new TeamError("decision_closed");
  const { data: assigned } = await table("order_crew_assignments").select("member_id,customer_decision").eq("order_id", orderId).maybeSingle();
  const row = assigned as unknown as { member_id: string; customer_decision: CustomerDecision } | null;
  if (!row) throw new TeamError("not_found");
  if (row.customer_decision !== "pending") throw new TeamError("decision_closed");
  const { data: member } = await table("provider_team_members").select("display_name,user_id").eq("id", row.member_id).maybeSingle();
  const person = member as unknown as { display_name: string; user_id: string | null } | null;
  if (decision === "rejected") {
    await table("order_crew_assignments").delete().eq("order_id", orderId);
  } else {
    const { error: updateError } = await table("order_crew_assignments").update({ customer_decision: "approved", customer_decided_at: new Date().toISOString() } as never).eq("order_id", orderId).eq("customer_decision", "pending");
    if (updateError) throw new TeamError("service_unavailable");
  }
  await audit(customerId, "order", orderId, decision === "approved" ? "order.crew.customer_approved" : "order.crew.customer_rejected", { member: person?.display_name ?? "" });
  return { decision, member: person ? { name: person.display_name, userId: person.user_id } : null };
}

export const teamMessages: Record<TeamError["code"], string> = {
  provider_required: "Bu işlem için usta profili gerekiyor.",
  member_limit: "Ekibine en fazla 10 kişi ekleyebilirsin.",
  invite_invalid: "Davet bağlantısı geçersiz ya da kullanılmış. Ustandan yeni bağlantı iste.",
  invite_expired: "Davet bağlantısının süresi dolmuş. Ustandan yeni bağlantı iste.",
  already_member: "Bu hesap zaten bir usta profiline ya da başka bir ekibe bağlı.",
  own_team: "Kendi ekibine üye olarak katılamazsın.",
  not_found: "Kayıt bulunamadı.",
  face_not_registered: "Bu kişi henüz kendi telefonunda Face ID kaydetmedi. Önce Ekip sayfasından cihazını eklemesi gerekiyor.",
  order_locked: "Usta yola çıkıp işe başladıktan sonra atama değiştirilemez.",
  invalid_selection: "Geçersiz seçim.",
  service_unavailable: "Şu anda işlem yapılamıyor. Biraz sonra tekrar dene.",
  adult_required: "Ekibe katılmak için 18 yaşından büyük olduğunu beyan etmen gerekiyor; reşit olmayanlar tek başına iş alamaz.",
  qualification_required: "Bu iş mesleki yeterlilik ister. Ekip sayfasından bu kişinin yetkinliğini işaretle ya da kendin git.",
  customer_only: "Bu kararı yalnızca müşteri verebilir.",
  decision_closed: "Bu karar artık verilemez (atama değişti ya da iş başladı).",
};

/** Sipariş listesi için: sipariş → atanmış ekip üyesinin adı (yalnızca etkin üyeler). Sunucu tarafında, listeyi sahibi ya da müşterisi çağırır. */
export async function crewNamesForOrders(orderIds: string[]): Promise<Record<string, string>> {
  if (!orderIds.length) return {};
  const client = createSupabaseServiceRoleClient();
  if (!client) return {};
  const { data } = await (client.from("order_crew_assignments" as never) as unknown as ReturnType<typeof client.from>).select("order_id,customer_decision,provider_team_members!inner(display_name,status)").in("order_id", orderIds.slice(0, 200));
  const out: Record<string, string> = {};
  for (const row of (data ?? []) as unknown as { order_id: string; customer_decision?: string; provider_team_members: { display_name: string; status: string } | { display_name: string; status: string }[] }[]) {
    const member = Array.isArray(row.provider_team_members) ? row.provider_team_members[0] : row.provider_team_members;
    if (member?.status === "active") out[row.order_id] = row.customer_decision === "pending" ? `${member.display_name} (müşteri onayı bekliyor)` : member.display_name;
  }
  return out;
}
