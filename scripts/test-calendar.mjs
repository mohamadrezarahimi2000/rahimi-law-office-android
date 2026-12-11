import assert from "node:assert/strict";
import {parseJalaliDate,parseTime,toLocalDateTime,formatJalaliDate,eventIntervalsConflict,jalaliMonthLength} from "../src/calendarUtils.js";

assert.equal(parseJalaliDate("1403/01/01").isoDate,"2024-03-20");
assert.equal(parseJalaliDate("1404/01/01").isoDate,"2025-03-21");
assert.equal(jalaliMonthLength(1403,12),30);
assert.equal(jalaliMonthLength(1402,12),29);
assert.equal(formatJalaliDate(parseJalaliDate("1403/12/30").date),"1403/12/30");
assert.equal(parseTime("۰۹:۳۰"),570);
assert.throws(()=>parseJalaliDate("1402/12/30"));
assert.throws(()=>parseTime("25:70"));
const tehran=toLocalDateTime("1404/01/01","00:00");
assert.equal(tehran.toISOString(),"2025-03-20T20:30:00.000Z");
const candidate={startAt:"2026-01-01T10:00:00.000Z",endAt:"2026-01-01T11:00:00.000Z"};
const overlap=[{id:"a",startAt:"2026-01-01T10:30:00.000Z",endAt:"2026-01-01T11:30:00.000Z",status:"برنامه‌ریزی‌شده"}];
assert.equal(eventIntervalsConflict(candidate,overlap).length,1);
assert.equal(eventIntervalsConflict(candidate,[{...overlap[0],status:"لغوشده"}]).length,0);
console.log("Calendar utility tests passed.");
