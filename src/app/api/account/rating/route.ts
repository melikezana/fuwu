import { NextResponse } from "next/server";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { getServerAuthContext } from "@/services/auth/server";

// Müşterinin kendi puanı (ustaların verdiği puanların ortalaması); henüz puan yoksa null.
async function handleGET() {
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await db.rpc("trust_my_customer_rating");
  return NextResponse.json(error ? { error: commerceDatabaseError(error) } : { rating: data ?? null }, { status: error ? 503 : 200 });
}

export const GET = withCommerceApi(handleGET);
