package ir.dastyar.vokala.data

import android.content.Context
import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Upsert
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

// ───────── موجودیت‌ها: نام جدول‌ها و ستون‌ها دقیقاً مطابق دیتابیس نسخه ۸ (APK نسخه 0.8.0) ─────────

@Entity(tableName = "cases")
data class WorkspaceCase(
    @PrimaryKey val id: String,
    val title: String,
    val clientName: String,
    val caseNumber: String,
    val status: String,
    val details: String,
    val createdAt: Long,          // تاریخ ثبت
    val updatedAt: Long,
    @ColumnInfo(defaultValue = "''") val branchArchiveNumber: String = "",   // شماره بایگانی شعبه (فیلد مستقل)
    @ColumnInfo(defaultValue = "''") val officeArchiveNumber: String = "",   // شماره بایگانی دفتر وکیل (فیلد مستقل)
    // افزوده‌شده در نسخه ۹
    @ColumnInfo(defaultValue = "''") val opponent: String = "",
    @ColumnInfo(defaultValue = "''") val authority: String = "",              // مرجع قضایی یا اداری
    @ColumnInfo(defaultValue = "''") val branch: String = "",                 // شعبه رسیدگی‌کننده
    @ColumnInfo(defaultValue = "0") val feeTotalToman: Long = 0,              // مبلغ کل حق‌الوکاله
)

@Entity(tableName = "clients")
data class WorkspaceClient(
    @PrimaryKey val id: String,
    val fullName: String,
    val mobile: String,
    val email: String,
    val notes: String,
    val createdAt: Long,
    val updatedAt: Long,
    @ColumnInfo(defaultValue = "''") val matterTitle: String = "",
    @ColumnInfo(defaultValue = "''") val hearingBranch: String = "",
    @ColumnInfo(defaultValue = "''") val branchArchiveNumber: String = "",
    @ColumnInfo(defaultValue = "''") val officeArchiveNumber: String = "",
    @ColumnInfo(defaultValue = "0") val attorneyFeeToman: Long = 0,
    @ColumnInfo(defaultValue = "0") val receivedAmountToman: Long = 0,
    @ColumnInfo(defaultValue = "0") val installmentCount: Int = 0,
    @ColumnInfo(defaultValue = "0") val installmentAmountToman: Long = 0,
    @ColumnInfo(defaultValue = "''") val installmentDueDates: String = "",
)

@Entity(tableName = "case_documents")
data class WorkspaceCaseDocument(
    @PrimaryKey val id: String,
    val caseId: String,
    val displayName: String,
    val uriOrUrl: String,
    val mimeType: String,
    val addedAt: Long,
    @ColumnInfo(defaultValue = "'سایر'") val category: String = "سایر",
    // نسخه ۹: مسیر نسبی نسخه پایدار در فضای خصوصی برنامه (خالی = سند قدیمی یا پیوند اینترنتی)
    @ColumnInfo(defaultValue = "''") val storedPath: String = "",
)

@Entity(tableName = "appointments")
data class WorkspaceAppointment(
    @PrimaryKey val id: String,
    val title: String,
    val startsAt: String,
    val location: String,
    val details: String,
    val createdAt: Long,
    val updatedAt: Long,
    val startsAtMillis: Long? = null,
    val caseId: String? = null,
)

@Entity(tableName = "tasks")
data class WorkspaceTask(
    @PrimaryKey val id: String,
    val title: String,
    val dueAt: Long?,
    val isComplete: Boolean,
    val createdAt: Long,
    val updatedAt: Long,
    @ColumnInfo(defaultValue = "'task'") val kind: String = "task",   // task | deadline
    val caseId: String? = null,
)

@Entity(tableName = "notes")
data class WorkspaceNote(
    @PrimaryKey val id: String,
    val title: String,
    val body: String,
    val createdAt: Long,
    val updatedAt: Long,
    val caseId: String? = null,   // نسخه ۹: اتصال یادداشت به پرونده (null = یادداشت عمومی قدیمی)
)

