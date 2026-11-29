/**
 * CSV 建構器（含 UTF-8 BOM \uFEFF），供班級訂單總覽與活動歷程匯出（ARCHITECTURE.md §3）。
 * 純函式，無 I/O；CSV 格式依 RFC 4180（CRLF 行尾、雙引號逃逸）。
 */

const BOM = '\uFEFF';
const CRLF = '\r\n';

/**
 * 單一儲存格逃逸：
 * - null / undefined → 空字串
 * - 內含逗號、雙引號、CR/LF → 以雙引號包裹並將內部 `"` 換為 `""`
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** 建構帶 UTF-8 BOM 且以 CRLF 結尾的 CSV 字串 */
export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `${BOM}${[headerLine, ...bodyLines].join(CRLF)}${CRLF}`;
}

/** 便捷：以欄位定義（key + label）將物件陣列輸出為 CSV */
export function buildCsvFromObjects<T>(
  columns: readonly { key: keyof T; label: string }[],
  items: readonly T[],
): string {
  const headers = columns.map((c) => c.label);
  const rows = items.map((item) => columns.map((c) => item[c.key] as unknown));
  return buildCsv(headers, rows);
}
