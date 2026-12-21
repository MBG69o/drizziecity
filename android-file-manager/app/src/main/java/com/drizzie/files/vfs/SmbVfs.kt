package com.drizzie.files.vfs

import com.drizzie.files.data.Connection
import com.hierynomus.msdtyp.AccessMask
import com.hierynomus.msfscc.FileAttributes
import com.hierynomus.mssmb2.SMB2CreateDisposition
import com.hierynomus.mssmb2.SMB2CreateOptions
import com.hierynomus.mssmb2.SMB2ShareAccess
import com.hierynomus.mssmb2.SMBApiException
import com.hierynomus.smbj.SMBClient
import com.hierynomus.smbj.SmbConfig
import com.hierynomus.smbj.auth.AuthenticationContext
import com.hierynomus.smbj.connection.Connection as SmbConnection
import com.hierynomus.smbj.session.Session
import com.hierynomus.smbj.share.DiskShare
import com.hierynomus.security.bc.BCSecurityProvider
import com.rapid7.client.dcerpc.mssrvs.ServerService
import com.rapid7.client.dcerpc.transport.SMBTransportFactories
import java.io.FilterInputStream
import java.io.FilterOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.EnumSet
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Acesso a pastas compartilhadas do Windows (SMB 2/3).
 *
 * Caminhos: "/" lista os compartilhamentos; "/Compartilhamento/pasta/arquivo".
 */
class SmbVfs(private val conn: Connection) : Vfs {
    private val client = SMBClient(
        SmbConfig.builder()
            .withSecurityProvider(BCSecurityProvider())
            .withTimeout(60, TimeUnit.SECONDS)
            .withSoTimeout(60, TimeUnit.SECONDS)
            .withMultiProtocolNegotiate(true)
            .build()
    )
    private val connection: SmbConnection = client.connect(conn.host, conn.port)
    private val session: Session = connection.authenticate(
        if (conn.anonymous || conn.username.isBlank()) AuthenticationContext.anonymous()
        else AuthenticationContext(conn.username, conn.password.toCharArray(), conn.domain.ifBlank { null })
    )
    private val shares = ConcurrentHashMap<String, DiskShare>()

    override val rootPath: String = conn.path.trim('/', '\\').let { if (it.isEmpty()) "/" else "/$it" }

    private fun split(path: String): Pair<String, String> {
        val n = VPath.normalize(path).trimStart('/')
        val share = n.substringBefore('/')
        val rest = if (n.contains('/')) n.substringAfter('/') else ""
        return share to rest.replace('/', '\\')
    }

    private fun share(name: String): DiskShare = shares.getOrPut(name) {
        session.connectShare(name) as? DiskShare ?: throw IOException("\"$name\" não é uma pasta compartilhada")
    }

    private inline fun <T> io(block: () -> T): T = try {
        block()
    } catch (e: SMBApiException) {
        val msg = e.status.name
        if (msg.contains("ACCESS_DENIED")) throw AccessDeniedException("", "Acesso negado pelo Windows")
        throw IOException("Erro SMB: $msg", e)
    }

    private fun listShares(): List<VfsEntry> {
        val names = try {
            val transport = SMBTransportFactories.SRVSVC.getTransport(session)
            ServerService(transport).shares1
                .filter { it.type and 0x0FFFFFFF == 0 } // apenas discos
                .map { it.netName }
        } catch (e: Exception) {
            throw IOException(
                "Não foi possível listar os compartilhamentos. Informe o nome do " +
                    "compartilhamento no campo \"Pasta/Compartilhamento\" da conexão.", e
            )
        }
        return names.filterNot { it.endsWith("$") }.map { VfsEntry(it, "/$it", true) }
    }

