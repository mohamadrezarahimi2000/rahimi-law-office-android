package ir.dastyar.vokala.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import ir.dastyar.vokala.AppViewModel
import ir.dastyar.vokala.BuildConfig
import ir.dastyar.vokala.ItemDraft
import ir.dastyar.vokala.R
import ir.dastyar.vokala.core.*
import ir.dastyar.vokala.data.WorkspaceFinanceEntry
import ir.dastyar.vokala.util.J
import java.time.ZoneId
import kotlinx.coroutines.flow.StateFlow

// ───────── تقویم یکپارچه ─────────
private data class Ev(val type: String, val id: String, val caseId: String?, val title: String, val at: Long, val done: Boolean)

@Composable
fun CalendarScreen(vm: AppViewModel) {
    val appts by vm.appts.collectAsState(); val tasks by vm.tasks.collectAsState()
    val inst by vm.installments.collectAsState(); val rules by vm.rules.collectAsState(); val cases by vm.cases.collectAsState()
    val events = remember(appts, tasks, inst) {
        appts.mapNotNull { a -> a.startsAtMillis?.let { Ev("appointment", a.id, a.caseId, a.title, it, false) } } +
            tasks.mapNotNull { t -> t.dueAt?.let { Ev(t.kind, t.id, t.caseId, t.title, it, t.isComplete) } } +
            inst.map { Ev("installment", it.id, it.caseId, it.title, it.dueAtMillis, it.paidAtMillis != null) }
    }.sortedBy { it.at }
    val now = System.currentTimeMillis()
    val today = J.startOfDay(now); val tomorrow = today + 86_400_000L
    val p = J.parts(now)
    var y by rememberSaveable { mutableIntStateOf(p.y) }; var m by rememberSaveable { mutableIntStateOf(p.m) }
    var filter by rememberSaveable { mutableStateOf("ماه") }
    var selDay by rememberSaveable { mutableStateOf<Long?>(null) }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    var menu by remember { mutableStateOf(false) }

    val shown = when (filter) {
        "امروز" -> events.filter { it.at in today until tomorrow }
        "آینده" -> events.filter { it.at >= tomorrow }
        "عقب‌افتاده" -> events.filter { it.at < today && !it.done }
        else -> {
            val s = J.millis(y, m, 1); val e = J.millis(y, m, J.daysInMonth(y, m)) + 86_400_000L
            events.filter { it.at in s until e && (selDay == null || J.startOfDay(it.at) == selDay) }
        }
    }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), contentPadding = PaddingValues(top = 8.dp, bottom = 80.dp)) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("ماه", "امروز", "آینده", "عقب‌افتاده").forEach { f ->
                        FilterChip(filter == f, { filter = f }, { Text(if (f == "عقب‌افتاده") "عقب‌افتاده (${J.fa(events.count { it.at < today && !it.done })})" else f) })
                    }
                }
            }
            if (filter == "ماه") {
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        OutlinedButton(onClick = { if (m == 12) { m = 1; y++ } else m++; selDay = null }) { Text("ماه بعد") }
                        Text("${J.MONTHS[m - 1]} ${J.fa(y)}", fontWeight = FontWeight.Bold)
                        OutlinedButton(onClick = { if (m == 1) { m = 12; y-- } else m--; selDay = null }) { Text("ماه قبل") }
                    }
                }
                item {
                    val lead = J.weekdayIndex(y, m, 1); val n = J.daysInMonth(y, m)
                    Column {
                        Row(Modifier.fillMaxWidth()) { J.WEEKDAYS.forEach { Text(it, Modifier.weight(1f), textAlign = TextAlign.Center, fontWeight = FontWeight.Bold) } }
                        val cells = lead + n; val rows = (cells + 6) / 7
                        for (r in 0 until rows) Row(Modifier.fillMaxWidth()) {
                            for (c in 0 until 7) {
                                val d = r * 7 + c - lead + 1
                                if (d < 1 || d > n) Spacer(Modifier.weight(1f).height(44.dp)) else {
                                    val ms = J.millis(y, m, d); val cnt = events.count { J.startOfDay(it.at) == ms }
                                    val sel = selDay == ms; val isToday = ms == today
                                    Box(Modifier.weight(1f).height(44.dp).padding(2.dp)
                                        .background(if (sel) MaterialTheme.colorScheme.primaryContainer else if (isToday) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surface)
                                        .clickable { selDay = if (sel) null else ms }, contentAlignment = Alignment.Center) {
                                        Text(J.fa(d) + if (cnt > 0) "\n• ${J.fa(cnt)}" else "", textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (shown.isEmpty()) item { Text("رویدادی برای نمایش نیست.", Modifier.padding(16.dp)) }
            items(shown, key = { it.type + it.id }) { e ->
                val label = when (e.type) { "appointment" -> "جلسه"; "deadline" -> "موعد قانونی"; "installment" -> "قسط"; else -> "کار" }
                val overdue = e.at < now && !e.done
                Card(Modifier.fillMaxWidth().clickable {
                    dlg = when (e.type) {
                        "appointment" -> appts.find { it.id == e.id }?.let { apptDlg(it, rules) }
                        "installment" -> inst.find { it.id == e.id }?.let { instDlg(it, rules) }
                        else -> tasks.find { it.id == e.id }?.let { taskDlg(it, rules) }
                    }
                }) {
                    Column(Modifier.padding(12.dp)) {
                        Text("$label: ${e.title}", fontWeight = FontWeight.Bold, color = if (overdue) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface)
                        Text(J.format(e.at, e.type != "installment") + (cases.find { it.id == e.caseId }?.let { " • ${it.title}" } ?: "") + if (e.done) " • انجام‌شده" else if (overdue) " • عقب‌افتاده" else "",
                            style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        Box(Modifier.align(Alignment.BottomEnd).padding(16.dp)) {
            FloatingActionButton(onClick = { menu = true }) { Icon(Icons.Default.Add, "رویداد جدید") }
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                listOf("appointment" to "جلسه", "deadline" to "موعد قانونی", "task" to "کار", "installment" to "قسط حق‌الوکاله").forEach { (k, l) ->
                    DropdownMenuItem(text = { Text(l) }, onClick = { menu = false; dlg = Dlg(k, ItemDraft(whenMillis = selDay?.plus(9 * 3_600_000L))) })
                }
            }
        }
    }
    ItemHost(vm, dlg, false) { dlg = null }
}

// ───────── کارهای در حال انجام + یادداشت‌های عمومی ─────────
@Composable
fun TasksScreen(vm: AppViewModel) {
    val tasks by vm.tasks.collectAsState(); val rules by vm.rules.collectAsState(); val cases by vm.cases.collectAsState()
    val notes by vm.notes.collectAsState()
    var f by rememberSaveable { mutableStateOf("باز") }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    var note by remember { mutableStateOf<ir.dastyar.vokala.data.WorkspaceNote?>(null) }
    var newNote by remember { mutableStateOf(false) }
    val list = tasks.filter { it.kind == "task" && (f == "همه" || (f == "باز") == !it.isComplete) }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), contentPadding = PaddingValues(top = 8.dp, bottom = 80.dp)) {
            item { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf("باز", "انجام‌شده", "همه", "یادداشت‌ها").forEach { FilterChip(f == it, { f = it }, { Text(it) }) } } }
            if (f == "یادداشت‌ها") {
                val general = notes.filter { it.caseId == null }
                if (general.isEmpty()) item { Text("یادداشت عمومی ثبت نشده است.") }
                items(general, key = { it.id }) { n -> Card(Modifier.fillMaxWidth().clickable { note = n }) { Column(Modifier.padding(12.dp)) { Text(n.title, fontWeight = FontWeight.Bold); Text(n.body, maxLines = 3, style = MaterialTheme.typography.bodySmall) } } }
            } else {
                if (list.isEmpty()) item { Text("کاری برای نمایش نیست.") }
                items(list, key = { it.id }) { t ->
                    Row(Modifier.fillMaxWidth().clickable { dlg = taskDlg(t, rules) }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(t.isComplete, { vm.toggleTask(t) })
                        Column { Text(t.title, fontWeight = FontWeight.Bold)
                            Text((t.dueAt?.let { J.format(it, true) } ?: "بدون تاریخ") + (cases.find { it.id == t.caseId }?.let { " • ${it.title}" } ?: ""), style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
        }
        FloatingActionButton(onClick = { if (f == "یادداشت‌ها") newNote = true else dlg = Dlg("task", ItemDraft()) }, modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp)) { Icon(Icons.Default.Add, "افزودن") }
    }
    ItemHost(vm, dlg, false) { dlg = null }
    if (newNote || note != null) NoteDialog(vm, note, null) { newNote = false; note = null }
}

// ───────── امور مالی ─────────
@Composable
fun FinanceScreen(vm: AppViewModel) {
    val fin by vm.finance.collectAsState(); val cases by vm.cases.collectAsState(); val inst by vm.installments.collectAsState()
    var dlg by remember { mutableStateOf<WorkspaceFinanceEntry?>(null) }
    var creating by remember { mutableStateOf(false) }
    val rec = fin.filter { it.direction == "in" }.sumOf { it.amountToman }
    val out = fin.filter { it.direction == "out" }.sumOf { it.amountToman }
    val now = System.currentTimeMillis()
    val dueTotal = inst.filter { it.paidAtMillis == null }.sumOf { it.amountToman }
    val overdueTotal = inst.filter { it.paidAtMillis == null && it.dueAtMillis < now }.sumOf { it.amountToman }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), contentPadding = PaddingValues(top = 8.dp, bottom = 80.dp)) {
            item {
                Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("خلاصه‌ی مالی", fontWeight = FontWeight.Bold)
                    Text("کل دریافتی: ${J.money(rec)}"); Text("کل پرداختی: ${J.money(out)}"); Text("خالص: ${J.money(rec - out)}")
                    Text("اقساط پرداخت‌نشده: ${J.money(dueTotal)}"); Text("اقساط معوق: ${J.money(overdueTotal)}", color = if (overdueTotal > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface)
                } }
            }
            val withFee = cases.filter { it.feeTotalToman > 0 }
            if (withFee.isNotEmpty()) item { Text("مانده‌ی حق‌الوکاله به تفکیک پرونده", fontWeight = FontWeight.Bold) }
            items(withFee, key = { "f" + it.id }) { c ->
                val r = fin.filter { it.caseId == c.id && it.direction == "in" }.sumOf { it.amountToman }
                Text("${c.title}: مانده ${J.money(c.feeTotalToman - r)} از ${J.money(c.feeTotalToman)}", style = MaterialTheme.typography.bodyMedium)
            }
            item { Text("تراکنش‌ها", fontWeight = FontWeight.Bold) }
            if (fin.isEmpty()) item { Text("تراکنشی ثبت نشده است.") }
            items(fin, key = { it.id }) { e ->
                Row(Modifier.fillMaxWidth().clickable { dlg = e }.padding(vertical = 4.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(e.title, fontWeight = FontWeight.Bold)
                        Text(J.format(e.recordedAtMillis.takeIf { it > 0 } ?: e.createdAt) + (cases.find { it.id == e.caseId }?.let { " • ${it.title}" } ?: ""), style = MaterialTheme.typography.bodySmall)
                    }
                    Text((if (e.direction == "in") "+ " else "− ") + J.money(e.amountToman))
                }
            }
        }
        FloatingActionButton(onClick = { creating = true }, modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp)) { Icon(Icons.Default.Add, "تراکنش جدید") }
    }
    if (creating || dlg != null) FinanceDialog(vm, dlg, null) { creating = false; dlg = null }
}

// ───────── معرفی ─────────
@Composable
fun IntroScreen() {
    val ctx = LocalContext.current
    val text = remember { ctx.resources.openRawResource(R.raw.intro_fa).bufferedReader(Charsets.UTF_8).use { it.readText() } }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(text, style = MaterialTheme.typography.bodyLarge, lineHeight = MaterialTheme.typography.bodyLarge.lineHeight * 1.3f)
        Button(onClick = {
            try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.BAZAAR_PAGE_URL)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (e: ActivityNotFoundException) { Toast.makeText(ctx, "مرورگر یا برنامه‌ای برای باز کردن این پیوند نصب نیست.", Toast.LENGTH_LONG).show() }
        }, modifier = Modifier.fillMaxWidth()) { Text("ثبت نظر در کافه‌بازار") }
    }
}

// ───────── اشتراک ─────────
@Composable
fun SubscriptionScreen(billing: Billing) {
    val st by billing.state.collectAsState()
    var msg by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { billing.refresh() }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("مدیریت اشتراک", style = MaterialTheme.typography.titleLarge)
        Card(Modifier.fillMaxWidth()) {
            Text(when (val s = st) {
                SubState.Unknown -> "وضعیت اشتراک هنوز بررسی نشده است."
                SubState.Checking -> "در حال بررسی اشتراک در حساب بازار…"
                is SubState.Active -> "اشتراک فعال شناسایی شد: ${s.label}"
                SubState.None -> "اشتراک یا خرید دائمی فعالی برای حساب بازار شناسایی نشد."
                is SubState.Error -> s.msg
                SubState.NotConfigured -> "پرداخت هنوز پیکربندی نشده است (کلید RSA و شناسه‌ی محصول‌ها هنگام ساخت داده نشده)."
            }, Modifier.padding(12.dp))
        }
        Plan.entries.forEach { p ->
            OutlinedCard(Modifier.fillMaxWidth()) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(p.label, fontWeight = FontWeight.Bold); Text(p.price) }
                    Button(onClick = { billing.buy(p) { msg = it } }, enabled = billing.configured) { Text("خرید") }
                }
            }
        }
        OutlinedButton(onClick = { billing.refresh() }, modifier = Modifier.fillMaxWidth()) { Text("بازیابی و بررسی اشتراک‌های خریداری‌شده") }
        msg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Text("پرداخت فقط از طریق کافه‌بازار انجام می‌شود و وضعیت اشتراک از حساب بازار شما خوانده می‌شود.", style = MaterialTheme.typography.bodySmall)
    }
}

