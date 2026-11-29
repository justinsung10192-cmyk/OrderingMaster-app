/**
 * 計價純函式：單品加價、必選群組完整性、請客額度試算（ARCHITECTURE.md §3）。
 * 刻意不 import `zod`，供 API 與行動端共用；所有輸入皆為 plain object。
 */

/** 對應 SCHEMA.md §3.2 menu_items.options_schema 陣列元素 */
export interface MenuOptionSpec {
  name: string;
  priceDelta: number;
  required: boolean;
  group: string;
}

/** 對應 API_SPEC.md §4 的 selectedOptions 陣列元素（不含 required） */
export interface SelectedOptionInput {
  name: string;
  priceDelta: number;
  group: string;
}

export interface PricedItemInput {
  basePrice: number;
  qty: number;
  selectedOptions: readonly SelectedOptionInput[];
}

export interface CalculatedItem {
  unitPrice: number;
  subtotal: number;
}

/** 單品實際單價 = basePrice + Σ(selectedOptions.priceDelta) */
export function calculateUnitPrice(
  basePrice: number,
  selectedOptions: readonly SelectedOptionInput[],
): number {
  return basePrice + selectedOptions.reduce((sum, opt) => sum + opt.priceDelta, 0);
}

/** 明細小計 = unitPrice × qty */
export function calculateItemSubtotal(item: PricedItemInput): CalculatedItem {
  const unitPrice = calculateUnitPrice(item.basePrice, item.selectedOptions);
  return { unitPrice, subtotal: unitPrice * item.qty };
}

/** 整筆訂單總金額 */
export function calculateOrderTotal(items: readonly PricedItemInput[]): number {
  return items.reduce((sum, item) => sum + calculateItemSubtotal(item).subtotal, 0);
}

export interface RequiredGroupsValidation {
  valid: boolean;
  missingGroups: string[];
  duplicateGroups: string[];
}

/**
 * 必選群組檢核：optionsSchema 中每個 required 的 group，
 * 在 selectedOptions 中必須恰好出現 1 個對應選項。
 */
export function validateRequiredGroups(
  optionsSchema: readonly MenuOptionSpec[],
  selectedOptions: readonly SelectedOptionInput[],
): RequiredGroupsValidation {
  const requiredGroups = new Set(
    optionsSchema.filter((opt) => opt.required).map((opt) => opt.group),
  );
  const countByGroup = new Map<string, number>();
  for (const opt of selectedOptions) {
    countByGroup.set(opt.group, (countByGroup.get(opt.group) ?? 0) + 1);
  }
  const missingGroups: string[] = [];
  const duplicateGroups: string[] = [];
  for (const group of requiredGroups) {
    const count = countByGroup.get(group) ?? 0;
    if (count === 0) missingGroups.push(group);
    else if (count > 1) duplicateGroups.push(group);
  }
  return {
    valid: missingGroups.length === 0 && duplicateGroups.length === 0,
    missingGroups,
    duplicateGroups,
  };
}

/**
 * 請客折抵 = LEAST(totalAmount, MAX(0, treatCap - treatUsed))。
 * 對應 ARCHITECTURE.md §4.2 與 SCHEMA fn_place_order_atomic 之邏輯。
 */
export function calculateTreatDiscount(
  totalAmount: number,
  treatCap: number,
  treatUsed: number,
): number {
  const remaining = Math.max(0, treatCap - treatUsed);
  return Math.min(totalAmount, remaining);
}

/** 應付餘額 = totalAmount - treatDiscount（保護避免負數） */
export function calculatePayableAmount(totalAmount: number, treatDiscount: number): number {
  return Math.max(0, totalAmount - treatDiscount);
}

/**
 * 判斷錢包是否可支付。
 * - 若 walletBalance ≥ payableAmount：ok
 * - 若未開啟 pureBalanceMode：ok（允許欠費 / 產生 UnpaidCash）
 * - 否則回傳不足金額 shortage
 */
export function checkWalletPayment(
  payableAmount: number,
  walletBalance: number,
  pureBalanceMode: boolean,
): { ok: true } | { ok: false; shortage: number } {
  if (walletBalance >= payableAmount) return { ok: true };
  if (!pureBalanceMode) return { ok: true };
  return { ok: false, shortage: payableAmount - walletBalance };
}
