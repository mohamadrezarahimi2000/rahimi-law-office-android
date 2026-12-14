package ir.dastyar.vokala.ui

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import ir.dastyar.vokala.AppViewModel
import ir.dastyar.vokala.ItemDraft
import ir.dastyar.vokala.core.FileStore
import ir.dastyar.vokala.data.*
import ir.dastyar.vokala.util.J
import java.util.UUID

// ───────── ابزارهای مشترک پیش‌نویس ─────────
class Dlg(val kind: String, val draft: ItemDraft)

private fun ruleSet(rules: List<ReminderRule>, type: String, id: String) =
    rules.filter { it.ownerType == type && it.ownerId == id }.map { it.minutesBefore }.toSet()

fun apptDlg(a: WorkspaceAppointment, r: List<ReminderRule>) =
    Dlg("appointment", ItemDraft(a.id, a.title, a.startsAtMillis, a.location, a.details, "", a.caseId, ruleSet(r, "appointment", a.id)))
fun taskDlg(t: WorkspaceTask, r: List<ReminderRule>) =
    Dlg(t.kind, ItemDraft(t.id, t.title, t.dueAt, "", "", "", t.caseId, ruleSet(r, "task", t.id)))
fun instDlg(s: Installment, r: List<ReminderRule>) =
    Dlg("installment", ItemDraft(s.id, s.title, s.dueAtMillis, "", "", s.amountToman.toString(), s.caseId, ruleSet(r, "installment", s.id)))

@Composable
fun ItemHost(vm: AppViewModel, dlg: Dlg?, lockCase: Boolean, onClose: () -> Unit) {
    if (dlg == null) return
    val cases by vm.cases.collectAsState()
    ItemDialog(
        dlg.kind, dlg.draft, cases, lockCase,
        onSave = { vm.saveItem(dlg.kind, it); onClose() },
        onDelete = dlg.draft.id?.let { id ->
            {
                when (dlg.kind) { "appointment" -> vm.deleteAppointment(id); "installment" -> vm.deleteInstallment(id); else -> vm.deleteTask(id) }
                onClose()
            }
        },
        onDismiss = onClose,
    )
}

// ───────── فهرست پرونده‌ها و جست‌وجو ─────────
@Composable
fun CasesScreen(vm: AppViewModel, onOpen: (String) -> Unit) {
    val cases by vm.cases.collectAsState()
    val docs by vm.docs.collectAsState()
    val tasks by vm.tasks.collectAsState()
    var q by remember { mutableStateOf("") }
    var form by remember { mutableStateOf<WorkspaceCase?>(null) }
    var creating by remember { mutableStateOf(false) }
    val nq = J.norm(q).trim()
    val list = cases.filter { c ->
        nq.isEmpty() || listOf(c.clientName, c.caseNumber, c.branchArchiveNumber, c.officeArchiveNumber, c.title)
            .any { J.norm(it).contains(nq, ignoreCase = true) }
    }
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 16.dp)) {
            PField(q, { q = it }, "جست‌وجو: نام موکل، شماره پرونده، بایگانی شعبه یا دفتر", Modifier.fillMaxWidth().padding(top = 8.dp))
            if (list.isEmpty()) Text(if (cases.isEmpty()) "هنوز پرونده‌ای ثبت نشده است. با دکمه‌ی + شروع کنید." else "نتیجه‌ای پیدا نشد.", Modifier.padding(24.dp))
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(vertical = 12.dp)) {
                items(list, key = { it.id }) { c ->
                    Card(Modifier.fillMaxWidth().clickable { onOpen(c.id) }) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(c.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text("موکل: ${c.clientName}")
                            if (c.caseNumber.isNotBlank()) Text("شماره پرونده: ${J.fa(c.caseNumber)}")
                            Text("بایگانی شعبه: ${c.branchArchiveNumber.ifBlank { "—" }.let { J.fa(it) }}", style = MaterialTheme.typography.bodySmall)
                            Text("بایگانی دفتر: ${c.officeArchiveNumber.ifBlank { "—" }.let { J.fa(it) }}", style = MaterialTheme.typography.bodySmall)
                            Text("وضعیت: ${c.status}  •  مستندات: ${J.fa(docs.count { it.caseId == c.id })}  •  کارهای باز: ${J.fa(tasks.count { it.caseId == c.id && !it.isComplete })}",
                                style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                item { Spacer(Modifier.height(72.dp)) }
            }
        }
        FloatingActionButton(onClick = { creating = true }, modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp)) { Icon(Icons.Default.Add, "پرونده‌ی جدید") }
    }
    if (creating || form != null) CaseForm(form, { creating = false; form = null }) { vm.saveCase(it); creating = false; form = null }
}