@Entity(tableName = "finance_entries")
data class WorkspaceFinanceEntry(
    @PrimaryKey val id: String,
    val title: String,
    val amountRials: Long,
    val direction: String,        // "in" دریافت | "out" پرداخت (مطابق داده‌های قدیمی)
    val details: String,
    val createdAt: Long,
    val updatedAt: Long,
    @ColumnInfo(defaultValue = "0") val amountToman: Long = 0,
    @ColumnInfo(defaultValue = "0") val recordedAtMillis: Long = 0,
    val caseId: String? = null,
)

// ───────── جدول‌های جدید نسخه ۹ ─────────

@Entity(tableName = "installments", indices = [Index(value = ["caseId"])])
data class Installment(
    @PrimaryKey val id: String,
    val caseId: String,
    val title: String,
    val amountToman: Long,
    val dueAtMillis: Long,
    val paidAtMillis: Long? = null,
    val createdAt: Long,
)

@Entity(tableName = "reminder_rules", indices = [Index(value = ["ownerType", "ownerId"])])
data class ReminderRule(
    @PrimaryKey val id: String,
    val ownerType: String,        // appointment | task | installment
    val ownerId: String,
    val minutesBefore: Int,
)

data class CaseCount(val caseId: String, val c: Int)

@Dao
interface WorkspaceDao {
    @Query("SELECT * FROM cases ORDER BY updatedAt DESC") fun cases(): Flow<List<WorkspaceCase>>
    @Query("SELECT * FROM clients ORDER BY fullName") fun clients(): Flow<List<WorkspaceClient>>
    @Query("SELECT * FROM case_documents ORDER BY addedAt DESC") fun documents(): Flow<List<WorkspaceCaseDocument>>
    @Query("SELECT * FROM appointments ORDER BY startsAtMillis") fun appointments(): Flow<List<WorkspaceAppointment>>
    @Query("SELECT * FROM tasks ORDER BY dueAt") fun tasks(): Flow<List<WorkspaceTask>>
    @Query("SELECT * FROM notes ORDER BY updatedAt DESC") fun notes(): Flow<List<WorkspaceNote>>
    @Query("SELECT * FROM finance_entries ORDER BY recordedAtMillis DESC, createdAt DESC") fun finance(): Flow<List<WorkspaceFinanceEntry>>
    @Query("SELECT * FROM installments ORDER BY dueAtMillis") fun installments(): Flow<List<Installment>>
    @Query("SELECT * FROM reminder_rules") fun rules(): Flow<List<ReminderRule>>

    @Query("SELECT * FROM appointments") suspend fun appointmentsOnce(): List<WorkspaceAppointment>
    @Query("SELECT * FROM tasks") suspend fun tasksOnce(): List<WorkspaceTask>
    @Query("SELECT * FROM installments") suspend fun installmentsOnce(): List<Installment>
    @Query("SELECT * FROM reminder_rules") suspend fun rulesOnce(): List<ReminderRule>
    @Query("SELECT * FROM case_documents WHERE caseId = :caseId") suspend fun documentsOfCase(caseId: String): List<WorkspaceCaseDocument>
    @Query("SELECT * FROM case_documents WHERE id = :id") suspend fun documentById(id: String): WorkspaceCaseDocument?

    @Upsert suspend fun upsert(v: WorkspaceCase)
    @Upsert suspend fun upsert(v: WorkspaceClient)
    @Upsert suspend fun upsert(v: WorkspaceCaseDocument)
    @Upsert suspend fun upsert(v: WorkspaceAppointment)
    @Upsert suspend fun upsert(v: WorkspaceTask)
    @Upsert suspend fun upsert(v: WorkspaceNote)
    @Upsert suspend fun upsert(v: WorkspaceFinanceEntry)
    @Upsert suspend fun upsert(v: Installment)
    @Upsert suspend fun upsert(v: ReminderRule)

    @Query("DELETE FROM cases WHERE id = :id") suspend fun deleteCase(id: String)
    @Query("DELETE FROM clients WHERE id = :id") suspend fun deleteClient(id: String)
    @Query("DELETE FROM case_documents WHERE id = :id") suspend fun deleteDocument(id: String)
    @Query("DELETE FROM appointments WHERE id = :id") suspend fun deleteAppointment(id: String)
    @Query("DELETE FROM tasks WHERE id = :id") suspend fun deleteTask(id: String)
    @Query("DELETE FROM notes WHERE id = :id") suspend fun deleteNote(id: String)
    @Query("DELETE FROM finance_entries WHERE id = :id") suspend fun deleteFinance(id: String)
    @Query("DELETE FROM installments WHERE id = :id") suspend fun deleteInstallment(id: String)