// ───────── تنظیمات: قفل، پشتیبان، یادآوری ─────────
@Composable
fun SettingsScreen(lock: AppLock, onRestored: () -> Unit) {
    val ctx = LocalContext.current
    var lockOn by remember { mutableStateOf(lock.enabled) }
    var info by remember { mutableStateOf<String?>(null) }
    var pass by remember { mutableStateOf("") }
    var pending by remember { mutableStateOf<String?>(null) }   // export | restore
    val create = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { u: Uri? ->
        if (u != null) Thread {
            info = try { ctx.contentResolver.openOutputStream(u)!!.use { Backup.export(ctx, it, pass.toCharArray()) }; "پشتیبان رمزنگاری‌شده ذخیره شد." } catch (e: Exception) { "پشتیبان‌گیری ناموفق بود." }
        }.start()
    }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u: Uri? ->
        if (u != null) Thread {
            val ok = try { ctx.contentResolver.openInputStream(u)!!.use { Backup.restore(ctx, it, pass.toCharArray()) } } catch (e: Exception) { false }
            if (ok) onRestored() else info = "بازیابی ناموفق بود: گذرواژه یا فایل نامعتبر است. اطلاعات فعلی دست‌نخورده ماند."
        }.start()
    }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("تنظیمات و امنیت", style = MaterialTheme.typography.titleLarge)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Text("قفل برنامه", fontWeight = FontWeight.Bold); Text("با قفل صفحه‌ی گوشی (الگو، رمز یا اثرانگشت)", style = MaterialTheme.typography.bodySmall) }
            Switch(lockOn, { want ->
                if (want && !lock.available) info = "ابتدا در تنظیمات گوشی یک قفل صفحه (الگو/رمز/اثرانگشت) تعریف کنید."
                else { lock.enabled = want; lockOn = want }
            })
        }
        HorizontalDivider()
        Text("پشتیبان‌گیری و بازیابی", fontWeight = FontWeight.Bold)
        Text("فایل پشتیبان با گذرواژه‌ی شما رمزنگاری می‌شود و هیچ‌جا ارسال نمی‌شود. گذرواژه‌ی فراموش‌شده قابل بازیابی نیست.", style = MaterialTheme.typography.bodySmall)
        PField(pass, { pass = it }, "گذرواژه‌ی پشتیبان (حداقل ۸ نویسه)")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { if (pass.length < 8) info = "گذرواژه باید حداقل ۸ نویسه باشد." else create.launch("dastyar-backup.dvb") }) { Text("ساخت پشتیبان") }
            OutlinedButton(onClick = { if (pass.length < 8) info = "گذرواژه را وارد کنید." else pending = "restore" }) { Text("بازیابی") }
        }
        HorizontalDivider()
        Text("یادآوری‌ها", fontWeight = FontWeight.Bold)
        if (!Reminders.canScheduleExact(ctx)) {
            Text("برای دقیق‌بودن زمان اعلان‌ها، مجوز «هشدار و یادآور دقیق» لازم است.", style = MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick = { if (android.os.Build.VERSION.SDK_INT >= 31) ctx.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + ctx.packageName))) }) { Text("باز کردن تنظیمات") }
        } else Text("مجوز زمان‌بندی دقیق فعال است.", style = MaterialTheme.typography.bodySmall)
        info?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
    }
    if (pending == "restore") AlertDialog(onDismissRequest = { pending = null },
        text = { Text("با بازیابی، اطلاعات فعلی برنامه با محتوای فایل پشتیبان جایگزین می‌شود. ادامه می‌دهید؟") },
        confirmButton = { TextButton(onClick = { pending = null; open.launch(arrayOf("*/*")) }) { Text("ادامه") } },
        dismissButton = { TextButton(onClick = { pending = null }) { Text("انصراف") } })
}
