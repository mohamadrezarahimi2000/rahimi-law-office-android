package ir.dastyar.vokala.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import ir.dastyar.vokala.ItemDraft
import ir.dastyar.vokala.data.WorkspaceCase
import ir.dastyar.vokala.util.J

val CATEGORIES = listOf("ابلاغیه", "دادخواست", "لایحه", "شکواییه", "رأی و قرار", "مدارک هویتی", "قرارداد", "اسناد مالی", "سایر")
val STATUSES = listOf("در جریان", "در انتظار ابلاغ", "تجدیدنظر", "اجرای حکم", "مختومه")
val REMINDER_OPTIONS = listOf(0 to "در لحظه", 30 to "۳۰ دقیقه قبل", 60 to "۱ ساعت قبل", 180 to "۳ ساعت قبل", 1440 to "۱ روز قبل", 2880 to "۲ روز قبل", 10080 to "۱ هفته قبل")

@Composable
fun PField(
    value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier.fillMaxWidth(),
    singleLine: Boolean = true, keyboard: KeyboardType = KeyboardType.Text, support: String? = null,
) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, singleLine = singleLine, modifier = modifier,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard),
        supportingText = if (support != null) { { Text(support) } } else null,
    )
}

/** فقط ارقام پذیرفته می‌شود؛ قالب‌های نامعتبر وارد نمی‌شوند. */
@Composable
fun MoneyField(value: String, onChange: (String) -> Unit, label: String) {
    val v = J.norm(value).filter { it.isDigit() }
    PField(v, { onChange(J.norm(it).filter { c -> c.isDigit() }) }, label, keyboard = KeyboardType.Number,
        support = if (v.isNotEmpty()) J.money(v.toLongOrNull() ?: 0) else "به تومان")
}

@Composable
fun DropdownField(label: String, value: String, options: List<String>, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) { Text("$label: $value") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { o -> DropdownMenuItem(text = { Text(o) }, onClick = { onSelect(o); open = false }) }
        }
    }
}

@Composable
fun DateField(label: String, millis: Long?, withTime: Boolean, onChange: (Long?) -> Unit, clearable: Boolean = false) {
    var show by remember { mutableStateOf(false) }
    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        OutlinedButton(onClick = { show = true }, modifier = Modifier.weight(1f)) {
            Text("$label: " + (millis?.let { J.format(it, withTime) } ?: "انتخاب از تقویم شمسی"))
        }
        if (clearable && millis != null) IconButton(onClick = { onChange(null) }) { Icon(Icons.Default.Close, "پاک کردن") }
    }
    if (show) JalaliPicker(millis, withTime, { show = false }) { onChange(it); show = false }
}

@Composable
fun JalaliPicker(initial: Long?, withTime: Boolean, onDismiss: () -> Unit, onOk: (Long) -> Unit) {
    val p = J.parts(initial ?: System.currentTimeMillis())
    var y by remember { mutableIntStateOf(p.y) }
    var m by remember { mutableIntStateOf(p.m) }
    var d by remember { mutableIntStateOf(p.d) }
    var h by remember { mutableIntStateOf(if (initial == null) 9 else p.h) }
    var mi by remember { mutableIntStateOf(if (initial == null) 0 else p.min) }
    fun clamp() { d = minOf(d, J.daysInMonth(y, m)) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("انتخاب تاریخ شمسی") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick = { if (y > 1300) { y--; clamp() } }) { Text("−") }
                    Text("سال " + J.fa(y))
                    OutlinedButton(onClick = { if (y < 1500) { y++; clamp() } }) { Text("+") }
                }
                DropdownField("ماه", J.MONTHS[m - 1], J.MONTHS) { m = J.MONTHS.indexOf(it) + 1; clamp() }
                val days = (1..J.daysInMonth(y, m)).map { J.fa(it) }
                DropdownField("روز", J.fa(d), days) { d = days.indexOf(it) + 1 }
                if (withTime) {
                    DropdownField("ساعت", J.fa("%02d".format(h)), (0..23).map { J.fa("%02d".format(it)) }) { h = it.let { s -> (0..23).first { n -> J.fa("%02d".format(n)) == s } } }
                    DropdownField("دقیقه", J.fa("%02d".format(mi)), (0..55 step 5).map { J.fa("%02d".format(it)) }) { mi = it.let { s -> (0..55 step 5).first { n -> J.fa("%02d".format(n)) == s } } }
                }
            }
        },
        confirmButton = { TextButton(onClick = { if (J.isValid(y, m, d)) onOk(J.millis(y, m, d, if (withTime) h else 9, if (withTime) mi else 0)) }) { Text("تأیید") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("انصراف") } },
    )
}

