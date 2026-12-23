import { isAppIconId } from "../icon-ids";
import { daysBetween, parseDateLocal, startOfDay } from "./date";
import type { FixedItem, FixedOccurrenceInfo, IconRef, PaymentMethod, Transaction } from "./types";

export function monthlyAmount(item: FixedItem): number {
  if (!item || !item.active) return 0;
  switch (item.frequency) {
    case "monthly": return item.amount;
    case "biweekly": return item.amount * 2;
    case "weekly": return item.amount * 4.345;
    case "yearly": return item.amount / 12;
    case "one_time": return 0;
    case "bimonthly": return item.amount / 2;
    case "quarterly": return item.amount / 3;
    case "fourmonthly": return item.amount / 4;
    case "biannual": return item.amount / 6;
    default:
      if ((item.frequency as string) === "annual") return item.amount / 12;
      return 0;
  }
}

/** Whether a fixed item is "active" in a given (year, month) based on its date range and frequency. */
export function isFixedActiveInMonth(item: FixedItem, year: number, month: number): boolean {
  if (!item.active) return false;
  const start = parseDateLocal(item.startDate);
  const end = parseDateLocal(item.endDate);
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0, 23, 59, 59);
  if (end < monthStart || start > monthEnd) return false;
  const freq = (item.frequency as string) === "annual" ? "yearly" : item.frequency;
  if (freq === "yearly") {
    return start.getMonth() === month;
  }
  if (freq === "one_time") {
    return start.getFullYear() === year && start.getMonth() === month;
  }
  // Periodic frequencies that hit only on certain months relative to startDate
  const monthsSinceStart = (year - start.getFullYear()) * 12 + (month - start.getMonth());
  if (monthsSinceStart < 0) return false;
  if (freq === "bimonthly") return monthsSinceStart % 2 === 0;
  if (freq === "quarterly") return monthsSinceStart % 3 === 0;
  if (freq === "fourmonthly") return monthsSinceStart % 4 === 0;
  if (freq === "biannual") return monthsSinceStart % 6 === 0;
  return true;
}

/**
 * Genera un UUID v4 determinístico a partir de fixedId y la fecha YYYY-MM-DD (occISO).
 * Garantiza idempotencia en memoria local y en upserts hacia Supabase/Postgres.
 */
export function buildScheduledTxId(fixedId: string, occISO: string): string {
  const input = `scheduled:${fixedId}:${occISO}`;
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const hashes = seeds.map((seed, idx) => {
    let h = seed ^ (idx * 0x27d4eb2d);
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
      h ^= h >>> 16;
    }
    return h >>> 0;
  });
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 4; i++) {
    const val = hashes[i];
    bytes[i * 4] = (val >>> 24) & 0xff;
    bytes[i * 4 + 1] = (val >>> 16) & 0xff;
    bytes[i * 4 + 2] = (val >>> 8) & 0xff;
    bytes[i * 4 + 3] = val & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function getBiweeklyDaysInMonth(payDay: number | undefined, daysInMonth: number): number[] {
  const rawPayDay = typeof payDay === "number" && Number.isFinite(payDay) ? payDay : 1;
  const baseDay = Math.min(Math.max(1, Math.floor(rawPayDay)), daysInMonth);
  const firstHalfDay = baseDay <= 15 ? baseDay : Math.max(1, baseDay - 15);
  const secondHalfDay = Math.min(firstHalfDay + 15, daysInMonth);
  return Array.from(new Set([firstHalfDay, secondHalfDay])).sort((a, b) => a - b);
}

function collectWeeklyCandidateDates(
  startISO: string,
  endISO: string,
  today: Date,
  payWeekDay: number,
  transactions: Transaction[],
  fixedId: string,
): Date[] {
  const daysSincePayDay = (today.getDay() - payWeekDay + 7) % 7;
  const latest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysSincePayDay, 12, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  let hasPriorTx = false;
  let stopISO = startISO;
  for (const t of transactions) {
    if (t.fixedId !== fixedId) continue;
    const td = parseDateLocal(t.date ?? "");
    if (isNaN(td.getTime())) continue;
    hasPriorTx = true;
    const tISO = ymd(td);
    if (tISO > stopISO) stopISO = tISO;
  }

  // First evaluation without prior history: emit only the latest occurrence <= today
  if (!hasPriorTx) {
    const latestISO = ymd(latest);
    return latestISO >= startISO && latestISO <= endISO ? [latest] : [];
  }

  const dates: Date[] = [];
  for (let w = 0; w < 52; w += 1) {
    const occDate = new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() - w * 7, 12, 0, 0);
    const occISO = ymd(occDate);
    if (occISO < startISO || occISO <= stopISO) break;
    if (occISO <= endISO) dates.push(occDate);
  }
  return dates;
}

/**
 * Evalúa un concepto fijo activo y devuelve las transacciones programadas del periodo actual
 * cuya fecha de cobro ya llegó o ya pasó (<= today) y que aún no existen en `transactions`.
 */
