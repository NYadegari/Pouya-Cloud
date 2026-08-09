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
    const idx = items.findIndex((i) => i.productId === item.productId);
    if (idx >= 0) {
      items[idx].quantity = Math.min(99, items[idx].quantity + qty);
    } else {
      items.push({ ...item, quantity: Math.min(99, qty) });
    }
    write(items);
    return items;
  },
  setQty(productId: string, quantity: number) {
    let items = read();
    if (quantity <= 0) {
      items = items.filter((i) => i.productId !== productId);
    } else {
      items = items.map((i) =>
        i.productId === productId
          ? { ...i, quantity: Math.min(99, quantity) }
          : i
      );
    }
    write(items);
    return items;
  },
  remove(productId: string) {
    write(read().filter((i) => i.productId !== productId));
  },
  clear() {
    write([]);
  },
};
