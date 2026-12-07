import { describe, expect, it } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";

// Yeni hata kodları ortak API sarmalayıcısından geçerken "service_unavailable"a dönüşmemeli.
const codes: [string, number][] = [
  ["active_orders", 409], ["admin_account", 403], ["confirmation_required", 400], ["account_delete_unavailable", 503],
  ["member_limit", 409], ["invite_invalid", 409], ["invite_expired", 409], ["already_member", 409], ["own_team", 409],
  ["team_member_not_found", 404], ["face_not_registered", 409], ["order_locked", 409], ["ai_unavailable", 503],
];

describe("commerce API error allowlist", () => {
  it.each(codes)("keeps %s with status %i and a Turkish message", async (code, status) => {
    const handler = withCommerceApi(async () => NextResponse.json({ error: code }, { status }));
    const response = await handler(new NextRequest("https://www.fuwu.com.tr/api/test"));
    const body = await response.json();
    expect(response.status).toBe(status);
    expect(body.error).toBe(code);
    expect(body.message).toMatch(/[a-zçğıöşü]/i);
  });
});
