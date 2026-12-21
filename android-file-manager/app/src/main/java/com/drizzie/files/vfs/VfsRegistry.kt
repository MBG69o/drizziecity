package com.drizzie.files.vfs

import com.drizzie.files.data.ConnectionStore
import com.drizzie.files.data.Protocol
import java.io.IOException

/**
 * Identifica um sistema de arquivos: "local", "root" ou "conn:<id>".
 */
object VfsKeys {
    const val LOCAL = "local"
    const val ROOT = "root"
    fun connection(id: String) = "conn:$id"
    fun connectionId(key: String) = key.removePrefix("conn:").takeIf { key.startsWith("conn:") }
}

/**
 * Cria e mantém em cache as instâncias usadas pela navegação. Transferências pedem
 * instâncias novas ([create]) para não disputar a mesma conexão com a tela.
 */
class VfsRegistry(private val connections: ConnectionStore) {
    private val cache = HashMap<String, Vfs>()

    fun title(key: String): String = when (key) {
        VfsKeys.LOCAL -> "Armazenamento"
        VfsKeys.ROOT -> "Root (/)"
        else -> VfsKeys.connectionId(key)?.let { connections.get(it)?.displayName } ?: key
    }

    /** Instância nova e independente (bloqueante: chame em Dispatchers.IO). */
    fun create(key: String): Vfs = when (key) {
        VfsKeys.LOCAL -> LocalVfs()
        VfsKeys.ROOT -> {
            if (!RootShell.isAvailable()) throw IOException("Root não disponível ou acesso negado ao app")
            RootVfs()
        }
        else -> {
            val id = VfsKeys.connectionId(key) ?: throw IOException("Local desconhecido: $key")
            val c = connections.get(id) ?: throw IOException("Conexão não encontrada")
            when (c.protocol) {
                Protocol.FTP, Protocol.FTPS -> FtpVfs(c)
                Protocol.SFTP -> SftpVfs(c)
                Protocol.SMB -> SmbVfs(c)
            }
        }
    }

    /** Instância compartilhada para navegação. */
    @Synchronized
    fun get(key: String): Vfs = cache.getOrPut(key) { create(key) }

    /** Descarta a instância em cache (por exemplo após queda de conexão). */
    @Synchronized
    fun invalidate(key: String) {
        cache.remove(key)?.let { runCatching { it.close() } }
    }
}
