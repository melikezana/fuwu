import { createHash, randomBytes } from "node:crypto";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";

// Usta ekibi (çırak / kalfa): davet, katılma, ayrılma, işe atama.
// Ekip tabloları RLS ile istemciye tamamen kapalıdır; tüm işlemler burada service_role ile, sahiplik kontrolüyle yapılır.

export class TeamError extends Error {
  constructor(public code: "provider_required" | "member_limit" | "invite_invalid" | "invite_expired" | "already_member" | "own_team" | "not_found" | "face_not_registered" | "order_locked" | "invalid_selection" | "service_unavailable") {
    super(code);
  }
}

export type TeamMember = { id: string; name: string; status: "invited" | "active"; joined_at: string | null; invite_expires_at: string | null; expired: boolean; devices: number };
export type CrewChoice = { id: string; name: string; faceReady: boolean };

const INVITE_TTL_MS = 72 * 60 * 60_000;
const MAX_MEMBERS = 10;
const ASSIGNABLE: ("CONFIRMED" | "PROVIDER_ON_THE_WAY")[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY"];

type MemberRow = { id: string; provider_id: string; user_id: string | null; display_name: string; status: "invited" | "active" | "removed"; joined_at: string | null; invite_expires_at: string | null };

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
  const { data, error } = await table("provider_team_members").select("id,provider_id,user_id,display_name,status,joined_at,invite_expires_at").eq("provider_id", provider.id).in("status", ["invited", "active"]).order("created_at");
  if (error) throw new TeamError("service_unavailable");
  const rows = (data ?? []) as unknown as MemberRow[];
  const counts = await deviceCounts(rows.map(r => r.id));
  const now = Date.now();
  const members: TeamMember[] = rows.map(r => ({
    id: r.id, name: r.display_name, status: r.status as "invited" | "active", joined_at: r.joined_at, invite_expires_at: r.invite_expires_at,
    expired: r.status === "invited" && (!r.invite_expires_at || Date.parse(r.invite_expires_at) <= now), devices: counts.get(r.id) ?? 0,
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
  const { data, error } = await table("provider_team_members").select("id,provider_id,user_id,display_name,status,joined_at,invite_expires_at").eq("invite_hash", inviteHash(token)).maybeSingle();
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
export async function joinTeam(userId: string, token: string) {
  const row = await inviteRow(token);
  const { data: own } = await db().from("providers").select("id").eq("user_id", userId).limit(1).maybeSingle();
  if (own) throw new TeamError(own.id === row.provider_id ? "own_team" : "already_member");
  const { data, error } = await table("provider_team_members").update({ user_id: userId, status: "active", joined_at: new Date().toISOString(), invite_hash: null, invite_expires_at: null } as never).eq("id", row.id).eq("status", "invited").eq("invite_hash", inviteHash(token)).select("id").maybeSingle();
  if (error) throw new TeamError(error.code === "23505" ? "already_member" : "service_unavailable");
  if (!data) throw new TeamError("invite_invalid");
  await audit(userId, "provider", row.provider_id, "team.member.joined", { name: row.display_name });
  return membership(userId);
}

/** Çağıranın etkin ekip üyeliği (yoksa null). */
export async function membership(userId: string) {
  const { data, error } = await table("provider_team_members").select("id,provider_id,user_id,display_name,status,joined_at,invite_expires_at").eq("user_id", userId).eq("status", "active").maybeSingle();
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
  const { data: order, error } = await db().from("commerce_orders").select("id,provider_id,customer_id,status,arrival_verified_at").eq("id", orderId).maybeSingle();
  if (error) throw new TeamError("service_unavailable");
  if (!order || order.provider_id !== provider.id || order.customer_id === userId) throw new TeamError("not_found");
  return { provider, order };
}

/** Sipariş ekranındaki "Bu işe kim gidecek?" seçenekleri. */
export async function crewChoices(userId: string, orderId: string) {
  const { provider, order } = await ownedOrder(userId, orderId);
  const { members } = await listTeam(userId);
  const { data: assigned } = await table("order_crew_assignments").select("member_id").eq("order_id", orderId).maybeSingle();
  const active = members.filter(m => m.status === "active");
  const current = (assigned as unknown as { member_id: string } | null)?.member_id ?? null;
  return {
    provider: provider.name,
    editable: (ASSIGNABLE as string[]).includes(order.status) && !order.arrival_verified_at,
    assigned: current ? active.find(m => m.id === current)?.id ?? null : null,
    members: active.map<CrewChoice>(m => ({ id: m.id, name: m.name, faceReady: m.devices > 0 })),
  };
}

/** Usta işi bir ekip üyesine atar (ya da memberId=null ile kendine geri alır). Atanan üyenin kayıtlı Face ID cihazı olmalı. */
export async function assignCrew(userId: string, orderId: string, memberId: string | null) {
  const { provider, order } = await ownedOrder(userId, orderId);
  if (!(ASSIGNABLE as string[]).includes(order.status) || order.arrival_verified_at) throw new TeamError("order_locked");
  if (memberId === null) {
    const { data: previous } = await table("order_crew_assignments").select("member_id").eq("order_id", orderId).maybeSingle();
    await table("order_crew_assignments").delete().eq("order_id", orderId);
    await audit(userId, "order", orderId, "order.crew.unassigned", {});
    return { assigned: null, changed: Boolean(previous), member: null };
  }
  const { data: member } = await table("provider_team_members").select("id,display_name,user_id").eq("id", memberId).eq("provider_id", provider.id).eq("status", "active").maybeSingle();
  const row = member as unknown as { id: string; display_name: string; user_id: string | null } | null;
  if (!row) throw new TeamError("not_found");
  const counts = await deviceCounts([row.id]);
  if (!counts.get(row.id)) throw new TeamError("face_not_registered");
  const { data: previous } = await table("order_crew_assignments").select("member_id").eq("order_id", orderId).maybeSingle();
  const { error } = await table("order_crew_assignments").upsert({ order_id: orderId, member_id: row.id, assigned_by: userId, assigned_at: new Date().toISOString() } as never, { onConflict: "order_id" });
  if (error) throw new TeamError("service_unavailable");
  await audit(userId, "order", orderId, "order.crew.assigned", { member: row.display_name });
  return { assigned: row.id, changed: (previous as unknown as { member_id: string } | null)?.member_id !== row.id, member: { name: row.display_name, userId: row.user_id } };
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
};

/** Sipariş listesi için: sipariş → atanmış ekip üyesinin adı (yalnızca etkin üyeler). Sunucu tarafında, listeyi sahibi ya da müşterisi çağırır. */
export async function crewNamesForOrders(orderIds: string[]): Promise<Record<string, string>> {
  if (!orderIds.length) return {};
  const client = createSupabaseServiceRoleClient();
  if (!client) return {};
  const { data } = await (client.from("order_crew_assignments" as never) as unknown as ReturnType<typeof client.from>).select("order_id,provider_team_members!inner(display_name,status)").in("order_id", orderIds.slice(0, 200));
  const out: Record<string, string> = {};
  for (const row of (data ?? []) as unknown as { order_id: string; provider_team_members: { display_name: string; status: string } | { display_name: string; status: string }[] }[]) {
    const member = Array.isArray(row.provider_team_members) ? row.provider_team_members[0] : row.provider_team_members;
    if (member?.status === "active") out[row.order_id] = member.display_name;
  }
  return out;
}