    @Query("DELETE FROM case_documents WHERE caseId = :caseId") suspend fun deleteDocumentsOfCase(caseId: String)
    @Query("DELETE FROM tasks WHERE caseId = :caseId") suspend fun deleteTasksOfCase(caseId: String)
    @Query("DELETE FROM appointments WHERE caseId = :caseId") suspend fun deleteAppointmentsOfCase(caseId: String)
    @Query("DELETE FROM installments WHERE caseId = :caseId") suspend fun deleteInstallmentsOfCase(caseId: String)
    @Query("DELETE FROM finance_entries WHERE caseId = :caseId") suspend fun deleteFinanceOfCase(caseId: String)
    @Query("DELETE FROM notes WHERE caseId = :caseId") suspend fun deleteNotesOfCase(caseId: String)

    @Query("DELETE FROM reminder_rules WHERE ownerType = :type AND ownerId = :id") suspend fun deleteRulesOf(type: String, id: String)
    @Query(
        "DELETE FROM reminder_rules WHERE " +
            "(ownerType='task' AND ownerId NOT IN (SELECT id FROM tasks)) OR " +
            "(ownerType='appointment' AND ownerId NOT IN (SELECT id FROM appointments)) OR " +
            "(ownerType='installment' AND ownerId NOT IN (SELECT id FROM installments))"
    )
    suspend fun cleanOrphanRules()
}

@Database(
    entities = [
        WorkspaceCase::class, WorkspaceClient::class, WorkspaceCaseDocument::class, WorkspaceAppointment::class,
        WorkspaceTask::class, WorkspaceNote::class, WorkspaceFinanceEntry::class, Installment::class, ReminderRule::class,
    ],
    version = 9,
    exportSchema = true,
)
abstract class WorkspaceDatabase : RoomDatabase() {
    abstract fun dao(): WorkspaceDao