export function getDueOccurrencesForFixedItem(
  f: FixedItem,
  transactions: Transaction[],
  now: Date = new Date(),
): Transaction[] {
  if (!f.active) return [];
  const amount = Number(f.amount);
  if (!Number.isFinite(amount) || amount <= 0) return [];

  const pad = (n: number) => String(n).padStart(2, "0");
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const start = parseDateLocal(f.startDate);
  const end = parseDateLocal(f.endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const todayISO = toYMD(today);
  const startISO = toYMD(start);
  const endISO = toYMD(end);

  if (todayISO < startISO || todayISO > endISO) return [];

  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const freq = (f.frequency as string) === "annual" ? "yearly" : f.frequency;
  const isSinglePerMonthFreq = [
    "monthly",
    "bimonthly",
    "quarterly",
    "fourmonthly",
    "biannual",
    "yearly",
    "one_time",
  ].includes(freq);

  const candidateDates: Date[] = [];

  if (freq === "weekly" && typeof f.payWeekDay === "number" && Number.isFinite(f.payWeekDay)) {
    candidateDates.push(
      ...collectWeeklyCandidateDates(startISO, endISO, today, f.payWeekDay, transactions, f.id),
    );
  } else if (freq === "biweekly") {
    if (isFixedActiveInMonth(f, year, month)) {
      const biweeklyDays = getBiweeklyDaysInMonth(f.payDay, daysInMonth);
      for (const d of biweeklyDays) {
        if (today.getDate() >= d) {
          const occDate = new Date(year, month, d, 12, 0, 0);
          const occISO = toYMD(occDate);
          if (occISO >= startISO && occISO <= endISO) {
            candidateDates.push(occDate);
          }
        }
      }
    }
  } else if (
    ["monthly", "bimonthly", "quarterly", "fourmonthly", "biannual", "yearly"].includes(freq)
  ) {
    if (isFixedActiveInMonth(f, year, month)) {
      const rawPayDay =
        typeof f.payDay === "number" && Number.isFinite(f.payDay) ? f.payDay : start.getDate();
      const effectiveDay = Math.min(Math.max(1, rawPayDay), daysInMonth);
      if (today.getDate() >= effectiveDay) {
        const occDate = new Date(year, month, effectiveDay, 12, 0, 0);
        const occISO = toYMD(occDate);
        if (occISO <= endISO) {
          candidateDates.push(occDate);
        }
      }
    }
  } else if (freq === "one_time") {
    if (start.getFullYear() === year && start.getMonth() === month) {
      const rawPayDay =
        typeof f.payDay === "number" && Number.isFinite(f.payDay) ? f.payDay : start.getDate();
      const effectiveDay = Math.min(Math.max(1, rawPayDay), daysInMonth);
      if (today.getDate() >= effectiveDay) {
        const occDate = new Date(year, month, effectiveDay, 12, 0, 0);
        const occISO = toYMD(occDate);
        if (occISO >= startISO && occISO <= endISO) {
          candidateDates.push(occDate);
        }
      }
    }
  }

  let txType: Transaction["type"] = "expense";
  if (f.type === "income_fixed") txType = "income";
  else if (f.type === "saving_fixed") txType = "saving";

  const validPayMethods: PaymentMethod[] = ["cash", "transfer", "card", "other"];

  const due: Transaction[] = [];
  for (const occDate of candidateDates) {
    const occISO = toYMD(occDate);
    const scheduledId = buildScheduledTxId(f.id, occISO);
    const already = transactions.some((t) => {
      if (t.id === scheduledId) return true;
      if (t.fixedId !== f.id) return false;
      const td = parseDateLocal(t.date ?? "");
      if (isNaN(td.getTime())) return false;
      if (toYMD(td) === occISO) return true;
      if (isSinglePerMonthFreq && td.getFullYear() === year && td.getMonth() === month) {
        return true;
      }
      return false;
    });
    if (already) continue;

    const validIcon: IconRef | undefined =
      f.icon &&
      ((f.icon.kind === "icon" && typeof f.icon.value === "string" && isAppIconId(f.icon.value)) ||
        (f.icon.kind === "emoji" && typeof f.icon.value === "string" && f.icon.value.length <= 8) ||
        (f.icon.kind === "image" &&
          typeof f.icon.value === "string" &&
          f.icon.value.startsWith("data:image/") &&
          f.icon.value.length <= 200000))
        ? { kind: f.icon.kind, value: f.icon.value }
        : undefined;

    due.push({
      id: scheduledId,
      type: txType,
      category: (f.category || "Otros").slice(0, 50),
      concept: (f.concept || "Concepto fijo").slice(0, 200),
      amount,
      date: occDate.toISOString(),
      note: f.note ? f.note.slice(0, 1000) : undefined,
      icon: validIcon,
      paymentMethod:
        f.paymentMethod && validPayMethods.includes(f.paymentMethod) ? f.paymentMethod : undefined,
      fixedId: f.id || undefined,
      accountId: f.accountId || undefined,
    });
  }

  return due;
}

export function getUpcomingOccurrencesForFixedItem(
  item: FixedItem,
  transactions: Transaction[] = [],
  now: Date = new Date(),
  maxCount: number = 2,
): FixedOccurrenceInfo[] {
  if (!item || !item.active) return [];
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return [];

  const pad = (n: number) => String(n).padStart(2, "0");
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const start = parseDateLocal(item.startDate);
  const end = parseDateLocal(item.endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

  const today = startOfDay(now);
  const startDay = startOfDay(start);
  const endDay = startOfDay(end);
  const todayISO = toYMD(today);
  const startISO = toYMD(startDay);
  const endISO = toYMD(endDay);

  if (todayISO > endISO) return [];

  const freq = (item.frequency as string) === "annual" ? "yearly" : item.frequency;
  const isSinglePerMonthFreq = [
    "monthly",
    "bimonthly",
    "quarterly",
    "fourmonthly",
    "biannual",
    "yearly",
    "one_time",
  ].includes(freq);

  const candidateDates: Date[] = [];

  if (freq === "weekly") {
    const payWeekDay =
      typeof item.payWeekDay === "number" && Number.isFinite(item.payWeekDay)
        ? ((Math.round(item.payWeekDay) % 7) + 7) % 7
        : startDay.getDay();
    const base = today > startDay ? today : startDay;
    const daysUntilFirst = (payWeekDay - base.getDay() + 7) % 7;
    const firstDate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysUntilFirst, 12, 0, 0);
    for (let w = 0; w < maxCount + 6 && candidateDates.length < maxCount; w++) {
      const cand = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate() + w * 7, 12, 0, 0);
      const candISO = toYMD(cand);
      if (candISO > endISO) break;
      if (candISO >= todayISO && candISO >= startISO) {
        candidateDates.push(cand);
      }
    }
  } else if (freq === "one_time") {
    const y = startDay.getFullYear();
    const m = startDay.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const rawPayDay =
      typeof item.payDay === "number" && Number.isFinite(item.payDay)
        ? item.payDay
        : startDay.getDate();
    const effDay = Math.min(Math.max(1, rawPayDay), daysInMonth);
    const cand = new Date(y, m, effDay, 12, 0, 0);
    const candISO = toYMD(cand);
    if (candISO >= todayISO && candISO >= startISO && candISO <= endISO) {
      candidateDates.push(cand);
    }
  } else if (freq === "biweekly") {
    for (let offset = 0; offset < 24 && candidateDates.length < maxCount; offset++) {
      const monthDate = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      const y = monthDate.getFullYear();
      const m = monthDate.getMonth();
      if (new Date(y, m, 1) > endDay) break;
      if (!isFixedActiveInMonth(item, y, m)) continue;
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const rawPayDay =
        typeof item.payDay === "number" && Number.isFinite(item.payDay) ? item.payDay : 1;
      const baseDay = Math.min(Math.max(1, rawPayDay), daysInMonth);
      const firstHalfDay = baseDay <= 15 ? baseDay : Math.max(1, baseDay - 15);
      const secondHalfDay = Math.min(firstHalfDay + 15, daysInMonth);
      const biweeklyDays = Array.from(new Set([firstHalfDay, secondHalfDay])).sort((a, b) => a - b);
      for (const d of biweeklyDays) {
        if (candidateDates.length >= maxCount) break;
        const cand = new Date(y, m, d, 12, 0, 0);
        const candISO = toYMD(cand);
        if (candISO >= todayISO && candISO >= startISO && candISO <= endISO) {
          candidateDates.push(cand);
        }
      }
    }
  } else if (isSinglePerMonthFreq) {
    for (let offset = 0; offset < 36 && candidateDates.length < maxCount; offset++) {
      const monthDate = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      const y = monthDate.getFullYear();
      const m = monthDate.getMonth();
      if (new Date(y, m, 1) > endDay) break;
      if (!isFixedActiveInMonth(item, y, m)) continue;
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const rawPayDay =
        typeof item.payDay === "number" && Number.isFinite(item.payDay)
          ? item.payDay
          : startDay.getDate();
      const effDay = Math.min(Math.max(1, rawPayDay), daysInMonth);
      const cand = new Date(y, m, effDay, 12, 0, 0);
      const candISO = toYMD(cand);
      if (candISO >= todayISO && candISO <= endISO && (today >= startDay || candISO >= startISO)) {
        candidateDates.push(cand);
      }
    }
  }

  return candidateDates.map((cand) => {
    const dueDate = startOfDay(cand);
    const dueISO = toYMD(dueDate);
    const daysUntil = daysBetween(today, dueDate);
    const scheduledId = buildScheduledTxId(item.id, dueISO);

    const autoRecordedToday =
      dueISO === todayISO && transactions.some((t) => t.id === scheduledId);

    const alreadyRecorded = transactions.some((t) => {
      if (t.id === scheduledId) return true;
      if (t.fixedId !== item.id) return false;
      const td = parseDateLocal(t.date ?? "");
      if (isNaN(td.getTime())) return false;
      if (toYMD(td) === dueISO) return true;
      if (
        isSinglePerMonthFreq &&
        td.getFullYear() === dueDate.getFullYear() &&
        td.getMonth() === dueDate.getMonth()
      ) {
        return true;
      }
      return false;
    });

    return {
      dueDate,
      dueISO,
      daysUntil,
      alreadyRecorded,
      autoRecordedToday,
    };
  });
}
