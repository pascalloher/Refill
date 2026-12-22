import type { Timestamp } from 'firebase/firestore';

export type Role = 'member' | 'helper' | 'treasurer' | 'auditor';

export interface Club {
  id: string;
  name: string;
  shortName: string;
  color: string;
  logoPath?: string;
  twint?: string;
  debtLimit?: number;
  undoMinutes?: number;
  membershipFees?: boolean;
  contact?: string;
}

export interface Access { email: string; memberId: string; role: Role; }

export interface Member {
  id: string;
  lastName: string;
  firstName: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
  reference: string;
  feeExempt: boolean;
}

export type DirectoryEntry = Pick<Member, 'id' | 'lastName' | 'firstName' | 'active'>;

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  color: string;
  active: boolean;
  sortOrder: number;
  unit: string;
  minStock: Record<string, number>;
  bottleDeposit?: number;
  crateSize?: number;
  crateDeposit?: number;
}

export interface StorageLocation { id: string; name: string; active: boolean; }
export interface PickupLocation { id: string; name: string; active: boolean; storageLocationId: string; }

export interface HelperDay {
  id: string;
  occasion: string;
  start: Timestamp;
  end: Timestamp;
  message: string;
}

export type TransactionType = 'consumption' | 'reversal' | 'payment' | 'carryover' | 'adjustment';
export type PaymentMethod = 'twint' | 'cash' | 'bank';

export interface Transaction {
  id: string;
  type: TransactionType;
  memberId: string;
  amount: number;
  createdAt: Timestamp | null;
  clientTime?: Timestamp;
  createdBy: string;
  productId?: string;
  productName?: string;
  quantity?: number;
  price?: number;
  pickupLocationId?: string;
  storageLocationId?: string;
  helperDayId?: string | null;
  reversalOf?: string;
  method?: PaymentMethod;
  note?: string;
  date?: string;
  fee?: number;
}

export type StockMovementType = 'purchase' | 'adjustment' | 'transfer' | 'stocktake' | 'opening';
export interface StockMovement {
  id: string;
  type: StockMovementType;
  productId: string;
  storageLocationId: string;
  quantity: number;
  reason: string;
  purchaseId?: string;
  createdAt: Timestamp | null;
  createdBy: string;
}

export interface PurchaseItem { productId: string | null; label: string; quantity: number; amount: number; storageLocationId: string | null; }
export interface DepositLine { productId: string; bottles: number; crates: number; amount: number; }
export type DepositMovementType = 'purchase' | 'return' | 'adjustment';
export interface DepositMovement extends DepositLine {
  id: string; type: DepositMovementType; reason: string; purchaseId?: string; createdAt: Timestamp | null; createdBy: string;
}

export interface Purchase {
  id: string;
  date: string;
  supplier: string;
  total: number;
  paymentMethod: 'clubCard' | 'cash' | 'private';
  paidBy: string;
  items: PurchaseItem[];
  deposits?: DepositLine[];
  returns?: DepositLine[];
  depositTotal?: number;
  receiptPath: string | null;
  status: 'draft' | 'posted';
  reimbursed: boolean;
}

export type CashEntryType = 'income' | 'expense' | 'withdrawal' | 'deposit' | 'difference' | 'opening';
export interface CashEntry { id: string; date: string; note: string; amount: number; type: CashEntryType; createdAt: Timestamp | null; createdBy: string; }
