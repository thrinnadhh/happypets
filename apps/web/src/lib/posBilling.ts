import { invalidateCatalogCacheApi } from "./mediaApi";
import { supabase } from "./supabase";

export type PosPaymentMethod = "cash" | "upi" | "card";

export interface PosBillItemRecord {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceInr: number;
  totalInr: number;
}

export interface PosBillRecord {
  id: string;
  billNumber: string;
  customerName: string;
  customerPhone: string | null;
  paymentMethod: PosPaymentMethod;
  subtotalInr: number;
  discountInr: number;
  totalInr: number;
  notes: string | null;
  createdAt: string;
  items: PosBillItemRecord[];
}

export async function createPosBillInSupabase(payload: {
  customerName: string;
  customerPhone?: string;
  paymentMethod: PosPaymentMethod;
  discountInr: number;
  notes?: string;
  items: Array<{ productId: string; quantity: number }>;
}): Promise<{
  id: string;
  billNumber: string;
  subtotalInr: number;
  discountInr: number;
  totalInr: number;
  createdAt: string;
}> {
  const { data, error } = await supabase.rpc("create_pos_bill", {
    p_customer_name: payload.customerName,
    p_customer_phone: payload.customerPhone ?? null,
    p_payment_method: payload.paymentMethod,
    p_discount_inr: payload.discountInr,
    p_notes: payload.notes ?? null,
    p_items: payload.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),
  });

  if (error) {
    throw new Error(error.message);
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (token) {
    await invalidateCatalogCacheApi(token, { includeProducts: true });
  }

  const row = data as Record<string, unknown>;
  return {
    id: String(row.id ?? ""),
    billNumber: String(row.bill_number ?? ""),
    subtotalInr: Number(row.subtotal_inr ?? 0),
    discountInr: Number(row.discount_inr ?? 0),
    totalInr: Number(row.total_inr ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function syncProductStockInSupabase(
  productId: string,
  newQuantity: number,
): Promise<number> {
  const safeQty = Math.max(0, Math.floor(newQuantity));
  const { data, error } = await supabase.rpc("set_product_online_stock", {
    p_product_id: productId,
    p_new_quantity: safeQty,
  });

  if (error) {
    throw new Error(error.message);
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (token) {
    await invalidateCatalogCacheApi(token, { includeProducts: true, productId });
  }

  return Number(data ?? safeQty);
}

export async function fetchRecentPosBills(limit = 30): Promise<PosBillRecord[]> {
  const { data, error } = await supabase
    .from("pos_bills")
    .select(
      "id, bill_number, customer_name, customer_phone, payment_method, subtotal_inr, discount_inr, total_inr, notes, created_at, items:pos_bill_items(id, product_id, product_name, quantity, unit_price_inr, total_inr)",
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ""),
    billNumber: String(row.bill_number ?? ""),
    customerName: String(row.customer_name ?? "Walk-in Customer"),
    customerPhone: typeof row.customer_phone === "string" ? row.customer_phone : null,
    paymentMethod: (row.payment_method as PosPaymentMethod) ?? "cash",
    subtotalInr: Number(row.subtotal_inr ?? 0),
    discountInr: Number(row.discount_inr ?? 0),
    totalInr: Number(row.total_inr ?? 0),
    notes: typeof row.notes === "string" ? row.notes : null,
    createdAt: String(row.created_at ?? ""),
    items: Array.isArray(row.items)
      ? (row.items as Array<Record<string, unknown>>).map((it) => ({
          id: String(it.id ?? ""),
          productId: String(it.product_id ?? ""),
          productName: String(it.product_name ?? ""),
          quantity: Number(it.quantity ?? 1),
          unitPriceInr: Number(it.unit_price_inr ?? 0),
          totalInr: Number(it.total_inr ?? 0),
        }))
      : [],
  }));
}