@Composable
fun CaseForm(existing: WorkspaceCase?, onDismiss: () -> Unit, onSave: (WorkspaceCase) -> Unit) {
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var client by remember { mutableStateOf(existing?.clientName ?: "") }
    var opp by remember { mutableStateOf(existing?.opponent ?: "") }
    var number by remember { mutableStateOf(existing?.caseNumber ?: "") }
    var branchArc by remember { mutableStateOf(existing?.branchArchiveNumber ?: "") }
    var officeArc by remember { mutableStateOf(existing?.officeArchiveNumber ?: "") }
    var auth by remember { mutableStateOf(existing?.authority ?: "") }
    var branch by remember { mutableStateOf(existing?.branch ?: "") }
    var status by remember { mutableStateOf(existing?.status ?: STATUSES.first()) }
    var reg by remember { mutableStateOf(existing?.createdAt ?: System.currentTimeMillis()) }
    var details by remember { mutableStateOf(existing?.details ?: "") }
    var fee by remember { mutableStateOf(existing?.feeTotalToman?.takeIf { it > 0 }?.toString() ?: "") }
    var err by remember { mutableStateOf<String?>(null) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (existing == null) "پرونده‌ی جدید" else "ویرایش پرونده", style = MaterialTheme.typography.titleLarge)
                PField(title, { title = J.norm(it) }, "عنوان یا موضوع پرونده *")
                PField(client, { client = J.norm(it) }, "نام موکل *")
                PField(opp, { opp = J.norm(it) }, "طرف مقابل")
                PField(number, { number = J.norm(it) }, "شماره پرونده")
                PField(branchArc, { branchArc = J.norm(it) }, "شماره بایگانی شعبه")
                PField(officeArc, { officeArc = J.norm(it) }, "شماره بایگانی دفتر وکیل")
                PField(auth, { auth = J.norm(it) }, "مرجع قضایی یا اداری")
                PField(branch, { branch = J.norm(it) }, "شعبه رسیدگی‌کننده")
                DropdownField("وضعیت پرونده", status, (STATUSES + status).distinct()) { status = it }
                DateField("تاریخ ثبت", reg, false, { reg = it ?: reg })
                MoneyField(fee, { fee = it }, "مبلغ کل حق‌الوکاله (قرارداد)")
                PField(details, { details = J.norm(it) }, "توضیحات", singleLine = false)
                err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = {
                        if (title.isBlank() || client.isBlank()) { err = "عنوان پرونده و نام موکل الزامی است."; return@Button }
                        val now = System.currentTimeMillis()
                        onSave(WorkspaceCase(existing?.id ?: UUID.randomUUID().toString(), title.trim(), client.trim(), number.trim(), status,
                            details.trim(), reg, now, branchArc.trim(), officeArc.trim(), opp.trim(), auth.trim(), branch.trim(),
                            J.norm(fee).toLongOrNull() ?: 0L))
                    }) { Text("ذخیره") }
                    OutlinedButton(onClick = onDismiss) { Text("انصراف") }
                }
            }
        }
    }
}

// ───────── فضای کاری اختصاصی پرونده ─────────
private val TABS = listOf("اطلاعات", "مستندات", "کارها", "مواعد قانونی", "جلسات", "مالی", "اقساط", "یادداشت‌ها")

