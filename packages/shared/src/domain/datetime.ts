/**
 * UTC+8（Asia/Taipei）純函式：ISO 週別、09:00 請假門檻、值日生輪值（ARCHITECTURE.md §3）。
 * Asia/Taipei 為固定 UTC+8（無夏令時間），故以固定位移計算，避免 Intl 依賴與 DST 邊界。
 */

const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface IsoWeek {
  year: number;
  week: number;
  label: string;
}

/** 讀取任意 Date 在 UTC+8 的「牆上時間」欄位 */
function toUtc8View(date: Date): Date {
  return new Date(date.getTime() + UTC8_OFFSET_MS);
}

/** 將 UTC+8 牆上時間（由 Date.UTC 構造）轉回真正的 UTC Date */
function fromUtc8View(utc8View: Date): Date {
  return new Date(utc8View.getTime() - UTC8_OFFSET_MS);
}

function splitYmd(yyyymmdd: string): [number, number, number] {
  const parts = yyyymmdd.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    throw new Error(`無效日期：${yyyymmdd}`);
  }
  return [y, m, d];
}

/** 依 ISO 8601 規則計算週別（週一為一週第一天，W01 為包含 1/4 的週） */
export function getIsoWeek(date: Date): IsoWeek {
  const utc8 = toUtc8View(date);
  const y = utc8.getUTCFullYear();
  const m = utc8.getUTCMonth();
  const d = utc8.getUTCDate();

  const target = new Date(Date.UTC(y, m, d));
  const dayOfWeek = (target.getUTCDay() + 6) % 7; // Monday=0
  target.setUTCDate(target.getUTCDate() - dayOfWeek + 3); // 該週的週四
  const isoYear = target.getUTCFullYear();

  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstThursdayDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstThursdayDay + 3);

  const week =
    1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
  return { year: isoYear, week, label: `${isoYear}-W${String(week).padStart(2, '0')}` };
}

export function getIsoWeekLabel(date: Date): string {
  return getIsoWeek(date).label;
}

/** 解析 YYYY-MM-DD（視為 UTC+8 當日 00:00）→ 真正的 UTC Date */
export function parseUtc8Date(yyyymmdd: string): Date {
  const [y, m, d] = splitYmd(yyyymmdd);
  return fromUtc8View(new Date(Date.UTC(y, m - 1, d)));
}

/** 格式化 Date 為 UTC+8 的 YYYY-MM-DD */
export function formatUtc8Date(date: Date): string {
  const utc8 = toUtc8View(date);
  const y = utc8.getUTCFullYear();
  const m = utc8.getUTCMonth() + 1;
  const d = utc8.getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** 取 leaveDate 當天 09:00 UTC+8 的截止時刻（回傳 UTC Date） */
export function getLeaveCutoffUtc8(leaveDate: string): Date {
  const [y, m, d] = splitYmd(leaveDate);
  // 09:00 UTC+8 = 01:00 UTC
  return new Date(Date.UTC(y, m - 1, d, 1, 0, 0));
}

/** 請假是否仍可送出：必須在 leaveDate 當天 09:00 UTC+8 前（API_SPEC.md §6.3） */
export function canSubmitLeave(leaveDate: string, now: Date = new Date()): boolean {
  return now.getTime() < getLeaveCutoffUtc8(leaveDate).getTime();
}

export interface DutyCalculationParams {
  /** 候選學生座號（已排除 duty_exempt，通常依座號升冪排序） */
  eligibleStudentNos: readonly string[];
  /** 起始日期（YYYY-MM-DD），通常為開學首日 */
  baseDate: string;
  /** 目標日期（YYYY-MM-DD） */
  targetDate: string;
  /** 每日值日生人數（預設 2） */
  studentsPerDay?: number;
  /** 放假日清單（YYYY-MM-DD），自動跳過不輪值 */
  holidays?: readonly string[];
}

/**
 * 值日生輪值：以 baseDate 為起始、每天 N 人依序循環，跳過 holidays。
 * 純函式；不會查詢 duty_assignments（API 層應優先查該表，無覆蓋才呼叫此函式）。
 */
export function calculateDutyStudents(params: DutyCalculationParams): string[] {
  const {
    eligibleStudentNos,
    baseDate,
    targetDate,
    studentsPerDay = 2,
    holidays = [],
  } = params;
  if (eligibleStudentNos.length === 0) return [];

  const base = parseUtc8Date(baseDate);
  const target = parseUtc8Date(targetDate);
  if (target.getTime() < base.getTime()) return [];

  const holidaySet = new Set(holidays);
  const targetLabel = formatUtc8Date(target);
  if (holidaySet.has(targetLabel)) return [];

  let dayIndex = 0;
  for (let t = base.getTime(); t < target.getTime(); t += DAY_MS) {
    if (!holidaySet.has(formatUtc8Date(new Date(t)))) dayIndex += 1;
  }

  const total = eligibleStudentNos.length;
  const startIndex = (dayIndex * studentsPerDay) % total;
  const result: string[] = [];
  for (let i = 0; i < studentsPerDay; i += 1) {
    const studentNo = eligibleStudentNos[(startIndex + i) % total];
    if (studentNo) result.push(studentNo);
  }
  return result;
}