    @Synchronized
    override fun list(path: String): List<VfsEntry> = io {
        val (shareName, rel) = split(path)
        if (shareName.isEmpty()) return listShares()
        val dir = VPath.normalize(path)
        share(shareName).list(rel).filter { it.fileName != "." && it.fileName != ".." }.map {
            val isDir = it.fileAttributes and FileAttributes.FILE_ATTRIBUTE_DIRECTORY.value != 0L
            VfsEntry(
                name = it.fileName,
                path = VPath.join(dir, it.fileName),
                isDirectory = isDir,
                size = if (isDir) 0 else it.endOfFile,
                modified = it.lastWriteTime.toEpochMillis(),
            )
        }
    }

    @Synchronized
    override fun stat(path: String): VfsEntry? {
        val (shareName, rel) = split(path)
        if (shareName.isEmpty()) return VfsEntry("/", "/", true)
        if (rel.isEmpty()) return VfsEntry(shareName, "/$shareName", true)
        return try {
            val info = share(shareName).getFileInformation(rel)
            val isDir = info.standardInformation.isDirectory
            VfsEntry(
                name = VPath.name(path),
                path = VPath.normalize(path),
                isDirectory = isDir,
                size = if (isDir) 0 else info.standardInformation.endOfFile,
                modified = info.basicInformation.lastWriteTime.toEpochMillis(),
            )
        } catch (e: SMBApiException) {
            null
        }
    }

    @Synchronized
    override fun mkdir(path: String) = io {
        val (s, rel) = split(path)
        share(s).mkdir(rel)
    }

    @Synchronized
    override fun createFile(path: String) = io {
        val (s, rel) = split(path)
        share(s).openFile(
            rel, EnumSet.of(AccessMask.GENERIC_WRITE), null, SMB2ShareAccess.ALL,
            SMB2CreateDisposition.FILE_CREATE, null
        ).close()
    }

    @Synchronized
    override fun delete(path: String) = io {
        val (s, rel) = split(path)
        val sh = share(s)
        if (sh.folderExists(rel)) sh.rmdir(rel, true) else sh.rm(rel)
    }

    @Synchronized
    override fun rename(from: String, to: String) = io {
        val (s, relFrom) = split(from)
        val (s2, relTo) = split(to)
        if (s != s2) throw IOException("Não é possível mover entre compartilhamentos diferentes")
        val sh = share(s)
        val isDir = sh.folderExists(relFrom)
        val entry = if (isDir) {
            sh.openDirectory(
                relFrom, EnumSet.of(AccessMask.DELETE, AccessMask.GENERIC_READ), null,
                SMB2ShareAccess.ALL, SMB2CreateDisposition.FILE_OPEN, null
            )
        } else {
            sh.openFile(
                relFrom, EnumSet.of(AccessMask.DELETE, AccessMask.GENERIC_READ), null,
                SMB2ShareAccess.ALL, SMB2CreateDisposition.FILE_OPEN, null
            )
        }
        entry.use { it.rename(relTo, false) }
    }

    override fun openRead(path: String): InputStream = io {
        val (s, rel) = split(path)
        val f = synchronized(this) {
            share(s).openFile(
                rel, EnumSet.of(AccessMask.GENERIC_READ), null, SMB2ShareAccess.ALL,
                SMB2CreateDisposition.FILE_OPEN, EnumSet.of(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)
            )
        }
        object : FilterInputStream(f.inputStream) {
            override fun close() {
                super.close()
                f.close()
            }
        }
    }

    override fun openWrite(path: String): OutputStream = io {
        val (s, rel) = split(path)
        val f = synchronized(this) {
            share(s).openFile(
                rel, EnumSet.of(AccessMask.GENERIC_WRITE), null, SMB2ShareAccess.ALL,
                SMB2CreateDisposition.FILE_OVERWRITE_IF, EnumSet.of(SMB2CreateOptions.FILE_NON_DIRECTORY_FILE)
            )
        }
        object : FilterOutputStream(f.outputStream) {
            override fun write(b: ByteArray, off: Int, len: Int) = out.write(b, off, len)
            override fun close() {
                super.close()
                f.close()
            }
        }
    }

    override fun close() {
        shares.values.forEach { runCatching { it.close() } }
        runCatching { session.close() }
        runCatching { connection.close() }
        runCatching { client.close() }
    }
}
