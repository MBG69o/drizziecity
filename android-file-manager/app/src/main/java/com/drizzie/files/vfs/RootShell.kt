package com.drizzie.files.vfs

import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.FilterInputStream
import java.io.FilterOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.io.OutputStreamWriter
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * Shell com privilégio de superusuário (su), usado para acessar pastas que o
 * Android bloqueia (/data, /system, Android/data de outros apps, etc.).
 * Requer um aparelho com root (Magisk, KernelSU, APatch...).
 */
object RootShell {
    data class Result(val code: Int, val out: List<String>) {
        val ok get() = code == 0
        val text get() = out.joinToString("\n")
    }

    @Volatile private var available: Boolean? = null
    private var process: Process? = null
    private var writer: BufferedWriter? = null
    private var reader: BufferedReader? = null
    private val lock = Any()

    /** Verifica (e guarda em cache) se o "su" está disponível e concedido. */
    fun isAvailable(forceCheck: Boolean = false): Boolean {
        if (!forceCheck) available?.let { return it }
        val ok = try {
            val r = run("id")
            r.ok && r.text.contains("uid=0")
        } catch (_: Exception) {
            false
        }
        available = ok
        return ok
    }

    private fun ensure() {
        val p = process
        if (p != null && p.isAlive) return
        val np = ProcessBuilder("su").redirectErrorStream(true).start()
        process = np
        writer = BufferedWriter(OutputStreamWriter(np.outputStream, Charsets.UTF_8))
        reader = BufferedReader(InputStreamReader(np.inputStream, Charsets.UTF_8))
    }

    /** Executa um comando no shell root persistente. */
    fun run(command: String): Result = synchronized(lock) {
        try {
            ensure()
            val marker = "__DZ_END_" + UUID.randomUUID().toString().replace("-", "")
            val w = writer!!
            w.write(command)
            w.write("\necho \"$marker:\$?\"\n")
            w.flush()
            val out = ArrayList<String>()
            val r = reader!!
            while (true) {
                val line = r.readLine() ?: throw IOException("Shell root encerrado")
                val idx = line.indexOf(marker)
                if (idx >= 0) {
                    if (idx > 0) out.add(line.substring(0, idx))
                    val code = line.substring(idx + marker.length + 1).trim().toIntOrNull() ?: -1
                    return Result(code, out)
                }
                out.add(line)
            }
            @Suppress("UNREACHABLE_CODE")
            Result(-1, out)
        } catch (e: IOException) {
            process?.destroy()
            process = null
            throw e
        }
    }

    /** Abre um processo separado lendo um arquivo como root. */
    fun openRead(path: String): InputStream {
        val p = ProcessBuilder("su", "-c", "cat ${q(path)}").start()
        return object : FilterInputStream(p.inputStream) {
            override fun close() {
                super.close()
                p.errorStream.close()
                p.destroy()
            }
        }
    }

    /** Abre um processo separado gravando um arquivo como root. */
    fun openWrite(path: String): OutputStream {
        val p = ProcessBuilder("su", "-c", "cat > ${q(path)}").start()
        return object : FilterOutputStream(p.outputStream) {
            override fun write(b: ByteArray, off: Int, len: Int) = out.write(b, off, len)
            override fun close() {
                super.close()
                if (!p.waitFor(60, TimeUnit.SECONDS)) {
                    p.destroy()
                    throw IOException("Tempo esgotado ao gravar como root")
                }
                if (p.exitValue() != 0) {
                    val err = p.errorStream.bufferedReader().readText()
                    throw IOException("Falha ao gravar como root: $err")
                }
            }
        }
    }

    /** Coloca um argumento entre aspas simples, seguro para o shell. */
    fun q(s: String): String = "'" + s.replace("'", "'\\''") + "'"
}
