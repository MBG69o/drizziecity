package com.drizziecity.monitor

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.IBinder
import androidx.annotation.Keep
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import rikka.shizuku.Shizuku
import java.io.BufferedReader
import java.io.OutputStream
import java.util.UUID
import kotlin.system.exitProcess

/** Roda no processo do Shizuku, com as permissões do ADB (uid shell). */
@Keep
class ShellService : IShellService.Stub() {
    override fun destroy() { exitProcess(0) }

    override fun exec(command: String): String {
        val p = ProcessBuilder("sh", "-c", command)
            .redirectError(ProcessBuilder.Redirect.to(java.io.File("/dev/null")))
            .start()
        p.outputStream.close()
        val out = p.inputStream.bufferedReader().readText()
        p.waitFor()
        return out.take(200_000) // limite de uma transação do Binder
    }
}

enum class ShellState { SHIZUKU_MISSING, SHIZUKU_STOPPED, NEEDS_PERMISSION, CONNECTING, SHIZUKU, ROOT }

/** Acesso avançado: Shizuku ou root. Sem ele o Android não expõe FPS nem uso por núcleo. */
object Shell {
    private lateinit var app: Context
    private val _state = MutableStateFlow(ShellState.SHIZUKU_MISSING)
    val state: StateFlow<ShellState> = _state

    @Volatile private var service: IShellService? = null
    @Volatile private var root: RootShell? = null

    val ready get() = root != null || service != null

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder?) {
            service = binder?.takeIf { it.pingBinder() }?.let { IShellService.Stub.asInterface(it) }
            refresh()
        }
        override fun onServiceDisconnected(name: ComponentName) { service = null; refresh() }
    }

    private val args by lazy {
        Shizuku.UserServiceArgs(ComponentName(app.packageName, ShellService::class.java.name))
            .daemon(false).processNameSuffix("shell").version(BuildConfig.VERSION_CODE)
    }

    fun init(context: Context) {
        app = context.applicationContext
        Shizuku.addBinderReceivedListenerSticky { refresh() }
        Shizuku.addBinderDeadListener { service = null; refresh() }
        Shizuku.addRequestPermissionResultListener { _, _ -> refresh() }
        refresh()
    }

    fun refresh() {
        _state.value = when {
            root != null -> ShellState.ROOT
            service != null -> ShellState.SHIZUKU
            !Shizuku.pingBinder() ->
                if (shizukuInstalled()) ShellState.SHIZUKU_STOPPED else ShellState.SHIZUKU_MISSING
            !granted() -> ShellState.NEEDS_PERMISSION
            else -> {
                runCatching { Shizuku.bindUserService(args, connection) }
                ShellState.CONNECTING
            }
        }
    }

    private fun granted() = runCatching {
        !Shizuku.isPreV11() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    }.getOrDefault(false)

    private fun shizukuInstalled() =
        runCatching { app.packageManager.getPackageInfo(SHIZUKU_PKG, 0) }.isSuccess

    fun requestShizuku() { runCatching { Shizuku.requestPermission(1) } }

    /** Bloqueante: o gerenciador de root pode pedir confirmação ao usuário. */
    fun tryRoot(): Boolean {
        if (root != null) return true
        val r = runCatching { RootShell() }.getOrNull() ?: return false
        if (r.exec("id -u")?.trim() != "0") { r.close(); return false }
        root = r
        refresh()
        return true
    }

    /** Bloqueante. Devolve null quando não há acesso ou o comando não pôde ser enviado. */
    fun exec(cmd: String): String? {
        root?.let { r ->
            r.exec(cmd)?.let { return it }
            root = null; r.close(); refresh()
        }
        return try {
            service?.exec(cmd)
        } catch (_: Exception) {
            null
        }
    }

    const val SHIZUKU_PKG = "moe.shizuku.privileged.api"
}

/** Um único processo `su` reaproveitado, para não abrir um pedido de root a cada leitura. */
private class RootShell {
    private val process: Process = ProcessBuilder("su")
        .redirectError(ProcessBuilder.Redirect.to(java.io.File("/dev/null"))).start()
    private val input: OutputStream = process.outputStream
    private val output: BufferedReader = process.inputStream.bufferedReader()

    @Synchronized
    fun exec(cmd: String): String? = try {
        val mark = "END-" + UUID.randomUUID()
        input.write("($cmd\n) </dev/null\necho; echo $mark\n".toByteArray())
        input.flush()
        val sb = StringBuilder()
        var ended = false
        while (true) {
            val line = output.readLine() ?: break
            if (line == mark) { ended = true; break }
            sb.append(line).append('\n')
        }
        if (ended) sb.toString().removeSuffix("\n") else null
    } catch (_: java.io.IOException) {
        null
    }

    fun close() { process.destroy() }
}
