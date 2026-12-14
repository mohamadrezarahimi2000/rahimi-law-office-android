package ir.dastyar.vokala.core

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import ir.dastyar.vokala.MainActivity
import ir.dastyar.vokala.data.WorkspaceDatabase
import ir.dastyar.vokala.util.J
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * زمان‌بندی یادآوری‌ها با AlarmManager.
 * همه‌ی هشدارهای قبلی لغو و از روی دیتابیس دوباره ساخته می‌شوند؛ پس ویرایش/حذف رویداد اعلان قدیمی را از بین می‌برد
 * و بعد از ری‌استارت دستگاه (ReminderBootReceiver) هم دوباره زمان‌بندی می‌شود.
 */
object Reminders {
    const val CHANNEL = "case-reminders"
    private const val PREFS = "reminders"
    private const val KEY = "codes"

    fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val ch = NotificationChannel(CHANNEL, "یادآوری پرونده‌ها", NotificationManager.IMPORTANCE_HIGH)
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
    }

    fun canScheduleExact(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 31 || ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    private fun pi(ctx: Context, code: Int, extras: Intent?, create: Boolean): PendingIntent? {
        val i = (extras ?: Intent()).setClass(ctx, ReminderReceiver::class.java)
        val flags = PendingIntent.FLAG_IMMUTABLE or (if (create) PendingIntent.FLAG_UPDATE_CURRENT else PendingIntent.FLAG_NO_CREATE)
        return PendingIntent.getBroadcast(ctx, code, i, flags)
    }

    suspend fun rescheduleAll(ctx: Context) = withContext(Dispatchers.IO) {
        val app = ctx.applicationContext
        val am = app.getSystemService(AlarmManager::class.java)
        val prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getStringSet(KEY, emptySet())!!.forEach { c ->
            pi(app, c.toInt(), null, false)?.let { am.cancel(it); it.cancel() }
        }
        val dao = WorkspaceDatabase.get(app).dao()
        val now = System.currentTimeMillis()
        val rules = dao.rulesOnce().groupBy { it.ownerType to it.ownerId }
        val codes = HashSet<String>()
        val exact = canScheduleExact(app)

        fun schedule(type: String, id: String, title: String, at: Long, label: String) {
            rules[type to id]?.forEach { r ->
                val t = at - r.minutesBefore * 60_000L
                if (t <= now) return@forEach
                val code = r.id.hashCode()
                val extras = Intent().putExtra("title", title).putExtra("text", label + " — " + J.format(at, true)).putExtra("code", code)
                val p = pi(app, code, extras, true)!!
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p)
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p)
                codes += code.toString()
            }
        }
        dao.appointmentsOnce().forEach { a -> a.startsAtMillis?.let { schedule("appointment", a.id, a.title, it, "جلسه") } }
        dao.tasksOnce().filter { !it.isComplete }.forEach { t ->
            t.dueAt?.let { schedule("task", t.id, t.title, it, if (t.kind == "deadline") "موعد قانونی" else "کار") }
        }
        dao.installmentsOnce().filter { it.paidAtMillis == null }.forEach { s ->
            schedule("installment", s.id, s.title, s.dueAtMillis, "قسط حق‌الوکاله")
        }
        prefs.edit().putStringSet(KEY, codes).apply()
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return
        Reminders.ensureChannel(ctx)
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        // محتوای محرمانه روی صفحه‌ی قفل نمایش داده نمی‌شود
        val public = NotificationCompat.Builder(ctx, Reminders.CHANNEL).setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("یادآوری پرونده").build()
        val n = NotificationCompat.Builder(ctx, Reminders.CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(intent.getStringExtra("title") ?: "یادآوری")
            .setContentText(intent.getStringExtra("text") ?: "")
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(public)
            .setContentIntent(open).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).build()
        try { NotificationManagerCompat.from(ctx).notify(intent.getIntExtra("code", 0), n) } catch (_: SecurityException) { }
    }
}

class ReminderBootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try { Reminders.rescheduleAll(ctx) } finally { pending.finish() }
        }
    }
}
