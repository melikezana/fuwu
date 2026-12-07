// Web uygulamasıyla aynı veri şekilleri (fuwu: src/lib/commerce/types.ts).
export type Category = {
  id: string;
  name: string;
  slug: string;
  is_visible?: boolean | null;
  sort_order?: number | null;
  customer_fee_bps?: number | null;
  description?: string | null;
};

export type Service = {
  id: string;
  category_id: string;
  slug: string;
  name: string;
  description: string;
  scope: string;
  exclusions?: string | null;
  image_url?: string | null;
  pricing_type: "FIXED_PRICE" | "VARIANT_BASED" | "DIAGNOSTIC_SERVICE";
};

export type Variant = { id: string; service_id: string; name: string };

export type Offer = {
  id: string;
  provider_id: string;
  service_id: string;
  variant_id: string | null;
  price_minor: number;
  customer_price_minor: number;
  duration_minutes: number;
  district_ids: string[];
  card_payment?: boolean;
  variant_name: string | null;
  provider_name: string;
  profile_image_url: string | null;
};

export type Addon = {
  id: string;
  service_id: string;
  slug: string;
  name: string;
  description: string;
  price_minor: number;
  max_quantity: number;
  sort_order: number;
};

export type District = { id: string; name: string };
export type Slot = { starts_at: string; ends_at: string };

export type BasketLine = { id: string; name: string; quantity: number; unit_price_minor: number; total_minor: number };
export type Quote = {
  service_price_minor: number;
  customer_fee_minor: number;
  total_minor: number;
  base_price_minor: number;
  addons: BasketLine[];
  addons_minor: number;
  customer_fee_bps: number;
  terms_version: string;
};

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PROVIDER_ON_THE_WAY"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "PAYMENT_FAILED"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "DISPUTED";

export type Order = {
  id: string;
  provider_id: string;
  offering_id: string;
  service_name: string;
  variant_name: string | null;
  provider_name: string;
  district_name: string;
  address: string;
  starts_at: string;
  ends_at: string;
  total_minor: number;
  base_price_minor?: number | null;
  addons?: BasketLine[] | null;
  customer_fee_minor?: number | null;
  payment_method?: "CARD" | "PAY_AT_DOOR" | null;
  payment_status: "UNPAID" | "PAID" | "FAILED" | "REFUND_PENDING" | "REFUNDED";
  status: OrderStatus;
  arrival_verified_at?: string | null;
  service_completed_at?: string | null;
  /** Yalnızca demo modunda: ustanın müşteriye uzaklığı (m). */
  demo_distance_m?: number | null;
  /** Demo: ustanın yola çıktığı an (haritada yaklaşma canlandırması için). */
  demo_on_way_at?: string | null;
  customer_confirmed_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at?: string | null;
};