@Composable
fun ReminderPicker(selected: Set<Int>, onChange: (Set<Int>) -> Unit) {
    Column {
        Text("یادآوری‌ها (می‌توانید چند مورد انتخاب کنید)", style = MaterialTheme.typography.labelMedium)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            REMINDER_OPTIONS.forEach { (min, label) ->
                FilterChip(selected = min in selected, onClick = { onChange(if (min in selected) selected - min else selected + min) }, label = { Text(label) })
            }
        }
    }
}

@Composable
fun ConfirmDialog(text: String, onYes: () -> Unit, onNo: () -> Unit) {
    AlertDialog(onDismissRequest = onNo, text = { Text(text) },
        confirmButton = { TextButton(onClick = onYes) { Text("بله، حذف شود") } },
        dismissButton = { TextButton(onClick = onNo) { Text("انصراف") } })
}

/** فرم عمومی: kind = appointment | deadline | task | installment */
@Composable
fun ItemDialog(
    kind: String, initial: ItemDraft, cases: List<WorkspaceCase>, lockCase: Boolean,
    onSave: (ItemDraft) -> Unit, onDelete: (() -> Unit)?, onDismiss: () -> Unit,
) {
    var d by remember { mutableStateOf(initial) }
    var err by remember { mutableStateOf<String?>(null) }
    var askDelete by remember { mutableStateOf(false) }
    val heading = when (kind) { "appointment" -> "جلسه رسیدگی / ملاقات"; "deadline" -> "موعد قانونی"; "installment" -> "قسط حق‌الوکاله"; else -> "کار در حال انجام" }
    val dateRequired = kind != "task"
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(heading) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                PField(d.title, { d = d.copy(title = it) }, "عنوان")
                DateField(if (kind == "deadline") "تاریخ سررسید (ثبت و کنترل با وکیل)" else "تاریخ", d.whenMillis, kind != "installment",
                    { d = d.copy(whenMillis = it) }, clearable = !dateRequired)
                if (kind == "installment") MoneyField(d.amount, { d = d.copy(amount = it) }, "مبلغ قسط")
                if (kind == "appointment") {
                    PField(d.extra, { d = d.copy(extra = it) }, "محل جلسه / مرجع قضایی")
                    PField(d.details, { d = d.copy(details = it) }, "توضیحات", singleLine = false)
                }
                if (!lockCase) {
                    DropdownField("پرونده", cases.find { it.id == d.caseId }?.title ?: "بدون پرونده", listOf("بدون پرونده") + cases.map { it.title }) { s ->
                        d = d.copy(caseId = cases.firstOrNull { it.title == s }?.id)
                    }
                }
                ReminderPicker(d.reminders) { d = d.copy(reminders = it) }
                err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                err = when {
                    d.title.isBlank() -> "عنوان را وارد کنید."
                    dateRequired && d.whenMillis == null -> "تاریخ را از تقویم انتخاب کنید."
                    kind == "installment" && (J.norm(d.amount).toLongOrNull() ?: 0L) <= 0L -> "مبلغ قسط را وارد کنید."
                    kind == "installment" && d.caseId == null -> "قسط باید به یک پرونده وصل باشد."
                    d.reminders.isNotEmpty() && d.whenMillis == null -> "برای یادآوری، تاریخ لازم است."
                    else -> null
                }
                if (err == null) onSave(d)
            }) { Text("ذخیره") }
        },
        dismissButton = {
            Row {
                if (onDelete != null) TextButton(onClick = { askDelete = true }) { Text("حذف", color = MaterialTheme.colorScheme.error) }
                TextButton(onClick = onDismiss) { Text("انصراف") }
            }
        },
    )
    if (askDelete) ConfirmDialog("این مورد و یادآوری‌هایش حذف شود؟", { askDelete = false; onDelete?.invoke() }, { askDelete = false })
}
