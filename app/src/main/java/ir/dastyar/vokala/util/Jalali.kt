package ir.dastyar.vokala.util

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/** تبدیل تقویم شمسی ↔ میلادی، اعتبارسنجی تاریخ و قالب‌بندی فارسی. بدون وابستگی خارجی. */
object J {
    val TEHRAN: ZoneId = ZoneId.of("Asia/Tehran")
    val MONTHS = listOf("فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند")
    val WEEKDAYS = listOf("ش", "ی", "د", "س", "چ", "پ", "ج")   // شنبه تا جمعه

    data class Parts(val y: Int, val m: Int, val d: Int, val h: Int, val min: Int)

    fun toJalali(gy: Int, gm: Int, gd: Int): Triple<Int, Int, Int> {
        val gdm = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val gy2 = if (gm > 2) gy + 1 else gy
        var days = 355666 + (365 * gy) + ((gy2 + 3) / 4) - ((gy2 + 99) / 100) + ((gy2 + 399) / 400) + gd + gdm[gm - 1]
        var jy = -1595 + 33 * (days / 12053)
        days %= 12053
        jy += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            jy += (days - 1) / 365
            days = (days - 1) % 365
        }
        val jm = if (days < 186) 1 + days / 31 else 7 + (days - 186) / 30
        val jd = 1 + if (days < 186) days % 31 else (days - 186) % 30
        return Triple(jy, jm, jd)
    }

    fun toGregorian(jy: Int, jm: Int, jd: Int): Triple<Int, Int, Int> {
        val jy2 = jy + 1595
        var days = -355668 + (365 * jy2) + ((jy2 / 33) * 8) + (((jy2 % 33) + 3) / 4) + jd +
            if (jm < 7) (jm - 1) * 31 else ((jm - 7) * 30) + 186
        var gy = 400 * (days / 146097)
        days %= 146097
        if (days > 36524) {
            days--
            gy += 100 * (days / 36524)
            days %= 36524
            if (days >= 365) days++
        }
        gy += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            gy += (days - 1) / 365
            days = (days - 1) % 365
        }
        var gd = days + 1
        val leap = (gy % 4 == 0 && gy % 100 != 0) || gy % 400 == 0
        val sal = intArrayOf(0, 31, if (leap) 29 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
        var gm = 0
        while (gm < 13 && gd > sal[gm]) {
            gd -= sal[gm]
            gm++
        }
        return Triple(gy, gm, gd)
    }

    fun isLeap(y: Int): Boolean = toJalali(toGregorian(y, 12, 30).first, toGregorian(y, 12, 30).second, toGregorian(y, 12, 30).third) == Triple(y, 12, 30)

    fun daysInMonth(y: Int, m: Int): Int = when {
        m in 1..6 -> 31
        m in 7..11 -> 30
        m == 12 -> if (isLeap(y)) 30 else 29
        else -> 0
    }

    /** تاریخ نامعتبر (مثلاً ۳۱ مهر یا ۳۰ اسفند سال کبیسه‌نشده) رد می‌شود. */
    fun isValid(y: Int, m: Int, d: Int): Boolean = y in 1200..1600 && m in 1..12 && d >= 1 && d <= daysInMonth(y, m)

    fun millis(y: Int, m: Int, d: Int, h: Int = 0, min: Int = 0): Long {
        val g = toGregorian(y, m, d)
        return LocalDateTime.of(g.first, g.second, g.third, h, min).atZone(TEHRAN).toInstant().toEpochMilli()
    }

    fun parts(ms: Long): Parts {
        val t = java.time.Instant.ofEpochMilli(ms).atZone(TEHRAN)
        val j = toJalali(t.year, t.monthValue, t.dayOfMonth)
        return Parts(j.first, j.second, j.third, t.hour, t.minute)
    }

    fun startOfDay(ms: Long): Long = java.time.Instant.ofEpochMilli(ms).atZone(TEHRAN).toLocalDate().atStartOfDay(TEHRAN).toInstant().toEpochMilli()

    /** اندیس روز هفته با شنبه=۰ */
    fun weekdayIndex(y: Int, m: Int, d: Int): Int {
        val g = toGregorian(y, m, d)
        return (LocalDate.of(g.first, g.second, g.third).dayOfWeek.value + 1) % 7
    }

    fun format(ms: Long, withTime: Boolean = false): String {
        val p = parts(ms)
        val date = "%04d/%02d/%02d".format(p.y, p.m, p.d)
        return fa(if (withTime) "$date  %02d:%02d".format(p.h, p.min) else date)
    }

    fun formatLong(ms: Long): String { val p = parts(ms); return fa("${p.d} ${MONTHS[p.m - 1]} ${p.y}") }

    // ───── ارقام و متن ─────
    fun fa(s: String): String = buildString { s.forEach { append(if (it in '0'..'9') '۰' + (it - '0') else it) } }
    fun fa(n: Long): String = fa(n.toString())
    fun fa(n: Int): String = fa(n.toString())

    /** ارقام فارسی/عربی → لاتین و یکسان‌سازی «ی» و «ک» برای ذخیره و جست‌وجو */
    fun norm(s: String): String = buildString {
        s.forEach {
            append(when (it) {
                in '۰'..'۹' -> '0' + (it - '۰')
                in '٠'..'٩' -> '0' + (it - '٠')
                'ي' -> 'ی'
                'ك' -> 'ک'
                else -> it
            })
        }
    }

    fun money(v: Long): String = fa("%,d".format(v).replace(',', '٬')) + " تومان"
}
