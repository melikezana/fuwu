import { beforeEach, describe, expect, it, vi } from "vitest";

const { payAtDoor, card, direct } = vi.hoisted(() => ({ payAtDoor: vi.fn(), card: vi.fn(), direct: vi.fn() }));
vi.mock("@/services/legal/intermediary", () => ({ getPayAtDoorEnabled: payAtDoor }));
vi.mock("@/lib/prelaunch", () => ({ cardCheckoutEnabled: card, directPurchaseEnabled: direct }));

import { GET } from "@/app/api/commerce/payment-options/route";

beforeEach(() => vi.clearAllMocks());

describe("açık ödeme yöntemleri", () => {
  it("şirket kurulana kadar yalnızca kapıda ödeme", async () => {
    direct.mockReturnValue(true); card.mockReturnValue(false); payAtDoor.mockResolvedValue(true);
    expect(await (await GET()).json()).toEqual({ card: false, payAtDoor: true });
  });

  it("kart açılınca ikisi birden sunulur", async () => {
    direct.mockReturnValue(true); card.mockReturnValue(true); payAtDoor.mockResolvedValue(true);
    expect(await (await GET()).json()).toEqual({ card: true, payAtDoor: true });
  });

  it("satış kapalıysa hiçbiri açık görünmez ve ayar okunmaz", async () => {
    direct.mockReturnValue(false); card.mockReturnValue(true); payAtDoor.mockResolvedValue(true);
    expect(await (await GET()).json()).toEqual({ card: false, payAtDoor: false });
    expect(payAtDoor).not.toHaveBeenCalled();
  });
});
