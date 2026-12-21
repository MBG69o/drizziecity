package com.drizzie.files.vfs

import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** Um item (arquivo ou pasta) em qualquer sistema de arquivos suportado. */
data class VfsEntry(
    val name: String,
    val path: String,
    val isDirectory: Boolean,
    val size: Long = 0L,
    val modified: Long = 0L,
    val isLink: Boolean = false,
    val permissions: String? = null,
) {
    val isHidden: Boolean get() = name.startsWith(".")
    val extension: String get() = if (isDirectory) "" else name.substringAfterLast('.', "").lowercase()
}

class AccessDeniedException(path: String, message: String? = null) :
    IOException(message ?: "Acesso negado: $path")

/**
 * Sistema de arquivos virtual. Todos os caminhos usam "/" como separador e são absolutos
 * em relação à raiz do sistema (por exemplo "/pasta/arquivo.txt").
 *
 * As implementações são bloqueantes: chame sempre a partir de Dispatchers.IO.
 */
interface Vfs : Closeable {
    /** Raiz onde a navegação começa. */
    val rootPath: String

    /** Se arquivos podem ser abertos diretamente por outros apps (sem copiar para o cache). */
    val isLocalFile: Boolean get() = false

    fun list(path: String): List<VfsEntry>
    fun stat(path: String): VfsEntry?
    fun mkdir(path: String)
    fun createFile(path: String)
    /** Apaga arquivo ou pasta (recursivamente). */
    fun delete(path: String)
    fun rename(from: String, to: String)
    fun openRead(path: String): InputStream
    fun openWrite(path: String): OutputStream

    /** Cópia dentro do mesmo sistema, quando há um atalho mais rápido. Retorna false se não suportado. */
    fun copyInternal(from: String, to: String): Boolean = false

    /** Espaço total/livre do volume que contém o caminho, se conhecido. */
    fun space(path: String): Pair<Long, Long>? = null

    override fun close() {}
}

object VPath {
    fun normalize(path: String): String {
        val parts = ArrayDeque<String>()
        for (p in path.split('/')) {
            when (p) {
                "", "." -> {}
                ".." -> parts.removeLastOrNull()
                else -> parts.addLast(p)
            }
        }
        return "/" + parts.joinToString("/")
    }

    fun join(dir: String, name: String): String =
        if (dir.endsWith("/")) dir + name else "$dir/$name"

    fun parent(path: String): String {
        val n = normalize(path)
        if (n == "/") return "/"
        val i = n.lastIndexOf('/')
        return if (i <= 0) "/" else n.substring(0, i)
    }

    fun name(path: String): String = normalize(path).substringAfterLast('/')

    fun isAncestor(ancestor: String, path: String): Boolean {
        val a = normalize(ancestor)
        val p = normalize(path)
        return p == a || p.startsWith(if (a == "/") "/" else "$a/")
    }
}

/** Apaga recursivamente usando apenas list/delete de arquivo único. */
internal fun Vfs.deleteRecursively(path: String, deleteFile: (String) -> Unit, deleteDir: (String) -> Unit) {
    val e = stat(path) ?: return
    if (e.isDirectory && !e.isLink) {
        for (child in list(path)) deleteRecursively(child.path, deleteFile, deleteDir)
        deleteDir(path)
    } else {
        deleteFile(path)
    }
}
