package ir.dastyar.vokala

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.room.withTransaction
import ir.dastyar.vokala.core.FileStore
import ir.dastyar.vokala.core.Reminders
import ir.dastyar.vokala.data.*
import ir.dastyar.vokala.util.J
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.UUID

/** پیش‌نویس فرم عمومی برای جلسه، موعد قانونی، کار و قسط */
data class ItemDraft(
    val id: String? = null,
    val title: String = "",
    val whenMillis: Long? = null,
    val extra: String = "",       // محل جلسه / مرجع
    val details: String = "",
    val amount: String = "",      // تومان (فقط قسط)
    val caseId: String? = null,
    val reminders: Set<Int> = emptySet(),
)

class AppViewModel(private val app: Application) : AndroidViewModel(app) {
    private val db = WorkspaceDatabase.get(app)
    private val dao = db.dao()
    private fun <T> Flow<List<T>>.st() = stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val cases = dao.cases().st()
    val clients = dao.clients().st()
    val docs = dao.documents().st()
    val appts = dao.appointments().st()
    val tasks = dao.tasks().st()
    val notes = dao.notes().st()
    val finance = dao.finance().st()
    val installments = dao.installments().st()
    val rules = dao.rules().st()

    val message = MutableStateFlow<String?>(null)

    private fun io(block: suspend () -> Unit) = viewModelScope.launch(Dispatchers.IO) {
        try { block() } catch (e: Exception) { message.value = "خطا در ذخیره‌سازی اطلاعات؛ دوباره تلاش کنید." }
    }
    private suspend fun resched() { dao.cleanOrphanRules(); Reminders.rescheduleAll(app) }
    private fun id() = UUID.randomUUID().toString()

    // ───── پرونده ─────
    fun saveCase(c: WorkspaceCase) = io { dao.upsert(c) }

    fun deleteCase(caseId: String) = io {
        dao.documentsOfCase(caseId).forEach { FileStore.deleteStored(app, it.storedPath) }
        FileStore.deleteCaseDir(app, caseId)
        db.withTransaction {
            dao.deleteDocumentsOfCase(caseId); dao.deleteTasksOfCase(caseId); dao.deleteAppointmentsOfCase(caseId)
            dao.deleteInstallmentsOfCase(caseId); dao.deleteFinanceOfCase(caseId); dao.deleteNotesOfCase(caseId); dao.deleteCase(caseId)
        }
        resched()
    }

    // ───── مستندات ─────
    fun addDocuments(caseId: String, uris: List<Uri>, category: String) = io {
        var failed = 0
        uris.forEach { u ->
            FileStore.import(app, u, caseId).fold(
                onSuccess = { f ->
                    dao.upsert(WorkspaceCaseDocument(id(), caseId, f.name, "", f.mime, System.currentTimeMillis(), category, f.relPath))
                },
                onFailure = { failed++ },
            )
        }
        if (failed > 0) message.value = "$failed فایل ذخیره نشد (مجوز، فضای خالی یا فایل ناخواناپذیر)."
    }

    fun addLink(caseId: String, title: String, url: String, category: String) = io {
        dao.upsert(WorkspaceCaseDocument(id(), caseId, title.ifBlank { url }, url, "text/html", System.currentTimeMillis(), category, ""))
    }

    fun updateDocumentCategory(d: WorkspaceCaseDocument, category: String, name: String) = io {
        dao.upsert(d.copy(category = category, displayName = name))
    }

    /** پیوست دوباره‌ی فایل برای سند قدیمی یا مفقود */
    fun reattach(d: WorkspaceCaseDocument, uri: Uri) = io {
        FileStore.import(app, uri, d.caseId).fold(
            onSuccess = { f -> FileStore.deleteStored(app, d.storedPath); dao.upsert(d.copy(storedPath = f.relPath, mimeType = f.mime)) },
            onFailure = { message.value = "پیوست دوباره ناموفق بود." },
        )
    }

    fun deleteDocument(d: WorkspaceCaseDocument) = io { FileStore.deleteStored(app, d.storedPath); dao.deleteDocument(d.id) }

    // ───── جلسه / موعد / کار / قسط ─────
    private fun amountOf(s: String) = J.norm(s).filter { it.isDigit() }.toLongOrNull() ?: 0L

    fun saveItem(kind: String, d: ItemDraft) = io {
        val now = System.currentTimeMillis()
        val rid = d.id ?: id()
        val ownerType = when (kind) { "appointment" -> "appointment"; "installment" -> "installment"; else -> "task" }
        when (kind) {
            "appointment" -> {
                val old = appts.value.find { it.id == rid }
                dao.upsert(WorkspaceAppointment(rid, d.title.trim(), d.whenMillis?.let { J.format(it, true) } ?: "", d.extra.trim(),
                    d.details.trim(), old?.createdAt ?: now, now, d.whenMillis, d.caseId))
            }
            "task", "deadline" -> {
                val old = tasks.value.find { it.id == rid }
                dao.upsert(WorkspaceTask(rid, d.title.trim(), d.whenMillis, old?.isComplete ?: false, old?.createdAt ?: now, now, kind, d.caseId))
            }
            "installment" -> {
                val old = installments.value.find { it.id == rid }
                dao.upsert(Installment(rid, d.caseId ?: return@io, d.title.trim(), amountOf(d.amount), d.whenMillis ?: return@io,
                    old?.paidAtMillis, old?.createdAt ?: now))
            }
        }
        dao.deleteRulesOf(ownerType, rid)
        d.reminders.forEach { dao.upsert(ReminderRule(id(), ownerType, rid, it)) }
        resched()
    }

    fun toggleTask(t: WorkspaceTask) = io { dao.upsert(t.copy(isComplete = !t.isComplete, updatedAt = System.currentTimeMillis())); resched() }
    fun deleteTask(id: String) = io { dao.deleteTask(id); resched() }
    fun deleteAppointment(id: String) = io { dao.deleteAppointment(id); resched() }
    fun deleteInstallment(id: String) = io { dao.deleteInstallment(id); resched() }

    /** ثبت پرداخت قسط → به‌صورت تراکنش «دریافت» هم به پرونده متصل می‌شود تا مانده درست محاسبه شود. */
    fun payInstallment(s: Installment) = io {
        val now = System.currentTimeMillis()
        db.withTransaction {
            dao.upsert(s.copy(paidAtMillis = now))
            dao.upsert(WorkspaceFinanceEntry(id(), "دریافت قسط: ${s.title}", s.amountToman * 10, "in", "قسط", now, now, s.amountToman, now, s.caseId))
        }
        resched()
    }

    // ───── یادداشت و مالی ─────
    fun saveNote(n: WorkspaceNote) = io { dao.upsert(n) }
    fun deleteNote(id: String) = io { dao.deleteNote(id) }

    fun saveFinance(idOrNull: String?, title: String, amount: String, direction: String, at: Long, details: String, caseId: String?) = io {
        val now = System.currentTimeMillis()
        val toman = amountOf(amount)
        val rid = idOrNull ?: id()
        val old = finance.value.find { it.id == rid }
        dao.upsert(WorkspaceFinanceEntry(rid, title.trim(), toman * 10, direction, details.trim(), old?.createdAt ?: now, now, toman, at, caseId))
    }
    fun deleteFinance(id: String) = io { dao.deleteFinance(id) }

    fun saveClient(c: WorkspaceClient) = io { dao.upsert(c) }
    fun deleteClient(id: String) = io { dao.deleteClient(id) }
}
