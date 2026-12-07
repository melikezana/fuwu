import { supabase } from "./supabase";

// Kayıtlı adresler web hesabıyla ortaktır (customer_addresses, satır güvenliği: yalnızca kendi adreslerin).
export type SavedAddress = { id: string; label: string; district_id: string; address: string };

export async function listAddresses(): Promise<SavedAddress[]> {
  if (!supabase) return [];
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data, error } = await supabase
    .from("customer_addresses")
    .select("id,label,district_id,address")
    .eq("customer_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("addresses_unavailable");
  return (data ?? []) as SavedAddress[];
}

export async function addAddress(input: { label: string; districtId: string; address: string }) {
  if (!supabase) throw new Error("unauthorized");
  const label = input.label.trim().slice(0, 60);
  const address = input.address.trim().slice(0, 1000);
  if (!label || address.length < 10) throw new Error("invalid_address");
  const { error } = await supabase.from("customer_addresses").insert({ label, district_id: input.districtId, address });
  if (error) throw new Error("invalid_address");
}

export async function deleteAddress(id: string) {
  if (!supabase) return;
  const { error } = await supabase.from("customer_addresses").delete().eq("id", id);
  if (error) throw new Error("addresses_unavailable");
}
