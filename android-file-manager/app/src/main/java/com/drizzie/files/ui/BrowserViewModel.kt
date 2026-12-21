package com.drizzie.files.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.drizzie.files.App
import com.drizzie.files.vfs.AccessDeniedException
import com.drizzie.files.vfs.VPath
import com.drizzie.files.vfs.VfsEntry
import com.drizzie.files.vfs.VfsKeys
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class SortBy(val label: String) { NAME("Nome"), SIZE("Tamanho"), DATE("Data"), TYPE("Tipo") }

data class BrowserState(
    val path: String,
    val entries: List<VfsEntry> = emptyList(),
    val loading: Boolean = true,
    val error: String? = null,
    val accessDenied: Boolean = false,
    val selected: Set<String> = emptySet(),
    val sortBy: SortBy = SortBy.NAME,
    val descending: Boolean = false,
    val showHidden: Boolean = false,
    val filter: String = "",
    val space: Pair<Long, Long>? = null,
) {
    val visible: List<VfsEntry>
        get() {
            var list = entries
            if (!showHidden) list = list.filterNot { it.isHidden }
            if (filter.isNotBlank()) list = list.filter { it.name.contains(filter, ignoreCase = true) }
            val cmp: Comparator<VfsEntry> = when (sortBy) {
                SortBy.NAME -> compareBy { it.name.lowercase() }
                SortBy.SIZE -> compareBy { it.size }
                SortBy.DATE -> compareBy { it.modified }
                SortBy.TYPE -> compareBy<VfsEntry> { it.extension }.thenBy { it.name.lowercase() }
            }
            val sorted = list.sortedWith(if (descending) cmp.reversed() else cmp)
            return sorted.sortedBy { !it.isDirectory } // pastas primeiro (ordenação estável)
        }
}

class BrowserViewModel(val vfsKey: String, startPath: String?) : ViewModel() {
    private val app = App.instance
    private val registry = app.registry

    /** Pasta mais alta permitida ao subir ("voltar" além dela fecha a tela). */
    val homePath: String
    private val _state: MutableStateFlow<BrowserState>
    val state: StateFlow<BrowserState>
    private var loadJob: Job? = null

    init {
        homePath = startPath ?: "/"
        _state = MutableStateFlow(BrowserState(path = homePath))
        state = _state
        if (startPath == null && VfsKeys.connectionId(vfsKey) != null) {
            // Conexão remota: começa na pasta definida pelo servidor/conexão
            viewModelScope.launch {
                val root = runCatching { withContext(Dispatchers.IO) { registry.get(vfsKey).rootPath } }.getOrNull()
                navigate(root ?: "/")
            }
        } else {
            refresh()
        }
    }

    val title: String get() = registry.title(vfsKey)

    fun navigate(path: String) {
        _state.update { it.copy(path = VPath.normalize(path), selected = emptySet(), filter = "") }
        refresh()
    }

    fun canGoUp(): Boolean = _state.value.path != "/"

    fun up() {
        if (canGoUp()) navigate(VPath.parent(_state.value.path))
    }

    fun refresh() {
        loadJob?.cancel()
        val path = _state.value.path
        _state.update { it.copy(loading = true, error = null, accessDenied = false) }
        loadJob = viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val vfs = try {
                        registry.get(vfsKey)
                    } catch (e: Exception) {
                        registry.invalidate(vfsKey)
                        throw e
                    }
                    val list = try {
                        vfs.list(path)
                    } catch (e: java.io.IOException) {
                        if (e is AccessDeniedException || vfsKey == VfsKeys.LOCAL || vfsKey == VfsKeys.ROOT) throw e
                        // Conexão remota pode ter caído: reconecta uma vez
                        registry.invalidate(vfsKey)
                        registry.get(vfsKey).list(path)
                    }
                    list to registry.get(vfsKey).space(path)
                }
            }
            result.onSuccess { (list, space) ->
                _state.update { it.copy(entries = list, loading = false, space = space, selected = it.selected.intersect(list.map { e -> e.path }.toSet())) }
            }.onFailure { e ->
                _state.update {
                    it.copy(
                        entries = emptyList(), loading = false,
                        error = e.message ?: e.javaClass.simpleName,
                        accessDenied = e is AccessDeniedException,
                    )
                }
            }
        }
    }

    fun toggleSelect(path: String) = _state.update {
        it.copy(selected = if (path in it.selected) it.selected - path else it.selected + path)
    }

    fun selectAll() = _state.update { it.copy(selected = it.visible.map { e -> e.path }.toSet()) }
    fun clearSelection() = _state.update { it.copy(selected = emptySet()) }
    fun setSort(s: SortBy) = _state.update {
        if (it.sortBy == s) it.copy(descending = !it.descending) else it.copy(sortBy = s, descending = false)
    }
    fun toggleHidden() = _state.update { it.copy(showHidden = !it.showHidden) }
    fun setFilter(f: String) = _state.update { it.copy(filter = f) }

    /** Executa uma ação simples (criar, renomear) e recarrega. */
    fun simpleAction(onError: (String) -> Unit, block: (com.drizzie.files.vfs.Vfs) -> Unit) {
        viewModelScope.launch {
            val r = withContext(Dispatchers.IO) { runCatching { block(registry.get(vfsKey)) } }
            r.onFailure { onError(it.message ?: "Erro") }
            refresh()
        }
    }
}
