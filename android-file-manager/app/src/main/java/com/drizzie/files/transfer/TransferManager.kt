package com.drizzie.files.transfer

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.drizzie.files.service.KeepAlive
import com.drizzie.files.vfs.LocalVfs
import com.drizzie.files.vfs.VPath
import com.drizzie.files.vfs.Vfs
import com.drizzie.files.vfs.VfsEntry
import com.drizzie.files.vfs.VfsRegistry
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.coroutines.coroutineContext

/** Itens copiados/recortados aguardando "Colar". */
data class Clip(val vfsKey: String, val paths: List<String>, val cut: Boolean)

data class TransferState(
    val title: String,
    val currentName: String = "",
    val doneBytes: Long = 0,
    val totalBytes: Long = 0,
    val doneItems: Int = 0,
    val totalItems: Int = 0,
) {
    val fraction: Float? get() = if (totalBytes > 0) (doneBytes.toFloat() / totalBytes).coerceIn(0f, 1f) else null
}

/** Resultado de uma operação, para mostrar uma mensagem e atualizar as listas. */
data class TransferEvent(val message: String, val changedKeys: Set<String>, val openFile: File? = null, val error: Boolean = false)

/**
 * Executa operações demoradas (copiar, mover, compactar, enviar, baixar) em segundo plano,
 * funcionando entre quaisquer sistemas: local ⇄ root ⇄ FTP ⇄ SFTP ⇄ SMB.
 */