@Composable
fun CaseWorkspace(vm: AppViewModel, caseId: String, onBack: () -> Unit) {
    val cases by vm.cases.collectAsState()
    val c = cases.find { it.id == caseId }
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var askDelete by remember { mutableStateOf(false) }
    var edit by remember { mutableStateOf(false) }
    if (c == null) { LaunchedEffect(Unit) { onBack() }; return }
    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "بازگشت") }
            Column(Modifier.weight(1f)) {
                Text(c.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text("موکل: ${c.clientName}", style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = { edit = true }) { Text("ویرایش") }
            TextButton(onClick = { askDelete = true }) { Text("حذف", color = MaterialTheme.colorScheme.error) }
        }
        ScrollableTabRow(selectedTabIndex = tab, edgePadding = 8.dp) {
            TABS.forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t) }) }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (tab) {
                0 -> InfoTab(c)
                1 -> DocsTab(vm, c)
                2 -> TasksTab(vm, c, "task")
                3 -> TasksTab(vm, c, "deadline")
                4 -> ApptTab(vm, c)
                5 -> FinanceTab(vm, c)
                6 -> InstallTab(vm, c)
                else -> NotesTab(vm, c)
            }
        }
    }
    if (edit) CaseForm(c, { edit = false }) { vm.saveCase(it); edit = false }
    if (askDelete) ConfirmDialog("پرونده با همه‌ی مستندات، کارها، مواعد، جلسات، اقساط، تراکنش‌ها و یادداشت‌هایش برای همیشه حذف شود؟",
        { askDelete = false; vm.deleteCase(c.id); onBack() }, { askDelete = false })
}

@Composable
private fun InfoTab(c: WorkspaceCase) {
    fun v(s: String) = s.ifBlank { "—" }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(
            "موکل" to c.clientName, "طرف مقابل" to v(c.opponent), "شماره پرونده" to J.fa(v(c.caseNumber)),
            "شماره بایگانی شعبه" to J.fa(v(c.branchArchiveNumber)), "شماره بایگانی دفتر وکیل" to J.fa(v(c.officeArchiveNumber)),
            "مرجع قضایی/اداری" to v(c.authority), "شعبه رسیدگی‌کننده" to v(c.branch), "وضعیت" to c.status,
            "تاریخ ثبت" to J.formatLong(c.createdAt), "حق‌الوکاله (قرارداد)" to if (c.feeTotalToman > 0) J.money(c.feeTotalToman) else "—",
            "توضیحات" to v(c.details),
        ).forEach { (k, x) -> Text("$k: $x") }
    }
}

