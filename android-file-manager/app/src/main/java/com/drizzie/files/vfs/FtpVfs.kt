package com.drizzie.files.vfs

import com.drizzie.files.data.Connection
import com.drizzie.files.data.Protocol
import org.apache.commons.net.ftp.FTP
import org.apache.commons.net.ftp.FTPClient
import org.apache.commons.net.ftp.FTPFile
import org.apache.commons.net.ftp.FTPReply
import org.apache.commons.net.ftp.FTPSClient
import java.io.ByteArrayInputStream
import java.io.FilterInputStream
import java.io.FilterOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** Cliente FTP / FTPS (TLS explícito). */
class FtpVfs(private val conn: Connection) : Vfs {
    private val client: FTPClient =
        if (conn.protocol == Protocol.FTPS) FTPSClient(false) else FTPClient()

    override val rootPath: String = VPath.normalize(conn.path.ifBlank { "/" })

    init {
        client.controlEncoding = "UTF-8"
        client.connectTimeout = 15_000
        client.setDefaultTimeout(30_000)
        client.connect(conn.host, conn.port)
        if (!FTPReply.isPositiveCompletion(client.replyCode)) {
            client.disconnect()
            throw IOException("Servidor recusou a conexão (${client.replyCode})")
        }
        val user = if (conn.anonymous || conn.username.isBlank()) "anonymous" else conn.username
        val pass = if (conn.anonymous || conn.username.isBlank()) "anonymous@" else conn.password
        if (!client.login(user, pass)) {
            client.disconnect()
            throw IOException("Usuário ou senha inválidos")
        }
        if (client is FTPSClient) {
            client.execPBSZ(0)
            client.execPROT("P")
        }
        // Pede UTF-8 ao servidor (ignorado se não suportar)
        runCatching { client.sendCommand("OPTS UTF8 ON") }
        client.setFileType(FTP.BINARY_FILE_TYPE)
        if (conn.passive) client.enterLocalPassiveMode() else client.enterLocalActiveMode()
    }

    private fun ensureOk(ok: Boolean, what: String) {
        if (!ok) throw IOException("$what: ${client.replyString?.trim()}")
    }

    private fun toEntry(dir: String, f: FTPFile) = VfsEntry(
        name = f.name,
        path = VPath.join(dir, f.name),
        isDirectory = f.isDirectory,
        size = if (f.isDirectory) 0 else f.size,
        modified = f.timestamp?.timeInMillis ?: 0L,
        isLink = f.isSymbolicLink,
        permissions = f.rawListing?.takeIf { it.length >= 10 && it[0] in "-dl" }?.substring(0, 10),
    )

    @Synchronized
    override fun list(path: String): List<VfsEntry> {
        val files = client.listFiles(path) ?: throw IOException("Não foi possível listar $path")
        if (files.isEmpty() && !FTPReply.isPositiveCompletion(client.replyCode)) {
            throw IOException("Erro ao listar: ${client.replyString?.trim()}")
        }
        return files.filter { it.name != "." && it.name != ".." }.map { toEntry(path, it) }
    }

    @Synchronized
    override fun stat(path: String): VfsEntry? {
        if (VPath.normalize(path) == "/") return VfsEntry("/", "/", true)
        val parent = VPath.parent(path)
        val name = VPath.name(path)
        runCatching { client.mlistFile(path) }.getOrNull()?.let {
            return VfsEntry(name, path, it.isDirectory, it.size.coerceAtLeast(0), it.timestamp?.timeInMillis ?: 0)
        }
        return client.listFiles(parent)?.firstOrNull { it.name == name }?.let { toEntry(parent, it) }
    }

    @Synchronized
    override fun mkdir(path: String) = ensureOk(client.makeDirectory(path), "Erro ao criar pasta")

    @Synchronized
    override fun createFile(path: String) =
        ensureOk(client.storeFile(path, ByteArrayInputStream(ByteArray(0))), "Erro ao criar arquivo")

    @Synchronized
    override fun delete(path: String) {
        deleteRecursively(
            path,
            deleteFile = { ensureOk(client.deleteFile(it), "Erro ao apagar") },
            deleteDir = { ensureOk(client.removeDirectory(it), "Erro ao apagar pasta") },
        )
    }

    @Synchronized
    override fun rename(from: String, to: String) = ensureOk(client.rename(from, to), "Erro ao renomear")

    override fun openRead(path: String): InputStream {
        val s = client.retrieveFileStream(path) ?: throw IOException("Erro ao abrir: ${client.replyString?.trim()}")
        return object : FilterInputStream(s) {
            override fun close() {
                super.close()
                client.completePendingCommand()
            }
        }
    }

    override fun openWrite(path: String): OutputStream {
        val s = client.storeFileStream(path) ?: throw IOException("Erro ao gravar: ${client.replyString?.trim()}")
        return object : FilterOutputStream(s) {
            override fun write(b: ByteArray, off: Int, len: Int) = out.write(b, off, len)
            override fun close() {
                super.close()
                if (!client.completePendingCommand()) {
                    throw IOException("Falha no envio: ${client.replyString?.trim()}")
                }
            }
        }
    }

    override fun close() {
        runCatching { client.logout() }
        runCatching { client.disconnect() }
    }
}
