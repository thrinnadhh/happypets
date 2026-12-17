import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog } from "@/contexts/CatalogContext";
import {
  addCartItemInSupabase,
  applyCouponInSupabase,
  fetchCartItemsFromSupabase,
  fetchOrdersFromSupabase,
  placeOrderInSupabase,
  removeCartItemFromSupabase,
  updateCartItemInSupabase,
} from "@/lib/supabase";
import { calculateDiscountedPrice } from "@/lib/commerce";
import { CartItem, CheckoutDetails, CouponResult, OrderRecord } from "@/types";

type CartContextValue = {
  items: CartItem[];
  orders: OrderRecord[];
  loading: boolean;
  ordersLoading: boolean;
  error: string;
  coupon: CouponResult | null;
  subtotal: number;
  total: number;
  discountAmount: number;
  itemCount: number;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<void>;
  removeItem: (cartItemId: string) => Promise<void>;
  toggleSelected: (cartItemId: string) => Promise<void>;
  applyCoupon: (code: string) => Promise<boolean>;
  clearCoupon: () => void;
  placeOrder: (checkout: CheckoutDetails) => Promise<OrderRecord>;
  refreshCart: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  getItemQuantity: (productId: string) => number;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);
const isDevelopment = import.meta.env.DEV;
const GUEST_CART_KEY = "happypets_guest_cart";

type GuestCartEntry = {
  productId: string;
  quantity: number;
  selected: boolean;
};

