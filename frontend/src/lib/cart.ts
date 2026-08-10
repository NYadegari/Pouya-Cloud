export type CartItem = {
  productId: string;
  slug: string;
  title: string;
  price: number;
  currency: string;
  quantity: number;
  source: string;
  inStock: boolean;
  category?: string | null;
  brand?: string | null;
  /** Selected color variant (optional) */
  variantId?: string | null;
  colorName?: string | null;
  colorHex?: string | null;
};

const KEY = "pc_cart";

function read(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("pc-cart-changed"));
}

function lineKey(item: Pick<CartItem, "productId" | "variantId">) {
  return `${item.productId}::${item.variantId || ""}`;
}

export const cart = {
  getAll: read,
  count(): number {
    return read().reduce((n, i) => n + i.quantity, 0);
  },
  total(): number {
    return read().reduce((n, i) => n + i.price * i.quantity, 0);
  },
  add(item: Omit<CartItem, "quantity">, qty = 1) {
    const items = read();
    const key = lineKey(item);
    const idx = items.findIndex((i) => lineKey(i) === key);
    if (idx >= 0) {
      items[idx].quantity = Math.min(99, items[idx].quantity + qty);
      items[idx].price = item.price;
      items[idx].inStock = item.inStock;
    } else {
      items.push({ ...item, quantity: Math.min(99, qty) });
    }
    write(items);
    return items;
  },
  setQty(
    productId: string,
    quantity: number,
    variantId?: string | null
  ) {
    let items = read();
    const key = `${productId}::${variantId || ""}`;
    if (quantity <= 0) {
      items = items.filter((i) => lineKey(i) !== key);
    } else {
      items = items.map((i) =>
        lineKey(i) === key
          ? { ...i, quantity: Math.min(99, quantity) }
          : i
      );
    }
    write(items);
    return items;
  },
  remove(productId: string, variantId?: string | null) {
    const key = `${productId}::${variantId || ""}`;
    write(read().filter((i) => lineKey(i) !== key));
  },
  clear() {
    write([]);
  },
};
