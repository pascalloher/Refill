import type { DepositLine, DepositMovement, Product, Purchase } from './types';

export const hasDeposit = (p: Product | undefined): boolean => !!p && ((p.bottleDeposit ?? 0) > 0 || (p.crateDeposit ?? 0) > 0);

// Flaschen und Harassen, die für eine Menge anfallen; negative Mengen ergeben eine Gutschrift
export function depositFor(product: Product | undefined, quantity: number): DepositLine | null {
  if (!product || !hasDeposit(product) || quantity === 0) return null;
  const bottles = product.bottleDeposit ? quantity : 0;
  const crates = product.crateDeposit && product.crateSize ? Math.trunc(quantity / product.crateSize) : 0;
  if (!bottles && !crates) return null;
  return { productId: product.id, bottles, crates, amount: depositAmount(product, bottles, crates) };
}

export const depositAmount = (p: Product, bottles: number, crates: number) => bottles * (p.bottleDeposit ?? 0) + crates * (p.crateDeposit ?? 0);

export const sumDeposit = (lines: DepositLine[]) => lines.reduce((a, l) => a + l.amount, 0);

// Depot ist Geld, das zurückkommt, also kein Aufwand
export const purchaseCost = (p: Purchase) => p.total - (p.depositTotal ?? 0);

export function depositBalances(movements: DepositMovement[]): Map<string, { bottles: number; crates: number; amount: number }> {
  const result = new Map<string, { bottles: number; crates: number; amount: number }>();
  for (const m of movements) {
    const b = result.get(m.productId) ?? { bottles: 0, crates: 0, amount: 0 };
    result.set(m.productId, { bottles: b.bottles + m.bottles, crates: b.crates + m.crates, amount: b.amount + m.amount });
  }
  return result;
}
