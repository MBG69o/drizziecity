package com.drizzie.files.vfs

import com.drizzie.files.data.Connection
import com.jcraft.jsch.ChannelSftp
import com.jcraft.jsch.JSch
import com.jcraft.jsch.Session
import com.jcraft.jsch.SftpATTRS
import com.jcraft.jsch.SftpException
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.Properties

/** Cliente SFTP (SSH). Aceita senha e/ou chave privada. */
class SftpVfs(conn: Connection) : Vfs {
    private val session: Session
    private val sftp: ChannelSftp
    override val rootPath: String

    init {
        val jsch = JSch()
        if (conn.privateKey.isNotBlank()) {
            jsch.addIdentity(
                "key",
                conn.privateKey.toByteArray(),
                null,
                conn.password.takeIf { it.isNotEmpty() }?.toByteArray(),
            )
        }
        session = jsch.getSession(conn.username, conn.host, conn.port)
        if (conn.password.isNotEmpty()) session.setPassword(conn.password)
        session.setConfig(Properties().apply {
            // Aceita a chave do host na primeira conexão (como "ssh -o StrictHostKeyChecking=accept-new")
            put("StrictHostKeyChecking", "no")
            put("PreferredAuthentications", "publickey,keyboard-interactive,password")
        })
        session.timeout = 30_000
        session.connect(15_000)
        sftp = session.openChannel("sftp") as ChannelSftp
        sftp.connect(15_000)
        rootPath = VPath.normalize(conn.path.ifBlank { runCatching { sftp.home }.getOrDefault("/") })
    }

    private inline fun <T> io(block: () -> T): T = try {
        block()
    } catch (e: SftpException) {
        if (e.id == ChannelSftp.SSH_FX_PERMISSION_DENIED) throw AccessDeniedException("", e.message)
        throw IOException(e.message ?: "Erro SFTP", e)
    }

    private fun toEntry(path: String, name: String, a: SftpATTRS, isLink: Boolean = a.isLink) = VfsEntry(
        name = name,
        path = path,
        isDirectory = a.isDir,
        size = if (a.isDir) 0 else a.size,
        modified = a.mTime * 1000L,
        isLink = isLink,
        permissions = a.permissionsString,
    )

    @Synchronized
    override fun list(path: String): List<VfsEntry> = io {
        @Suppress("UNCHECKED_CAST")
        val v = sftp.ls(path) as java.util.Vector<ChannelSftp.LsEntry>
        v.filter { it.filename != "." && it.filename != ".." }.map { e ->
            val full = VPath.join(path, e.filename)
            if (e.attrs.isLink) {
                // Segue o link para saber se é pasta
                val target = runCatching { sftp.stat(full) }.getOrNull()
                if (target != null) toEntry(full, e.filename, target, isLink = true)
                else toEntry(full, e.filename, e.attrs)
            } else {
                toEntry(full, e.filename, e.attrs)
            }
        }
    }

    @Synchronized
    override fun stat(path: String): VfsEntry? = try {
        toEntry(path, VPath.name(path).ifEmpty { "/" }, sftp.stat(path))
    } catch (e: SftpException) {
        if (e.id == ChannelSftp.SSH_FX_NO_SUCH_FILE) null else throw IOException(e.message, e)
    }

    @Synchronized
    override fun mkdir(path: String) = io { sftp.mkdir(path) }

    @Synchronized
    override fun createFile(path: String) = io { sftp.put(ByteArrayInputStream(ByteArray(0)), path) }

    @Synchronized
    override fun delete(path: String) = io {
        val l = runCatching { sftp.lstat(path) }.getOrNull()
        if (l != null && l.isLink) {
            sftp.rm(path)
        } else {
            deleteRecursively(path, deleteFile = { sftp.rm(it) }, deleteDir = { sftp.rmdir(it) })
        }
    }

    @Synchronized
    override fun rename(from: String, to: String) = io { sftp.rename(from, to) }

    override fun openRead(path: String): InputStream = io { sftp.get(path) }

    override fun openWrite(path: String): OutputStream = io { sftp.put(path, ChannelSftp.OVERWRITE) }

    override fun close() {
        runCatching { sftp.disconnect() }
        runCatching { session.disconnect() }
    }
}
