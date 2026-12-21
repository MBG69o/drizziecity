package com.drizzie.files.vfs

import com.drizzie.files.vfs.RootShell.q
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/**
 * Sistema de arquivos completo do aparelho acessado via "su".
 * Permite ver e alterar /data, /system, /vendor, Android/data, etc.
 */
class RootVfs(override val rootPath: String = "/") : Vfs {

    private fun check(r: RootShell.Result, what: String) {
        if (!r.ok) throw IOException("$what: ${r.text.ifBlank { "código ${r.code}" }}")
    }

    override fun list(path: String): List<VfsEntry> {
        val dir = q(path)
        // %F tipo | %s tamanho | %Y modificação (s) | %A permissões | %n caminho
        val stats = RootShell.run(
            "find $dir -mindepth 1 -maxdepth 1 -exec stat -L -c '%F|%s|%Y|%A|%n' {} + 2>/dev/null"
        )
        val links = RootShell.run("find $dir -mindepth 1 -maxdepth 1 -type l 2>/dev/null")
            .out.filter { it.isNotBlank() }.toHashSet()

        if (stats.out.isEmpty()) {
            val exists = RootShell.run("[ -d $dir ]")
            if (!exists.ok) throw IOException("Pasta não encontrada: $path")
        }

        val result = ArrayList<VfsEntry>()
        val seen = HashSet<String>()
        for (line in stats.out) {
            val parts = line.split('|', limit = 5)
            if (parts.size < 5) continue
            val full = parts[4]
            seen.add(full)
            result.add(
                VfsEntry(
                    name = full.substringAfterLast('/'),
                    path = full,
                    isDirectory = parts[0] == "directory",
                    size = parts[1].toLongOrNull() ?: 0L,
                    modified = (parts[2].toLongOrNull() ?: 0L) * 1000L,
                    isLink = full in links,
                    permissions = parts[3],
                )
            )
        }
        // Links quebrados não aparecem no stat -L: mostra assim mesmo.
        for (l in links) if (l !in seen) {
            result.add(VfsEntry(l.substringAfterLast('/'), l, false, isLink = true))
        }
        return result
    }

    override fun stat(path: String): VfsEntry? {
        val r = RootShell.run("stat -L -c '%F|%s|%Y|%A' ${q(path)} 2>/dev/null")
        val line = r.out.firstOrNull() ?: return null
        if (!r.ok) return null
        val parts = line.split('|')
        if (parts.size < 4) return null
        val isLink = RootShell.run("[ -L ${q(path)} ]").ok
        return VfsEntry(
            name = VPath.name(path).ifEmpty { "/" },
            path = path,
            isDirectory = parts[0] == "directory",
            size = parts[1].toLongOrNull() ?: 0L,
            modified = (parts[2].toLongOrNull() ?: 0L) * 1000L,
            isLink = isLink,
            permissions = parts[3],
        )
    }

    override fun mkdir(path: String) = check(RootShell.run("mkdir -p ${q(path)} 2>&1"), "Erro ao criar pasta")

    override fun createFile(path: String) = check(RootShell.run("touch ${q(path)} 2>&1"), "Erro ao criar arquivo")

    override fun delete(path: String) = check(RootShell.run("rm -rf ${q(path)} 2>&1"), "Erro ao apagar")

    override fun rename(from: String, to: String) {
        if (RootShell.run("[ -e ${q(to)} ]").ok) throw IOException("Já existe: ${VPath.name(to)}")
        check(RootShell.run("mv ${q(from)} ${q(to)} 2>&1"), "Erro ao renomear")
    }

    override fun copyInternal(from: String, to: String): Boolean {
        check(RootShell.run("cp -a ${q(from)} ${q(to)} 2>&1"), "Erro ao copiar")
        return true
    }

    override fun openRead(path: String): InputStream = RootShell.openRead(path)

    override fun openWrite(path: String): OutputStream = RootShell.openWrite(path)

    /** Altera permissões (ex.: "755"). */
    fun chmod(path: String, mode: String) =
        check(RootShell.run("chmod $mode ${q(path)} 2>&1"), "Erro no chmod")

    /** Tenta remontar a partição como leitura/escrita (pode não funcionar em Android 10+ com system-as-root). */
    fun remountRw(mountPoint: String) =
        check(RootShell.run("mount -o rw,remount ${q(mountPoint)} 2>&1"), "Erro ao remontar")
}
