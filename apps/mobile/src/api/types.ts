/**
 * 行動端 API 回應型別（與後端 /sessions/bootstrap、/wallet/ledger 等結構對齊）。
 */

export interface MenuOption {
  name: string;
  priceDelta: number;
  required: boolean;
  group: string;
}

export interface MenuItem {
  id: string;
  itemName: string;
  basePrice: number;
  isVegetarian: boolean;
  optionsSchema: MenuOption[];
  sortOrder: number;
}

export interface OrderOption {
  name: string;
  priceDelta: number;
  group: string;
}

export interface OrderItem {
  menuItemId: string;
  itemName: string;
  qty: number;
  unitPrice: number;
  selectedOptions: OrderOption[];
  subtotal: number;
}

export interface Order {
  id: string;
  sessionId: string;
  totalAmount: number;
  treatDiscount: number;
  walletPaid: number;
  cashPaid: number;
  paymentStatus: 'Paid' | 'PartiallyPaid' | 'UnpaidCash' | 'TreatFree';
  items: OrderItem[];
  note: string;
  isPickedUp: boolean;
}

export interface Session {
  id: string;
  orderDate: string;
  weekLabel: string;
  cutoffTime: string;
  isOpen: boolean;
  isTreat: boolean;
  treatCap: number;
  treatUsed: number;
  treatRemaining: number;
  store: { id: string; storeName: string; isInternalMerged: boolean };
  menuItems: MenuItem[];
  myOrder: Order | null;
}

export interface BootstrapData {
  user: {
    id: string;
    studentNo: string;
    studentName: string;
    role: string;
    walletBalance: number;
  };
  classConfig: { className: string; pureBalanceMode: boolean };
  holidays: string[];
  dutyToday: string[];
  sessions: Session[];
}

export interface LedgerData {
  walletBalance: number;
  unpaidOrders: Order[];
  totalDebt: number;
  transactions: {
    id: string;
    txType: string;
    amountDelta: number;
    cashAmount: number;
    balanceAfter: number;
    memo: string;
    createdAt: string;
  }[];
}

export interface VerifyTokenResult {
  qrPayload: string;
  pin: string;
  expiresAt: string;
}