@Composable
private fun DocsTab(vm: AppViewModel, c: WorkspaceCase) {
    val ctx = LocalContext.current
    val all by vm.docs.collectAsState()
    val docs = all.filter { it.caseId == c.id }
    var cat by remember { mutableStateOf(CATEGORIES.first()) }
    var link by remember { mutableStateOf(false) }
    var editDoc by remember { mutableStateOf<WorkspaceCaseDocument?>(null) }
    var delDoc by remember { mutableStateOf<WorkspaceCaseDocument?>(null) }
    var reattachFor by remember { mutableStateOf<WorkspaceCaseDocument?>(null) }
    var msg by remember { mutableStateOf<String?>(null) }

    val pickFiles = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { if (it.isNotEmpty()) vm.addDocuments(c.id, it, cat) }
    val pickMedia = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { if (it.isNotEmpty()) vm.addDocuments(c.id, it, cat) }
    val pickOne = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u: Uri? -> val d = reattachFor; if (u != null && d != null) vm.reattach(d, u); reattachFor = null }

    LazyColumn(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(vertical = 8.dp)) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                DropdownField("دسته‌بندی فایل‌های جدید", cat, CATEGORIES) { cat = it }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Button(onClick = { pickFiles.launch(arrayOf("*/*")) }) { Text("فایل") }
                    Button(onClick = { pickMedia.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)) }) { Text("تصویر/ویدئو") }
                    Button(onClick = { link = true }) { Text("پیوند") }
                }
                msg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                if (docs.isEmpty()) Text("سندی ثبت نشده است.")
            }
        }
        items(docs, key = { it.id }) { d ->
            val isLink = d.uriOrUrl.startsWith("http")
            val missing = d.storedPath.isNotBlank() && !FileStore.resolve(ctx, d.storedPath).exists()
            val legacy = d.storedPath.isBlank() && !isLink
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(d.displayName, fontWeight = FontWeight.Bold)
                    Text("${d.category} • ${if (isLink) "پیوند اینترنتی" else d.mimeType} • ${J.format(d.addedAt)}", style = MaterialTheme.typography.bodySmall)
                    if (missing) Text("فایل مفقود است؛ دوباره پیوست کنید.", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    if (legacy) Text("این سند قدیمی نسخه‌ی پایدار ندارد؛ برای ماندگاری دوباره پیوست کنید.", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton(onClick = { msg = FileStore.open(ctx, d) }) { Text("باز کردن") }
                        if (missing || legacy) TextButton(onClick = { reattachFor = d; pickOne.launch(arrayOf("*/*")) }) { Text("پیوست دوباره") }
                        TextButton(onClick = { editDoc = d }) { Text("ویرایش") }
                        TextButton(onClick = { delDoc = d }) { Text("حذف", color = MaterialTheme.colorScheme.error) }
                    }
                }
            }
        }
    }
    if (link) {
        var t by remember { mutableStateOf("") }; var u by remember { mutableStateOf("") }; var e by remember { mutableStateOf<String?>(null) }
        AlertDialog(onDismissRequest = { link = false }, title = { Text("پیوند اینترنتی") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PField(t, { t = it }, "عنوان"); PField(u, { u = it.trim() }, "نشانی (http/https)", keyboard = androidx.compose.ui.text.input.KeyboardType.Uri)
                e?.let { Text(it, color = MaterialTheme.colorScheme.error) } } },
            confirmButton = { TextButton(onClick = {
                if (u.startsWith("http://") || u.startsWith("https://")) { vm.addLink(c.id, t, u, cat); link = false } else e = "نشانی باید با http یا https شروع شود."
            }) { Text("ذخیره") } },
            dismissButton = { TextButton(onClick = { link = false }) { Text("انصراف") } })
    }
    editDoc?.let { d ->
        var n by remember { mutableStateOf(d.displayName) }; var k by remember { mutableStateOf(d.category) }
        AlertDialog(onDismissRequest = { editDoc = null }, title = { Text("ویرایش سند") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { PField(n, { n = it }, "عنوان"); DropdownField("دسته‌بندی", k, (CATEGORIES + k).distinct()) { k = it } } },
            confirmButton = { TextButton(onClick = { vm.updateDocumentCategory(d, k, n.ifBlank { d.displayName }); editDoc = null }) { Text("ذخیره") } },
            dismissButton = { TextButton(onClick = { editDoc = null }) { Text("انصراف") } })
    }
    delDoc?.let { d -> ConfirmDialog("«${d.displayName}» حذف شود؟ نسخه‌ی ذخیره‌شده در برنامه هم پاک می‌شود.", { vm.deleteDocument(d); delDoc = null }, { delDoc = null }) }
}

