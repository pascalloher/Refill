import type { StockMovement, Transaction } from './types';

type Timed = { createdAt: { toMillis(): number } | null; clientTime?: { toMillis(): number } };
export const timeMs = (t: Timed) => t.createdAt?.toMillis() ?? t.clientTime?.toMillis() ?? Date.now();

export const balance = (txs: Transaction[]) => txs.reduce((sum, t) => sum + (t.amount || 0), 0);

export function balancesByMember(txs: Transaction[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of txs) m.set(t.memberId, (m.get(t.memberId) ?? 0) + (t.amount || 0));
  return m;
}

export function withRunningBalance(txs: Transaction[]): (Transaction & { after: number })[] {
  let sum = 0;
  return [...txs].sort((a, b) => timeMs(a) - timeMs(b)).map((t) => ({ ...t, after: (sum += t.amount || 0) })).reverse();
}

export type StockMap = Map<string, Map<string, number>>;

export function stock(movements: StockMovement[], txs: Transaction[]): StockMap {
  const m: StockMap = new Map();
  const add = (productId: string, locationId: string, n: number) => {
    if (!m.has(productId)) m.set(productId, new Map());
    const byLocation = m.get(productId)!;
    byLocation.set(locationId, (byLocation.get(locationId) ?? 0) + n);
  };
  for (const mv of movements) add(mv.productId, mv.storageLocationId, mv.quantity);
  for (const t of txs) {
    if ((t.type === 'consumption' || t.type === 'reversal') && t.productId && t.storageLocationId) add(t.productId, t.storageLocationId, -(t.quantity ?? 0));
  }
  return m;
}

export const qty = (m: StockMap, productId: string, locationId: string) => m.get(productId)?.get(locationId) ?? 0;
