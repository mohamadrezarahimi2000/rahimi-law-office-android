package ir.dastyar.vokala.core

import android.content.Context
import ir.dastyar.vokala.data.WorkspaceDatabase
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * پشتیبان‌گیری رمزنگاری‌شده (AES-256-GCM، کلید از گذرواژه با PBKDF2) در فایلی که کاربر خودش انتخاب می‌کند.
 * هیچ داده‌ای به سرور فرستاده نمی‌شود. گذرواژه‌ی فراموش‌شده قابل بازیابی نیست.
 */
object Backup {
    private val MAGIC = byteArrayOf('D'.code.toByte(), 'V'.code.toByte(), 'B'.code.toByte(), '1'.code.toByte())
    private const val CHUNK = 1 shl 20

    private fun key(pass: CharArray, salt: ByteArray): SecretKey {
        val f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return SecretKeySpec(f.generateSecret(PBEKeySpec(pass, salt, 150_000, 256)).encoded, "AES")
    }

    private fun iv(counter: Long): ByteArray = ByteBuffer.allocate(12).putInt(0).putLong(counter).array()

    private class EncOut(val out: DataOutputStream, val key: SecretKey) : OutputStream() {
        private val buf = ByteArrayOutputStream(CHUNK)
        private var n = 0L
        override fun write(b: Int) { buf.write(b); if (buf.size() >= CHUNK) flushChunk() }
        override fun write(b: ByteArray, off: Int, len: Int) { buf.write(b, off, len); if (buf.size() >= CHUNK) flushChunk() }
        private fun flushChunk() {
            if (buf.size() == 0) return
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv(n++)))
            val enc = c.doFinal(buf.toByteArray()); buf.reset()
            out.writeInt(enc.size); out.write(enc)
        }
        override fun close() { flushChunk(); out.writeInt(0); out.flush() }
    }

    private class DecIn(val inp: DataInputStream, val key: SecretKey) : InputStream() {
        private var cur = ByteArray(0); private var pos = 0; private var n = 0L; private var done = false
        private fun fill(): Boolean {
            if (done) return false
            val len = inp.readInt()
            if (len == 0) { done = true; return false }     // پایان معتبر؛ نبودنش یعنی فایل ناقص است (EOFException)
            val enc = ByteArray(len); inp.readFully(enc)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv(n++)))
            cur = c.doFinal(enc); pos = 0; return true
        }
        override fun read(): Int { while (pos >= cur.size) if (!fill()) return -1; return cur[pos++].toInt() and 0xff }
        override fun read(b: ByteArray, off: Int, len: Int): Int {
            while (pos >= cur.size) if (!fill()) return -1
            val k = minOf(len, cur.size - pos); System.arraycopy(cur, pos, b, off, k); pos += k; return k
        }
    }

    fun export(ctx: Context, out: OutputStream, pass: CharArray) {
        // ثبت کامل تغییرات WAL در فایل اصلی پیش از کپی
        WorkspaceDatabase.get(ctx).openHelper.writableDatabase.query("PRAGMA wal_checkpoint(FULL)").use { it.moveToFirst() }
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val dos = DataOutputStream(out)
        dos.write(MAGIC); dos.write(salt)
        ZipOutputStream(EncOut(dos, key(pass, salt))).use { zip ->
            val db = ctx.getDatabasePath(WorkspaceDatabase.FILE_NAME)
            zip.putNextEntry(ZipEntry("db/${WorkspaceDatabase.FILE_NAME}")); db.inputStream().use { it.copyTo(zip) }; zip.closeEntry()
            val docs = File(ctx.filesDir, "docs")
            docs.walkTopDown().filter { it.isFile }.forEach { f ->
                zip.putNextEntry(ZipEntry("docs/" + f.relativeTo(docs).path.replace(File.separatorChar, '/')))
                f.inputStream().use { it.copyTo(zip) }; zip.closeEntry()
            }
        }
    }

    /** @return true اگر بازیابی کامل شد. گذرواژه‌ی اشتباه یا فایل خراب → false و داده‌ی فعلی دست‌نخورده می‌ماند. */
    fun restore(ctx: Context, input: InputStream, pass: CharArray): Boolean {
        val tmp = File(ctx.cacheDir, "restore_tmp").apply { deleteRecursively(); mkdirs() }
        try {
            val dis = DataInputStream(input)
            val magic = ByteArray(4); dis.readFully(magic)
            if (!magic.contentEquals(MAGIC)) return false
            val salt = ByteArray(16); dis.readFully(salt)
            ZipInputStream(DecIn(dis, key(pass, salt))).use { zip ->
                var e = zip.nextEntry
                while (e != null) {
                    val target = File(tmp, e.name).canonicalFile
                    if (!target.path.startsWith(tmp.canonicalPath + File.separator)) return false   // جلوگیری از Zip-Slip
                    if (!e.isDirectory) { target.parentFile?.mkdirs(); target.outputStream().use { zip.copyTo(it) } }
                    e = zip.nextEntry
                }
            }
            val newDb = File(tmp, "db/${WorkspaceDatabase.FILE_NAME}")
            if (!newDb.exists()) return false
            WorkspaceDatabase.closeForRestore()
            val dbFile = ctx.getDatabasePath(WorkspaceDatabase.FILE_NAME)
            File(dbFile.path + "-wal").delete(); File(dbFile.path + "-shm").delete()
            newDb.copyTo(dbFile, overwrite = true)
            val docs = File(ctx.filesDir, "docs")
            val newDocs = File(tmp, "docs")
            docs.deleteRecursively()
            if (newDocs.exists()) newDocs.copyRecursively(docs, overwrite = true) else docs.mkdirs()
            return true
        } catch (e: Exception) {
            return false
        } finally {
            tmp.deleteRecursively()
        }
    }
}