@Composable
private fun TasksTab(vm: AppViewModel, c: WorkspaceCase, kind: String) {
    val all by vm.tasks.collectAsState(); val rules by vm.rules.collectAsState()
    val list = all.filter { it.caseId == c.id && it.kind == kind }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    ListWithAdd(if (kind == "deadline") "افزودن موعد قانونی" else "افزودن کار", { dlg = Dlg(kind, ItemDraft(caseId = c.id)) }) {
        if (kind == "deadline") item { Text("تاریخ سررسید را خودتان از روی ابلاغ و قانون ثبت و کنترل می‌کنید؛ برنامه آن را محاسبه یا قطعی اعلام نمی‌کند.", style = MaterialTheme.typography.bodySmall) }
        items(list, key = { it.id }) { t ->
            Row(Modifier.fillMaxWidth().clickable { dlg = taskDlg(t, rules) }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(t.isComplete, { vm.toggleTask(t) })
                Column { Text(t.title, fontWeight = FontWeight.Bold); Text(t.dueAt?.let { J.format(it, true) } ?: "بدون تاریخ", style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
    ItemHost(vm, dlg, true) { dlg = null }
}

@Composable
private fun ApptTab(vm: AppViewModel, c: WorkspaceCase) {
    val all by vm.appts.collectAsState(); val rules by vm.rules.collectAsState()
    val list = all.filter { it.caseId == c.id }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    ListWithAdd("افزودن جلسه / ملاقات", { dlg = Dlg("appointment", ItemDraft(caseId = c.id)) }) {
        items(list, key = { it.id }) { a ->
            Card(Modifier.fillMaxWidth().clickable { dlg = apptDlg(a, rules) }) {
                Column(Modifier.padding(12.dp)) {
                    Text(a.title, fontWeight = FontWeight.Bold)
                    Text((a.startsAtMillis?.let { J.format(it, true) } ?: a.startsAt) + if (a.location.isNotBlank()) " • ${a.location}" else "", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
    ItemHost(vm, dlg, true) { dlg = null }
}

@Composable
private fun InstallTab(vm: AppViewModel, c: WorkspaceCase) {
    val all by vm.installments.collectAsState(); val rules by vm.rules.collectAsState()
    val list = all.filter { it.caseId == c.id }
    var dlg by remember { mutableStateOf<Dlg?>(null) }
    var pay by remember { mutableStateOf<Installment?>(null) }
    val now = System.currentTimeMillis()
    ListWithAdd("افزودن قسط", { dlg = Dlg("installment", ItemDraft(caseId = c.id)) }) {
        items(list, key = { it.id }) { s ->
            val state = when { s.paidAtMillis != null -> "پرداخت‌شده"; s.dueAtMillis < now -> "معوق"; else -> "در انتظار" }
            Card(Modifier.fillMaxWidth().clickable { dlg = instDlg(s, rules) }) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.title, fontWeight = FontWeight.Bold)
                        Text("${J.money(s.amountToman)} • سررسید ${J.format(s.dueAtMillis)} • $state", style = MaterialTheme.typography.bodySmall)
                    }
                    if (s.paidAtMillis == null) TextButton(onClick = { pay = s }) { Text("ثبت پرداخت") }
                }
            }
        }
    }
    ItemHost(vm, dlg, true) { dlg = null }
    pay?.let { s ->
        AlertDialog(onDismissRequest = { pay = null }, text = { Text("پرداخت «${s.title}» به مبلغ ${J.money(s.amountToman)} ثبت و به‌صورت دریافتی به مالی پرونده افزوده شود؟") },
            confirmButton = { TextButton(onClick = { vm.payInstallment(s); pay = null }) { Text("بله") } },
            dismissButton = { TextButton(onClick = { pay = null }) { Text("انصراف") } })
    }
}

@Composable
private fun FinanceTab(vm: AppViewModel, c: WorkspaceCase) {
    val all by vm.finance.collectAsState(); val inst by vm.installments.collectAsState()
    val list = all.filter { it.caseId == c.id }
    val received = list.filter { it.direction == "in" }.sumOf { it.amountToman }
    val paid = list.filter { it.direction == "out" }.sumOf { it.amountToman }
    val due = inst.filter { it.caseId == c.id && it.paidAtMillis == null }.sumOf { it.amountToman }
    var dlg by remember { mutableStateOf<WorkspaceFinanceEntry?>(null) }
    var creating by remember { mutableStateOf(false) }
    ListWithAdd("افزودن تراکنش", { creating = true }) {
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("گزارش مالی پرونده", fontWeight = FontWeight.Bold)
                    Text("حق‌الوکاله‌ی قرارداد: ${if (c.feeTotalToman > 0) J.money(c.feeTotalToman) else "ثبت نشده"}")
                    Text("مجموع دریافتی: ${J.money(received)}")
                    Text("مجموع پرداختی (هزینه‌ها): ${J.money(paid)}")
                    if (c.feeTotalToman > 0) Text("مانده‌ی حق‌الوکاله: ${J.money(c.feeTotalToman - received)}")
                    Text("اقساط پرداخت‌نشده: ${J.money(due)}")
                }
            }
        }
        items(list, key = { it.id }) { e ->
            Row(Modifier.fillMaxWidth().clickable { dlg = e }.padding(vertical = 4.dp)) {
                Column(Modifier.weight(1f)) { Text(e.title, fontWeight = FontWeight.Bold); Text(J.format(e.recordedAtMillis.takeIf { it > 0 } ?: e.createdAt), style = MaterialTheme.typography.bodySmall) }
                Text((if (e.direction == "in") "+ " else "− ") + J.money(e.amountToman))
            }
        }
    }
    if (creating || dlg != null) FinanceDialog(vm, dlg, c.id) { creating = false; dlg = null }
}

@Composable
fun FinanceDialog(vm: AppViewModel, e: WorkspaceFinanceEntry?, fixedCase: String?, onClose: () -> Unit) {
    val cases by vm.cases.collectAsState()
    var title by remember { mutableStateOf(e?.title ?: "") }
    var amount by remember { mutableStateOf(e?.amountToman?.toString() ?: "") }
    var dir by remember { mutableStateOf(e?.direction ?: "in") }
    var at by remember { mutableStateOf(e?.recordedAtMillis?.takeIf { it > 0 } ?: System.currentTimeMillis()) }
    var details by remember { mutableStateOf(e?.details ?: "") }
    var caseId by remember { mutableStateOf(e?.caseId ?: fixedCase) }
    var err by remember { mutableStateOf<String?>(null) }
    var del by remember { mutableStateOf(false) }
    AlertDialog(onDismissRequest = onClose, title = { Text("تراکنش مالی") },
        text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PField(title, { title = it }, "عنوان")
            MoneyField(amount, { amount = it }, "مبلغ")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(dir == "in", { dir = "in" }, { Text("دریافت") }); FilterChip(dir == "out", { dir = "out" }, { Text("پرداخت") })
            }
            DateField("تاریخ تراکنش", at, false, { at = it ?: at })
            if (fixedCase == null) DropdownField("پرونده", cases.find { it.id == caseId }?.title ?: "بدون پرونده", listOf("بدون پرونده") + cases.map { it.title }) { s -> caseId = cases.firstOrNull { it.title == s }?.id }
            PField(details, { details = it }, "توضیحات", singleLine = false)
            err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        } },
        confirmButton = { TextButton(onClick = {
            if (title.isBlank() || (J.norm(amount).toLongOrNull() ?: 0L) <= 0L) err = "عنوان و مبلغ را وارد کنید."
            else { vm.saveFinance(e?.id, title, amount, dir, at, details, caseId); onClose() }
        }) { Text("ذخیره") } },
        dismissButton = { Row {
            if (e != null) TextButton(onClick = { del = true }) { Text("حذف", color = MaterialTheme.colorScheme.error) }
            TextButton(onClick = onClose) { Text("انصراف") }
        } })
    if (del && e != null) ConfirmDialog("این تراکنش حذف شود؟", { vm.deleteFinance(e.id); onClose() }, { del = false })
}

