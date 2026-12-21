package com.drizzie.files.vfs

import android.os.StatFs
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.StandardCopyOption

/** Armazenamento do próprio aparelho, com as permissões normais do app. */
class LocalVfs(override val rootPath: String = "/") : Vfs {
    override val isLocalFile: Boolean get() = true

    private fun toEntry(f: File): VfsEntry {
        val isLink = try {
            Files.isSymbolicLink(f.toPath())
        } catch (_: Exception) {
            false
        }
        return VfsEntry(
            name = f.name.ifEmpty { "/" },
            path = f.absolutePath,
            isDirectory = f.isDirectory,
            size = if (f.isFile) f.length() else 0L,
            modified = f.lastModified(),
            isLink = isLink,
            permissions = buildString {
                append(if (f.canRead()) 'r' else '-')
                append(if (f.canWrite()) 'w' else '-')
                append(if (f.canExecute()) 'x' else '-')
            },
        )
    }

    override fun list(path: String): List<VfsEntry> {
        val dir = File(path)
        val children = dir.listFiles()
            ?: throw AccessDeniedException(path, "O Android não permite listar \"$path\" sem root")
        return children.map(::toEntry)
    }

    override fun stat(path: String): VfsEntry? {
        val f = File(path)
        val exists = f.exists() || Files.exists(f.toPath(), LinkOption.NOFOLLOW_LINKS)
        return if (exists) toEntry(f) else null
    }

    override fun mkdir(path: String) {
        val f = File(path)
        if (!f.mkdirs() && !f.isDirectory) throw IOException("Não foi possível criar a pasta $path")
    }

    override fun createFile(path: String) {
        if (!File(path).createNewFile()) throw IOException("Não foi possível criar o arquivo $path")
    }

    override fun delete(path: String) {
        val f = File(path)
        if (Files.isSymbolicLink(f.toPath())) {
            if (!f.delete()) throw IOException("Não foi possível apagar $path")
            return
        }
        if (!f.deleteRecursively()) throw IOException("Não foi possível apagar $path")
    }

    override fun rename(from: String, to: String) {
        val src = File(from)
        val dst = File(to)
        if (dst.exists()) throw IOException("Já existe: ${dst.name}")
        if (!src.renameTo(dst)) {
            Files.move(src.toPath(), dst.toPath(), StandardCopyOption.ATOMIC_MOVE)
        }
    }

    override fun openRead(path: String): InputStream {
        val f = File(path)
        if (!f.canRead()) throw AccessDeniedException(path)
        return FileInputStream(f)
    }

    override fun openWrite(path: String): OutputStream = FileOutputStream(File(path))

    override fun space(path: String): Pair<Long, Long>? = try {
        val s = StatFs(path)
        s.totalBytes to s.availableBytes
    } catch (_: Exception) {
        null
    }
}
