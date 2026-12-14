package ir.dastyar.vokala.core

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import ir.dastyar.vokala.data.WorkspaceCaseDocument
import java.io.File
import java.util.UUID

/** نگهداری پایدار مستندات: هر فایل انتخاب‌شده به فضای خصوصی برنامه کپی می‌شود تا به URI موقت وابسته نباشد. */
object FileStore {
    data class Imported(val name: String, val mime: String, val relPath: String)

    private fun root(ctx: Context) = File(ctx.filesDir, "docs").apply { mkdirs() }
    fun resolve(ctx: Context, rel: String): File = File(root(ctx).parentFile, rel)

    private fun safe(n: String) = n.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").take(120).ifBlank { "file" }

    fun queryName(ctx: Context, uri: Uri): String =
        runCatching {
            ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull() ?: uri.lastPathSegment ?: "file"

    /** کپی فایل در فضای خصوصی. خطا (مجوز، فایل ناخواناپذیر، فضای کم) به‌صورت Result برمی‌گردد. */
    fun import(ctx: Context, uri: Uri, caseId: String): Result<Imported> = runCatching {
        val name = queryName(ctx, uri)
        val mime = ctx.contentResolver.getType(uri) ?: "application/octet-stream"
        val dir = File(root(ctx), caseId).apply { mkdirs() }
        val out = File(dir, UUID.randomUUID().toString().take(8) + "_" + safe(name))
        val input = ctx.contentResolver.openInputStream(uri) ?: error("فایل خوانده نمی‌شود")
        try {
            input.use { i -> out.outputStream().use { o -> i.copyTo(o) } }
        } catch (e: Exception) {
            out.delete(); throw e
        }
        Imported(name, mime, "docs/${caseId}/${out.name}")
    }

    fun deleteStored(ctx: Context, rel: String) { if (rel.isNotBlank()) runCatching { resolve(ctx, rel).delete() } }
    fun deleteCaseDir(ctx: Context, caseId: String) { runCatching { File(root(ctx), caseId).deleteRecursively() } }

    /** @return null اگر باز شد؛ در غیر این صورت پیام خطای فارسی. */
    fun open(ctx: Context, d: WorkspaceCaseDocument): String? {
        val intent: Intent = when {
            d.storedPath.isNotBlank() -> {
                val f = resolve(ctx, d.storedPath)
                if (!f.exists()) return "فایل مفقود است (از فضای برنامه حذف شده). آن را دوباره پیوست کنید."
                if (!f.canRead()) return "فایل قابل خواندن نیست."
                val u = FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
                Intent(Intent.ACTION_VIEW).setDataAndType(u, d.mimeType).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            d.uriOrUrl.startsWith("http://") || d.uriOrUrl.startsWith("https://") ->
                Intent(Intent.ACTION_VIEW, Uri.parse(d.uriOrUrl))
            d.uriOrUrl.isNotBlank() ->
                Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(d.uriOrUrl), d.mimeType).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            else -> return "برای این سند مسیری ثبت نشده است."
        }
        return try {
            ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); null
        } catch (e: ActivityNotFoundException) {
            "برنامه‌ای برای باز کردن این نوع فایل نصب نیست."
        } catch (e: SecurityException) {
            "مجوز دسترسی به این فایل منقضی شده است. فایل را دوباره پیوست کنید."
        } catch (e: Exception) {
            "باز کردن فایل ناموفق بود."
        }
    }
}
