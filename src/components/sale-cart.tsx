'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import type { Product, Variant } from '@/lib/apiClient';

export type SaleType = 'UNIT' | 'WHOLESALE';

export type CartLine = {
  variantId: string;
  variantLabel: string;
  productId: string;
  productName: string;
  /** Display only. The server prices the sale from variant ids and quantities. */
  unitPrice: string;
  quantity: number;
  availableStock: number;
};

type CartState = { saleType: SaleType | null; lines: CartLine[] };

type SaleCart = CartState & {
  total: string;
  unitCount: number;
  inCartQty: (variantId: string) => number;
  setSaleType: (saleType: SaleType | null) => void;
  /** Adds to an existing line for the variant, capped at its stock. */
  add: (product: Product, variant: Variant, quantity: number, saleType: SaleType) => void;
  setLines: React.Dispatch<React.SetStateAction<CartLine[]>>;
  clear: () => void;
};

const EMPTY: CartState = { saleType: null, lines: [] };
const STORAGE_KEY = 'sale-cart:v1';

/** The price the server will apply, mirrored so the seller sees the real figure. */
export function priceFor(product: Pick<Product, 'unitPrice' | 'wholesalePrice'>, saleType: SaleType) {
  return saleType === 'WHOLESALE' ? product.wholesalePrice : product.unitPrice;
}

const SaleCartContext = createContext<SaleCart | null>(null);

/**
 * One cart shared by the product showcase and the New Sale flow. It lives
 * above every page, so client navigation keeps it, and is mirrored to
 * sessionStorage so a reload in the same tab does too. It is tagged with the
 * signed-in user's id and dropped if someone else signs in on this tab.
 */
export function SaleCartProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ?? null;
  const [state, setState] = useState<CartState>(EMPTY);
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);

  // Restore once the user is known; never render storage contents on the server.
  useEffect(() => {
    if (status === 'loading') return;
    if (!userId) {
      setState(EMPTY);
      setHydratedFor(null);
      return;
    }
    if (hydratedFor === userId) return;
    let restored = EMPTY;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
      if (saved?.userId === userId && Array.isArray(saved.lines)) {
        restored = { saleType: saved.saleType ?? null, lines: saved.lines };
      }
    } catch {
      // A corrupt entry is just an empty cart.
    }
    setState(restored);
    setHydratedFor(userId);
  }, [status, userId, hydratedFor]);

  useEffect(() => {
    if (!hydratedFor) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ userId: hydratedFor, ...state }));
    } catch {
      // Private mode or full storage: the in-memory cart still works.
    }
  }, [state, hydratedFor]);

  const setSaleType = useCallback((saleType: SaleType | null) => {
    setState((s) => ({ ...s, saleType }));
  }, []);

  const setLines = useCallback<React.Dispatch<React.SetStateAction<CartLine[]>>>((next) => {
    setState((s) => ({ ...s, lines: typeof next === 'function' ? next(s.lines) : next }));
  }, []);

  const add = useCallback((product: Product, variant: Variant, quantity: number, saleType: SaleType) => {
    setState((s) => {
      // A sale has one type. Callers confirm with the user before switching;
      // this guard only keeps mismatched prices out if one forgets.
      const lines = s.saleType && s.saleType !== saleType ? [] : s.lines;
      const existing = lines.find((l) => l.variantId === variant.id);
      const nextLines = existing
        ? lines.map((l) =>
            l.variantId === variant.id
              ? { ...l, quantity: Math.min(l.quantity + quantity, variant.currentStock), availableStock: variant.currentStock }
              : l
          )
        : [
            ...lines,
            {
              variantId: variant.id,
              variantLabel: variant.variantLabel,
              productId: product.id,
              productName: product.name,
              unitPrice: priceFor(product, saleType),
              quantity: Math.min(quantity, variant.currentStock),
              availableStock: variant.currentStock
            }
          ];
      return { saleType, lines: nextLines };
    });
  }, []);

  const clear = useCallback(() => setState(EMPTY), []);

  const value = useMemo<SaleCart>(() => {
    const total = state.lines.reduce((sum, l) => sum + Number(l.unitPrice) * l.quantity, 0).toFixed(2);
    const unitCount = state.lines.reduce((sum, l) => sum + l.quantity, 0);
    return {
      ...state,
      total,
      unitCount,
      inCartQty: (variantId) => state.lines.find((l) => l.variantId === variantId)?.quantity ?? 0,
      setSaleType,
      add,
      setLines,
      clear
    };
  }, [state, setSaleType, add, setLines, clear]);

  return <SaleCartContext.Provider value={value}>{children}</SaleCartContext.Provider>;
}

export function useSaleCart(): SaleCart {
  const ctx = useContext(SaleCartContext);
  if (!ctx) throw new Error('useSaleCart must be used inside SaleCartProvider');
  return ctx;
}

/** "A sale has one type": switching empties the cart, so the user confirms first. */
export function SwitchSaleTypeDialog({
  next,
  onCancel,
  onConfirm
}: {
  next: SaleType;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const word = next === 'WHOLESALE' ? 'wholesale' : 'unit';
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="switch-sale-type-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
    >
      <div className="w-full max-w-lg space-y-4 rounded-t-lg bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-lg">
        <p id="switch-sale-type-title" className="text-base font-semibold text-ink">
          Start a new {word} sale? The current cart will be cleared.
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary h-12 flex-1" onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className="btn-primary h-12 flex-1" onClick={onConfirm}>
            Start {word} sale
          </button>
        </div>
      </div>
    </div>
  );
}
