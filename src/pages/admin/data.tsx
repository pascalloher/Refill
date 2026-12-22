import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useCollection } from '../../lib/hooks';
import { useClub, useSession } from '../../lib/session';
import { db } from '../../lib/firebase';
import { syncDirectory, type Ctx } from '../../lib/actions';
import type {
  CashEntry, DepositMovement, DirectoryEntry, HelperDay, Member, PickupLocation, Product, Purchase, StockMovement, StorageLocation, Transaction
} from '../../lib/types';
import { compareText } from '../../lib/text';

export interface AdminData {
  members: Member[];
  products: Product[];
  storageLocations: StorageLocation[];
  pickupLocations: PickupLocation[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  depositMovements: DepositMovement[];
  purchases: Purchase[];
  cashBook: CashEntry[];
  helperDays: HelperDay[];
  loading: boolean;
  error: string | null;
  base: string;
  ctx: Ctx;
  canEdit: boolean;
}

const AdminDataContext = createContext<AdminData | null>(null);

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const { clubId, access } = useClub();
  const { user } = useSession();
  const base = `clubs/${clubId}`;
  const members = useCollection<Member>(`${base}/members`);
  const products = useCollection<Product>(`${base}/products`);
  const storageLocations = useCollection<StorageLocation>(`${base}/storageLocations`);
  const pickupLocations = useCollection<PickupLocation>(`${base}/pickupLocations`);
  const transactions = useCollection<Transaction>(`${base}/transactions`);
  const stockMovements = useCollection<StockMovement>(`${base}/stockMovements`);
  const depositMovements = useCollection<DepositMovement>(`${base}/depositMovements`);
  const purchases = useCollection<Purchase>(`${base}/purchases`);
  const cashBook = useCollection<CashEntry>(`${base}/cashBook`);
  const helperDays = useCollection<HelperDay>(`${base}/helperDays`);
  const directory = useCollection<DirectoryEntry>(`${base}/directory`);
  const canEdit = access.role === 'treasurer';
  const uid = user!.uid;
  useEffect(() => {
    if (!canEdit || members.loading || directory.loading || members.error || directory.error || !navigator.onLine) return;
    syncDirectory({ db, base, uid }, members.data, directory.data).catch(() => {});
  }, [canEdit, base, uid, members.data, directory.data]);
  const all = [members, products, storageLocations, pickupLocations, transactions, stockMovements, depositMovements, purchases, cashBook, helperDays];
  const value: AdminData = {
    members: [...members.data].sort((a, b) => compareText(a.lastName, b.lastName) || compareText(a.firstName, b.firstName)),
    products: [...products.data].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || compareText(a.name, b.name)),
    storageLocations: storageLocations.data,
    pickupLocations: pickupLocations.data,
    transactions: transactions.data,
    stockMovements: stockMovements.data,
    depositMovements: depositMovements.data,
    purchases: [...purchases.data].sort((a, b) => b.date.localeCompare(a.date)),
    cashBook: [...cashBook.data].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)),
    helperDays: [...helperDays.data].sort((a, b) => b.start.toMillis() - a.start.toMillis()),
    loading: all.some((x) => x.loading),
    error: all.find((x) => x.error)?.error ?? null,
    base,
    ctx: { db, base, uid },
    canEdit
  };
  return <AdminDataContext.Provider value={value}>{children}</AdminDataContext.Provider>;
}

export function useAdminData(): AdminData {
  const value = useContext(AdminDataContext);
  if (!value) throw new Error('useAdminData outside of AdminDataProvider');
  return value;
}

export const memberName = (members: Member[], id: string) => {
  const m = members.find((x) => x.id === id);
  return m ? `${m.lastName} ${m.firstName}` : 'unbekannt';
};

export const transactionLabel = (t: Transaction) =>
  t.type === 'consumption' ? `${t.quantity}× ${t.productName}` : t.type === 'reversal' ? `Storno ${t.productName}` : t.note || t.type;