    companion object {
        const val FILE_NAME = "dastyar-workspace.db"
        @Volatile private var inst: WorkspaceDatabase? = null

        fun get(ctx: Context): WorkspaceDatabase = inst ?: synchronized(this) {
            inst ?: Room.databaseBuilder(ctx.applicationContext, WorkspaceDatabase::class.java, FILE_NAME)
                .addMigrations(*MIGRATIONS)   // عمداً بدون fallbackToDestructiveMigration
                .build().also { inst = it }
        }

        fun closeForRestore() { synchronized(this) { inst?.close(); inst = null } }

        /**
         * مهاجرت «داده‌محور» به نسخه ۹ از هر نسخه‌ی قبلی (۱ تا ۸).
         * جدول‌های موجود دست‌نخورده می‌مانند؛ فقط جدول/ستون/شاخصِ جاافتاده افزوده می‌شود.
         * چون تاریخچه‌ی دقیق مهاجرت‌های ۱ تا ۷ از روی APK قابل بازسازی نیست، این مسیر بر پایه‌ی بررسی ساختار واقعی (PRAGMA) است.
         */
        val MIGRATIONS: Array<Migration> = (1..8).map { from ->
            object : Migration(from, 9) { override fun migrate(db: SupportSQLiteDatabase) = upgradeToV9(db) }
        }.toTypedArray()

        internal fun upgradeToV9(db: SupportSQLiteDatabase) {
            // ۱) جدول‌های پایه (اگر در نسخه‌های خیلی قدیمی نبودند)
            listOf(
                "CREATE TABLE IF NOT EXISTS `cases` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `clientName` TEXT NOT NULL, `caseNumber` TEXT NOT NULL, `status` TEXT NOT NULL, `details` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `clients` (`id` TEXT NOT NULL, `fullName` TEXT NOT NULL, `mobile` TEXT NOT NULL, `email` TEXT NOT NULL, `notes` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `notes` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `body` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `tasks` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `dueAt` INTEGER, `isComplete` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `appointments` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `startsAt` TEXT NOT NULL, `location` TEXT NOT NULL, `details` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `case_documents` (`id` TEXT NOT NULL, `caseId` TEXT NOT NULL, `displayName` TEXT NOT NULL, `uriOrUrl` TEXT NOT NULL, `mimeType` TEXT NOT NULL, `addedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                "CREATE TABLE IF NOT EXISTS `finance_entries` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `amountRials` INTEGER NOT NULL, `direction` TEXT NOT NULL, `details` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`))",
            ).forEach { db.execSQL(it) }

            // ۲) ستون‌های افزوده‌شده در نسخه‌های ۲ تا ۹ (فقط اگر نبودند)
            addColumns(db, "cases", listOf(
                "branchArchiveNumber TEXT NOT NULL DEFAULT ''", "officeArchiveNumber TEXT NOT NULL DEFAULT ''",
                "opponent TEXT NOT NULL DEFAULT ''", "authority TEXT NOT NULL DEFAULT ''", "branch TEXT NOT NULL DEFAULT ''",
                "feeTotalToman INTEGER NOT NULL DEFAULT 0"))
            addColumns(db, "clients", listOf(
                "matterTitle TEXT NOT NULL DEFAULT ''", "hearingBranch TEXT NOT NULL DEFAULT ''",
                "branchArchiveNumber TEXT NOT NULL DEFAULT ''", "officeArchiveNumber TEXT NOT NULL DEFAULT ''",
                "attorneyFeeToman INTEGER NOT NULL DEFAULT 0", "receivedAmountToman INTEGER NOT NULL DEFAULT 0",
                "installmentCount INTEGER NOT NULL DEFAULT 0", "installmentAmountToman INTEGER NOT NULL DEFAULT 0",
                "installmentDueDates TEXT NOT NULL DEFAULT ''"))
            addColumns(db, "appointments", listOf("startsAtMillis INTEGER", "caseId TEXT"))
            addColumns(db, "tasks", listOf("kind TEXT NOT NULL DEFAULT 'task'", "caseId TEXT"))
            addColumns(db, "notes", listOf("caseId TEXT"))
            addColumns(db, "finance_entries", listOf(
                "amountToman INTEGER NOT NULL DEFAULT 0", "recordedAtMillis INTEGER NOT NULL DEFAULT 0", "caseId TEXT"))
            addColumns(db, "case_documents", listOf(
                "category TEXT NOT NULL DEFAULT 'سایر'", "storedPath TEXT NOT NULL DEFAULT ''"))

            // ۳) جدول‌ها و شاخص‌های جدید
            db.execSQL("CREATE TABLE IF NOT EXISTS `installments` (`id` TEXT NOT NULL, `caseId` TEXT NOT NULL, `title` TEXT NOT NULL, `amountToman` INTEGER NOT NULL, `dueAtMillis` INTEGER NOT NULL, `paidAtMillis` INTEGER, `createdAt` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            db.execSQL("CREATE INDEX IF NOT EXISTS `index_installments_caseId` ON `installments` (`caseId`)")
            db.execSQL("CREATE TABLE IF NOT EXISTS `reminder_rules` (`id` TEXT NOT NULL, `ownerType` TEXT NOT NULL, `ownerId` TEXT NOT NULL, `minutesBefore` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            db.execSQL("CREATE INDEX IF NOT EXISTS `index_reminder_rules_ownerType_ownerId` ON `reminder_rules` (`ownerType`, `ownerId`)")

            // ۴) اصلاح داده‌های مالی قدیمی بدون حذف چیزی
            db.execSQL("UPDATE finance_entries SET amountToman = amountRials / 10 WHERE amountToman = 0 AND amountRials > 0")
            db.execSQL("UPDATE finance_entries SET recordedAtMillis = createdAt WHERE recordedAtMillis = 0")
        }

        private fun addColumns(db: SupportSQLiteDatabase, table: String, defs: List<String>) {
            val existing = HashSet<String>()
            db.query("PRAGMA table_info(`$table`)").use { c ->
                val i = c.getColumnIndex("name")
                while (c.moveToNext()) existing += c.getString(i)
            }
            defs.forEach { def ->
                val name = def.substringBefore(' ')
                if (name !in existing) db.execSQL("ALTER TABLE `$table` ADD COLUMN $def")
            }
        }
    }
}
