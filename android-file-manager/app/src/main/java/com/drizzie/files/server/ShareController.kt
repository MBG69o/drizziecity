package com.drizzie.files.server

import android.content.Context
import com.drizzie.files.service.KeepAlive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.File

data class ShareStatus(
    val running: Boolean = false,
    val port: Int = 8080,
    val rootPath: String = "",
    val urls: List<String> = emptyList(),
    val error: String? = null,
)

/** Liga/desliga o servidor Wi-Fi e mantém o estado para a interface. */
class ShareController(private val context: Context) {
    private var server: WifiShareServer? = null
    private val _status = MutableStateFlow(ShareStatus())
    val status: StateFlow<ShareStatus> = _status

    @Synchronized
    fun start(root: File, port: Int, password: String?, readOnly: Boolean) {
        stop()
        try {
            val s = WifiShareServer(port, root, password?.takeIf { it.isNotBlank() }, readOnly)
            s.start(30_000, false)
            server = s
            val urls = WifiShareServer.localAddresses().map { "http://$it:$port/" }
            _status.value = ShareStatus(true, port, root.absolutePath, urls)
            KeepAlive.acquire(context, KEY, "Compartilhando via Wi-Fi na porta $port")
        } catch (e: Exception) {
            _status.value = ShareStatus(false, port, root.absolutePath, error = e.message ?: "Erro ao iniciar")
        }
    }

    @Synchronized
    fun stop() {
        server?.stop()
        server = null
        _status.value = _status.value.copy(running = false, urls = emptyList())
        KeepAlive.release(context, KEY)
    }

    private companion object {
        const val KEY = "wifi-share"
    }
}
