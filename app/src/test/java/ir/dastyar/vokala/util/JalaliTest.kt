package ir.dastyar.vokala.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class JalaliTest {
    @Test fun nowruz1403() = assertEquals(Triple(2024, 3, 20), J.toGregorian(1403, 1, 1))
    @Test fun nowruz1404() = assertEquals(Triple(2025, 3, 21), J.toGregorian(1404, 1, 1))
    @Test fun backToJalali() = assertEquals(Triple(1403, 1, 1), J.toJalali(2024, 3, 20))
    @Test fun leapYears() { assertTrue(J.isLeap(1399)); assertTrue(J.isLeap(1403)); assertFalse(J.isLeap(1404)) }
    @Test fun invalidDatesRejected() {
        assertFalse(J.isValid(1404, 12, 30)); assertTrue(J.isValid(1403, 12, 30))
        assertFalse(J.isValid(1404, 7, 31)); assertFalse(J.isValid(1404, 13, 1)); assertFalse(J.isValid(1404, 1, 0))
    }
    @Test fun roundTripEveryDayOf1400to1410() {
        for (y in 1400..1410) for (m in 1..12) for (d in 1..J.daysInMonth(y, m)) {
            val g = J.toGregorian(y, m, d)
            assertEquals(Triple(y, m, d), J.toJalali(g.first, g.second, g.third))
        }
    }
    @Test fun digits() {
        assertEquals("۱۴۰۳", J.fa("1403")); assertEquals("1403", J.norm("۱۴۰۳")); assertEquals("ی", J.norm("ي"))
    }
}