class TransferManager(private val context: Context, private val registry: VfsRegistry) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var job: Job? = null

    private val _state = MutableStateFlow<TransferState?>(null)
    val state: StateFlow<TransferState?> = _state

    private val _events = MutableSharedFlow<TransferEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<TransferEvent> = _events

    val clipboard = MutableStateFlow<Clip?>(null)

    val busy: Boolean get() = job?.isActive == true

    fun cancel() {
        job?.cancel()
    }

    private fun launch(title: String, changed: Set<String>, block: suspend () -> String) {
        if (busy) {
            _events.tryEmit(TransferEvent("Aguarde a operação atual terminar", emptySet(), error = true))
            return
        }
        val id = UUID.randomUUID().toString()
        _state.value = TransferState(title)
        KeepAlive.acquire(context, id, title)
        job = scope.launch {
            try {
                val msg = block()
                _events.emit(TransferEvent(msg, changed))
            } catch (e: kotlinx.coroutines.CancellationException) {
                _events.tryEmit(TransferEvent("Operação cancelada", changed, error = true))
            } catch (e: Throwable) {
                _events.emit(TransferEvent("Erro: ${e.message ?: e.javaClass.simpleName}", changed, error = true))
            } finally {
                _state.value = null
                KeepAlive.release(context, id)
            }
        }
    }

    // ------------------------------------------------------------------ copiar / mover

    fun paste(dstKey: String, dstDir: String) {
        val clip = clipboard.value ?: return
        if (clip.cut) clipboard.value = null
        copy(clip.vfsKey, clip.paths, dstKey, dstDir, move = clip.cut)
    }

    fun copy(srcKey: String, paths: List<String>, dstKey: String, dstDir: String, move: Boolean) {
        val verb = if (move) "Movendo" else "Copiando"
        launch("$verb ${paths.size} item(s)", setOf(srcKey, dstKey)) {
            for (p in paths) {
                if (srcKey == dstKey && VPath.isAncestor(p, dstDir)) {
                    throw IllegalArgumentException("Não é possível colocar uma pasta dentro dela mesma")
                }
            }
            // Mover dentro do mesmo sistema: apenas renomeia.
            if (move && srcKey == dstKey) {
                val vfs = registry.create(srcKey)
                val left = vfs.use { v ->
                    paths.filterNot { p ->
                        if (VPath.parent(p) == VPath.normalize(dstDir)) return@filterNot true
                        runCatching { v.rename(p, uniqueName(v, dstDir, VPath.name(p))) }.isSuccess
                    }
                }
                if (left.isEmpty()) return@launch "${paths.size} item(s) movido(s)"
                copyBetween(srcKey, left, dstKey, dstDir, move = true)
            } else {
                copyBetween(srcKey, paths, dstKey, dstDir, move)
            }
            if (move) "${paths.size} item(s) movido(s)" else "${paths.size} item(s) copiado(s)"
        }
    }

    private suspend fun copyBetween(srcKey: String, paths: List<String>, dstKey: String, dstDir: String, move: Boolean) {
        val src = registry.create(srcKey)
        val dst = if (srcKey == dstKey && src is LocalVfs) src else registry.create(dstKey)
        try {
            val entries = paths.mapNotNull { src.stat(it) }
            val total = entries.sumOf { measure(src, it) }
            _state.value = _state.value?.copy(totalBytes = total, totalItems = entries.size)
            for (e in entries) {
                coroutineContext.ensureActive()
                val target = uniqueName(dst, dstDir, e.name)
                if (srcKey == dstKey && src.copyInternal(e.path, target)) {
                    _state.value = _state.value?.let { it.copy(doneBytes = it.doneBytes + measure(src, e)) }
                } else {
                    copyTree(src, e, dst, target)
                }
                if (move) src.delete(e.path)
                _state.value = _state.value?.let { it.copy(doneItems = it.doneItems + 1) }
            }
        } finally {
            src.close()
            if (dst !== src) dst.close()
        }
    }

    private suspend fun measure(v: Vfs, e: VfsEntry): Long {
        coroutineContext.ensureActive()
        if (!e.isDirectory || e.isLink) return e.size
        return runCatching { v.list(e.path) }.getOrDefault(emptyList()).sumOf { measure(v, it) }
    }

    private suspend fun copyTree(src: Vfs, e: VfsEntry, dst: Vfs, target: String) {
        coroutineContext.ensureActive()
        if (e.isDirectory) {
            dst.mkdir(target)
            for (child in src.list(e.path)) copyTree(src, child, dst, VPath.join(target, child.name))
        } else {
            _state.value = _state.value?.copy(currentName = e.name)
            src.openRead(e.path).use { input -> dst.openWrite(target).use { out -> pump(input, out) } }
        }
    }

    private suspend fun pump(input: InputStream, out: OutputStream) {
        val buf = ByteArray(256 * 1024)
        var lastUpdate = 0L
        var pending = 0L
        while (true) {
            coroutineContext.ensureActive()
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            pending += n
            val now = System.currentTimeMillis()
            if (now - lastUpdate > 150) {
                val add = pending
                _state.value = _state.value?.let { it.copy(doneBytes = it.doneBytes + add) }
                pending = 0
                lastUpdate = now
            }
        }
        val add = pending
        _state.value = _state.value?.let { it.copy(doneBytes = it.doneBytes + add) }
    }

    /** "foto.jpg" → "foto (2).jpg" se já existir. */
    private fun uniqueName(v: Vfs, dir: String, name: String): String {
        var candidate = VPath.join(dir, name)
        if (v.stat(candidate) == null) return candidate
        val base = name.substringBeforeLast('.', name)
        val ext = if (name.contains('.') && !name.startsWith(".")) "." + name.substringAfterLast('.') else ""
        var i = 2
        while (true) {
            candidate = VPath.join(dir, "$base ($i)$ext")
            if (v.stat(candidate) == null) return candidate
            i++
        }
    }

    // ------------------------------------------------------------------ apagar

    fun delete(key: String, paths: List<String>) {
        launch("Apagando ${paths.size} item(s)", setOf(key)) {
            registry.create(key).use { v ->
                _state.value = _state.value?.copy(totalItems = paths.size)
                paths.forEachIndexed { i, p ->
                    coroutineContext.ensureActive()
                    _state.value = _state.value?.copy(currentName = VPath.name(p), doneItems = i)
                    v.delete(p)
                }
            }
            "${paths.size} item(s) apagado(s)"
        }
    }

    // ------------------------------------------------------------------ zip

    fun compress(key: String, paths: List<String>, dstDir: String, zipName: String) {
        launch("Compactando", setOf(key)) {
            registry.create(key).use { v ->
                val entries = paths.mapNotNull { v.stat(it) }
                _state.value = _state.value?.copy(totalBytes = entries.sumOf { measure(v, it) })
                val target = uniqueName(v, dstDir, if (zipName.endsWith(".zip")) zipName else "$zipName.zip")
                // Segunda instância para gravar enquanto a primeira lê (FTP/SFTP não fazem os dois juntos)
                val writer = if (v is LocalVfs) v else registry.create(key)
                try {
                    ZipOutputStream(writer.openWrite(target).buffered()).use { zip ->
                        for (e in entries) addToZip(v, e, e.name, zip)
                    }
                } finally {
                    if (writer !== v) writer.close()
                }
                "Criado ${VPath.name(target)}"
            }
        }
    }

    private suspend fun addToZip(v: Vfs, e: VfsEntry, name: String, zip: ZipOutputStream) {
        coroutineContext.ensureActive()
        if (e.isDirectory) {
            zip.putNextEntry(ZipEntry("$name/").apply { time = e.modified })
            zip.closeEntry()
            for (c in v.list(e.path)) addToZip(v, c, "$name/${c.name}", zip)
        } else {
            _state.value = _state.value?.copy(currentName = e.name)
            zip.putNextEntry(ZipEntry(name).apply { time = e.modified })
            v.openRead(e.path).use { pump(it, zip) }
            zip.closeEntry()
        }
    }

    fun extract(key: String, zipPath: String, dstDir: String) {
        launch("Extraindo ${VPath.name(zipPath)}", setOf(key)) {
            val reader = registry.create(key)
            val writer = if (reader is LocalVfs) reader else registry.create(key)
            try {
                val folder = uniqueName(writer, dstDir, VPath.name(zipPath).substringBeforeLast('.'))
                writer.mkdir(folder)
                _state.value = _state.value?.copy(totalBytes = reader.stat(zipPath)?.size ?: 0)
                var count = 0
                ZipInputStream(reader.openRead(zipPath).buffered()).use { zip ->
                    while (true) {
                        coroutineContext.ensureActive()
                        val entry = zip.nextEntry ?: break
                        val out = VPath.normalize(VPath.join(folder, entry.name))
                        // Proteção contra "zip slip"
                        if (!VPath.isAncestor(folder, out)) continue
                        if (entry.isDirectory) {
                            writer.mkdir(out)
                        } else {
                            ensureDirs(writer, VPath.parent(out))
                            _state.value = _state.value?.copy(currentName = VPath.name(out))
                            writer.openWrite(out).use { pump(zip, it) }
                            count++
                        }
                    }
                }
                "$count arquivo(s) extraído(s) em ${VPath.name(folder)}"
            } finally {
                reader.close()
                if (writer !== reader) writer.close()
            }
        }
    }

    private fun ensureDirs(v: Vfs, dir: String) {
        if (dir == "/" || v.stat(dir) != null) return
        ensureDirs(v, VPath.parent(dir))
        v.mkdir(dir)
    }

    // ------------------------------------------------------------------ importar / abrir

    /** Copia arquivos escolhidos no seletor do sistema (ou recebidos de outro app) para [dstDir]. */
    fun importUris(uris: List<Uri>, dstKey: String, dstDir: String) {
        launch("Enviando ${uris.size} arquivo(s)", setOf(dstKey)) {
            registry.create(dstKey).use { dst ->
                val cr = context.contentResolver
                val infos = uris.map { u ->
                    var name = u.lastPathSegment?.substringAfterLast('/') ?: "arquivo"
                    var size = 0L
                    cr.query(u, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
                        ?.use { c ->
                            if (c.moveToFirst()) {
                                c.getString(0)?.let { name = it }
                                if (!c.isNull(1)) size = c.getLong(1)
                            }
                        }
                    Triple(u, name, size)
                }
                _state.value = _state.value?.copy(totalBytes = infos.sumOf { it.third }, totalItems = infos.size)
                infos.forEachIndexed { i, (u, name, _) ->
                    _state.value = _state.value?.copy(currentName = name, doneItems = i)
                    val target = uniqueName(dst, dstDir, name)
                    (cr.openInputStream(u) ?: error("Não foi possível ler $name")).use { input ->
                        dst.openWrite(target).use { pump(input, it) }
                    }
                }
            }
            "${uris.size} arquivo(s) enviado(s)"
        }
    }

    /** Baixa um arquivo remoto (ou protegido) para o cache e avisa para abri-lo. */
    fun downloadForOpen(key: String, entry: VfsEntry) {
        if (busy) return
        val id = UUID.randomUUID().toString()
        _state.value = TransferState("Abrindo ${entry.name}", entry.name, totalBytes = entry.size, totalItems = 1)
        KeepAlive.acquire(context, id, "Baixando ${entry.name}")
        job = scope.launch {
            try {
                val dir = File(context.cacheDir, "open/" + UUID.randomUUID()).apply { mkdirs() }
                val out = File(dir, entry.name)
                registry.create(key).use { v ->
                    v.openRead(entry.path).use { input -> out.outputStream().use { pump(input, it) } }
                }
                _events.emit(TransferEvent("", emptySet(), openFile = out))
            } catch (e: kotlinx.coroutines.CancellationException) {
                _events.tryEmit(TransferEvent("Cancelado", emptySet(), error = true))
            } catch (e: Throwable) {
                _events.emit(TransferEvent("Erro ao abrir: ${e.message}", emptySet(), error = true))
            } finally {
                _state.value = null
                KeepAlive.release(context, id)
            }
        }
    }

    /** Limpa arquivos temporários de aberturas anteriores. */
    fun clearOpenCache() {
        scope.launch { File(context.cacheDir, "open").deleteRecursively() }
    }
}
