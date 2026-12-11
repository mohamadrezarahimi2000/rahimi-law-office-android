// Shared calendar/date utilities for the Rahimi Law Office app.
// Dates entered by the user are Jalali (YYYY/MM/DD); persisted dates are ISO Gregorian.
export function toEnglishDigits(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}

export function jalaliToGregorian(jy, jm, jd) {
  jy += 1595;
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) + jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const months = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gd > months[gm]) { gd -= months[gm]; gm++; }
  return [gy, gm + 1, gd];
}

export function parseJalaliDate(value) {
  const normalized = toEnglishDigits(value).trim().replace(/-/g, "/");
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) throw new Error("تاریخ را به صورت YYYY/MM/DD وارد کنید.");
  const jy = Number(match[1]), jm = Number(match[2]), jd = Number(match[3]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > (jm <= 6 ? 31 : jm <= 11 ? 30 : 30))
    throw new Error("تاریخ شمسی خارج از محدوده است.");
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  const date = new Date(Date.UTC(gy, gm - 1, gd));
  if (date.getUTCFullYear() !== gy || date.getUTCMonth() !== gm - 1 || date.getUTCDate() !== gd)
    throw new Error("تاریخ واردشده معتبر نیست.");
  return { jy, jm, jd, isoDate: `${gy}-${String(gm).padStart(2,"0")}-${String(gd).padStart(2,"0")}`, date };
}

export function parseTime(value) {
  const normalized = toEnglishDigits(value).trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(normalized);
  if (!match) throw new Error("ساعت را به صورت HH:MM وارد کنید.");
  const h = Number(match[1]), m = Number(match[2]);
  if (h > 23 || m > 59) throw new Error("ساعت واردشده معتبر نیست.");
  return h * 60 + m;
}

export function toLocalDateTime(jalaliDate, time) {
  const parsed = parseJalaliDate(jalaliDate);
  const minutes = parseTime(time);
  const [y, m, d] = parsed.isoDate.split("-").map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
}

export function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

export function eventIntervalsConflict(candidate, events, excludeId) {
  const start = new Date(candidate.startAt).getTime();
  const end = new Date(candidate.endAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  return events.filter(event => {
    if (event.id === excludeId || event.status === "لغوشده") return false;
    const otherStart = new Date(event.startAt).getTime();
    const otherEnd = new Date(event.endAt).getTime();
    return Number.isFinite(otherStart) && Number.isFinite(otherEnd) &&
      intervalsOverlap(start, end, otherStart, otherEnd);
  });
}

export function isUpcomingEvent(event, now = new Date()) {
  return event.status !== "لغوشده" &&
    event.status !== "برگزارشده" &&
    Number.isFinite(new Date(event.startAt).getTime()) &&
    new Date(event.startAt).getTime() >= now.getTime();
}