function readGuestCart(): GuestCartEntry[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestCart(entries: GuestCartEntry[]): void {
  try {
    if (!entries.length) {
      localStorage.removeItem(GUEST_CART_KEY);
    } else {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function CartProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const { user } = useAuth();
  const { products } = useCatalog();
  const [items, setItems] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [error, setError] = useState("");
  const [coupon, setCoupon] = useState<CouponResult | null>(null);

  const hydrateGuestCart = (entries: GuestCartEntry[]): CartItem[] =>
    entries
      .map((entry) => {
        const product = products.find((item) => item.id === entry.productId);
        if (!product) return null;
        return {
          id: `guest_${entry.productId}`,
          productId: entry.productId,
          quantity: Math.max(1, entry.quantity),
          selected: entry.selected,
          product,
        };
      })
      .filter((item): item is CartItem => item !== null);

  const refreshCart = async (): Promise<void> => {
    if (!user) {
      setItems(hydrateGuestCart(readGuestCart()));
      setCoupon(null);
      setLoading(false);
      return;
    }

    try {
      const guestEntries = readGuestCart();
      if (guestEntries.length) {
        for (const entry of guestEntries) {
          await addCartItemInSupabase(entry.productId, entry.quantity);
        }
        writeGuestCart([]);
      }
      setItems(await fetchCartItemsFromSupabase());
      setError("");
    } catch (issue) {
      setItems([]);
      setError(issue instanceof Error ? issue.message : "Unable to load cart.");
    } finally {
      setLoading(false);
    }
  };

  const refreshOrders = async (): Promise<void> => {
    if (!user) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    try {
      setOrders(await fetchOrdersFromSupabase());
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    setOrdersLoading(true);
    void refreshCart();
    void refreshOrders();
  }, [user?.id, products.length]);

  const selectedItems = items.filter((item) => item.selected);
  const subtotal = selectedItems.reduce(
    (sum, item) => sum + calculateDiscountedPrice(item.product.price, item.product.discount) * item.quantity,
    0,
  );
  const discountAmount = coupon?.discountAmount ?? 0;
  const total = Math.max(subtotal - discountAmount, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const addToCart = async (productId: string, quantity: number): Promise<void> => {
    if (!user) {
      const current = readGuestCart();
      const existing = current.find((entry) => entry.productId === productId);
      const next = existing
        ? current.map((entry) =>
            entry.productId === productId ? { ...entry, quantity: entry.quantity + quantity } : entry,
          )
        : [...current, { productId, quantity, selected: true }];
      writeGuestCart(next);
      setItems(hydrateGuestCart(next));
      setError("");
      window.dispatchEvent(new CustomEvent("happypets:cart-add", { detail: { productId, quantity } }));
      return;
    }

    if (isDevelopment) {
      console.log("[cart][frontend] addToCart request", {
        userId: user?.id ?? null,
        productId,
        quantity,
      });
    }

    try {
      const nextItems = await addCartItemInSupabase(productId, quantity);
      if (isDevelopment) {
        console.log("[cart][frontend] addToCart response", {
          userId: user?.id ?? null,
          productId,
          quantity,
          itemCount: nextItems.length,
          items: nextItems.map((item) => ({
            id: item.id,
            productId: item.productId,
            quantity: item.quantity,
          })),
        });
      }
      setItems(nextItems);
      setError("");
      window.dispatchEvent(new CustomEvent("happypets:cart-add", { detail: { productId, quantity } }));
    } catch (issue) {
      if (isDevelopment) {
        console.error("[cart][frontend] addToCart failed", {
          userId: user?.id ?? null,
          productId,
          quantity,
          issue,
        });
      }
      throw issue;
    }
  };

  const updateQuantity = async (cartItemId: string, quantity: number): Promise<void> => {
    if (!user) {
      const productId = cartItemId.replace(/^guest_/, "");
      const next =
        quantity <= 0
          ? readGuestCart().filter((entry) => entry.productId !== productId)
          : readGuestCart().map((entry) =>
              entry.productId === productId ? { ...entry, quantity } : entry,
            );
      writeGuestCart(next);
      setItems(hydrateGuestCart(next));
      return;
    }
    setItems(await updateCartItemInSupabase(cartItemId, { quantity }));
  };

  const removeItem = async (cartItemId: string): Promise<void> => {
    if (!user) {
      const productId = cartItemId.replace(/^guest_/, "");
      const next = readGuestCart().filter((entry) => entry.productId !== productId);
      writeGuestCart(next);
      setItems(hydrateGuestCart(next));
      return;
    }
    setItems(await removeCartItemFromSupabase(cartItemId));
  };

  const toggleSelected = async (cartItemId: string): Promise<void> => {
    if (!user) {
      const productId = cartItemId.replace(/^guest_/, "");
      const next = readGuestCart().map((entry) =>
        entry.productId === productId ? { ...entry, selected: !entry.selected } : entry,
      );
      writeGuestCart(next);
      setItems(hydrateGuestCart(next));
      return;
    }
    const current = items.find((item) => item.id === cartItemId);
    if (!current) return;
    setItems(await updateCartItemInSupabase(cartItemId, { selected: !current.selected }));
  };

  const applyCoupon = async (code: string): Promise<boolean> => {
    const result = await applyCouponInSupabase(code, subtotal);
    setCoupon(result);
    return Boolean(result);
  };

  const clearCoupon = (): void => {
    setCoupon(null);
  };

  const placeOrder = async (checkout: CheckoutDetails): Promise<OrderRecord> => {
    const order = await placeOrderInSupabase(items, checkout, coupon);
    setCoupon(null);
    await refreshCart();
    await refreshOrders();
    return order;
  };

  const getItemQuantity = (productId: string): number =>
    items.find((item) => item.productId === productId)?.quantity ?? 0;

  const value = useMemo(
    () => ({
      items,
      orders,
      loading,
      ordersLoading,
      error,
      coupon,
      subtotal,
      total,
      discountAmount,
      itemCount,
      addToCart,
      updateQuantity,
      removeItem,
      toggleSelected,
      applyCoupon,
      clearCoupon,
      placeOrder,
      refreshCart,
      refreshOrders,
      getItemQuantity,
    }),
    [coupon, discountAmount, error, itemCount, items, loading, orders, ordersLoading, subtotal, total],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }

  return context;
}