@Composable
private fun NotesTab(vm: AppViewModel, c: WorkspaceCase) {
    val all by vm.notes.collectAsState()
    val list = all.filter { it.caseId == c.id }
    var edit by remember { mutableStateOf<WorkspaceNote?>(null) }
    var creating by remember { mutableStateOf(false) }
    ListWithAdd("افزودن یادداشت", { creating = true }) {
        items(list, key = { it.id }) { n ->
            Card(Modifier.fillMaxWidth().clickable { edit = n }) {
                Column(Modifier.padding(12.dp)) { Text(n.title, fontWeight = FontWeight.Bold); Text(n.body, maxLines = 3, style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
    if (creating || edit != null) NoteDialog(vm, edit, c.id) { creating = false; edit = null }
}

@Composable
fun NoteDialog(vm: AppViewModel, n: WorkspaceNote?, caseId: String?, onClose: () -> Unit) {
    var t by remember { mutableStateOf(n?.title ?: "") }; var b by remember { mutableStateOf(n?.body ?: "") }
    var del by remember { mutableStateOf(false) }
    AlertDialog(onDismissRequest = onClose, title = { Text("یادداشت") },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { PField(t, { t = it }, "عنوان"); PField(b, { b = it }, "متن", singleLine = false) } },
        confirmButton = { TextButton(onClick = {
            if (t.isNotBlank() || b.isNotBlank()) { val now = System.currentTimeMillis()
                vm.saveNote(WorkspaceNote(n?.id ?: UUID.randomUUID().toString(), t.ifBlank { "یادداشت" }, b, n?.createdAt ?: now, now, n?.caseId ?: caseId)); onClose() }
        }) { Text("ذخیره") } },
        dismissButton = { Row { if (n != null) TextButton(onClick = { del = true }) { Text("حذف", color = MaterialTheme.colorScheme.error) }; TextButton(onClick = onClose) { Text("انصراف") } } })
    if (del && n != null) ConfirmDialog("این یادداشت حذف شود؟", { vm.deleteNote(n.id); onClose() }, { del = false })
}

@Composable
private fun ListWithAdd(addLabel: String, onAdd: () -> Unit, content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit) {
    LazyColumn(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(vertical = 8.dp)) {
        item { Button(onClick = onAdd) { Icon(Icons.Default.Add, null); Spacer(Modifier.width(6.dp)); Text(addLabel) } }
        content()
    }
}
