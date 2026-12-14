package ir.dastyar.vokala.core

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent

/** قفل برنامه با قفل صفحه‌ی دستگاه (الگو/رمز/اثرانگشت). گذرواژه‌ی جداگانه‌ای ذخیره نمی‌شود. */
class AppLock(private val ctx: Context) {
    private val prefs = ctx.getSharedPreferences("lock", Context.MODE_PRIVATE)
    private val km get() = ctx.getSystemService(KeyguardManager::class.java)

    val available: Boolean get() = km.isDeviceSecure
    var enabled: Boolean
        get() = prefs.getBoolean("enabled", false) && available
        set(v) { prefs.edit().putBoolean("enabled", v).apply() }

    fun challenge(): Intent? = km.createConfirmDeviceCredentialIntent("قفل برنامه", "برای ورود هویت خود را تأیید کنید")
}
