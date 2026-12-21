package com.drizzie.files.ui

import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.DriveFileMove
import androidx.compose.material.icons.automirrored.filled.Sort
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentCut
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.drizzie.files.App
import com.drizzie.files.transfer.Clip
import com.drizzie.files.util.Format
import com.drizzie.files.util.openWithSystem
import com.drizzie.files.util.shareFiles
import com.drizzie.files.vfs.RootVfs
import com.drizzie.files.vfs.VPath
import com.drizzie.files.vfs.VfsEntry
import com.drizzie.files.vfs.VfsKeys
import java.io.File

private sealed interface Dialog {
    data object NewFolder : Dialog
    data object NewFile : Dialog
    data class Rename(val entry: VfsEntry) : Dialog
    data class Delete(val paths: List<String>) : Dialog
    data class Zip(val paths: List<String>) : Dialog
    data class Info(val entry: VfsEntry) : Dialog
    data class Chmod(val entry: VfsEntry) : Dialog
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun BrowserScreen(
    vfsKey: String,
    startPath: String?,
    pendingImport: List<Uri>,
    onImportHandled: () -> Unit,
    onOpenRoot: (String) -> Unit,
    onClose: () -> Unit,
) {
    val ctx = LocalContext.current
    val app = App.instance
    val tm = app.transfers
    val vm: BrowserViewModel = viewModel(key = "$vfsKey|$startPath") { BrowserViewModel(vfsKey, startPath) }
    val st by vm.state.collectAsStateWithLifecycle()
    val clip by tm.clipboard.collectAsStateWithLifecycle()

    var dialog by remember { mutableStateOf<Dialog?>(null) }
    var searching by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var sortMenu by remember { mutableStateOf(false) }
    var fabMenu by remember { mutableStateOf(false) }
    val selecting = st.selected.isNotEmpty()
    val toast = { m: String -> Toast.makeText(ctx, m, Toast.LENGTH_LONG).show() }

    // Recarrega quando uma operação termina neste sistema de arquivos
    LaunchedEffect(vfsKey) {
        tm.events.collect { if (vfsKey in it.changedKeys) vm.refresh() }
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) tm.importUris(uris, vfsKey, st.path)
    }

    BackHandler {
        when {
            selecting -> vm.clearSelection()
            searching -> { searching = false; vm.setFilter("") }
            vm.canGoUp() -> vm.up()
            else -> onClose()
        }
    }

    fun open(e: VfsEntry) {
        if (e.isDirectory) {
            vm.navigate(e.path); return
        }
        val f = File(e.path)
        if (vfsKey == VfsKeys.LOCAL && f.canRead()) openWithSystem(ctx, f)
        else tm.downloadForOpen(vfsKey, e)
    }

    val selectedEntries = st.entries.filter { it.path in st.selected }

    Scaffold(
        topBar = {
            if (selecting) {
                TopAppBar(
                    navigationIcon = { IconButton(onClick = vm::clearSelection) { Icon(Icons.Filled.Close, "Cancelar") } },
                    title = { Text("${st.selected.size} selecionado(s)") },
                    actions = {
                        IconButton(onClick = {
                            tm.clipboard.value = Clip(vfsKey, st.selected.toList(), cut = false)
                            vm.clearSelection(); toast("Copiado. Vá até o destino e toque em Colar.")
                        }) { Icon(Icons.Filled.ContentCopy, "Copiar") }
                        IconButton(onClick = {
                            tm.clipboard.value = Clip(vfsKey, st.selected.toList(), cut = true)
                            vm.clearSelection(); toast("Recortado. Vá até o destino e toque em Colar.")
                        }) { Icon(Icons.Filled.ContentCut, "Recortar") }
                        IconButton(onClick = { dialog = Dialog.Delete(st.selected.toList()) }) {
                            Icon(Icons.Filled.Delete, "Apagar")
                        }
                        IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, "Mais") }
                        DropdownMenu(menu, { menu = false }) {
                            DropdownMenuItem(text = { Text("Selecionar tudo") }, onClick = { menu = false; vm.selectAll() })
                            if (selectedEntries.size == 1) {
                                val e = selectedEntries[0]
                                DropdownMenuItem(text = { Text("Renomear") }, onClick = { menu = false; dialog = Dialog.Rename(e) })
                                DropdownMenuItem(text = { Text("Propriedades") }, onClick = { menu = false; dialog = Dialog.Info(e) })
                                if (e.extension == "zip" || e.extension == "apk" || e.extension == "jar") {
                                    DropdownMenuItem(text = { Text("Extrair aqui") }, onClick = {
                                        menu = false; vm.clearSelection(); tm.extract(vfsKey, e.path, st.path)
                                    })
                                }
                                if (vfsKey == VfsKeys.ROOT) {
                                    DropdownMenuItem(text = { Text("Permissões (chmod)") }, onClick = { menu = false; dialog = Dialog.Chmod(e) })
                                }
                                if (!e.isDirectory && vfsKey != VfsKeys.LOCAL) {
                                    DropdownMenuItem(text = { Text("Abrir / baixar") }, onClick = {
                                        menu = false; vm.clearSelection(); tm.downloadForOpen(vfsKey, e)
                                    })
                                }
                            }
                            DropdownMenuItem(text = { Text("Compactar (.zip)") }, onClick = {
                                menu = false; dialog = Dialog.Zip(st.selected.toList())
                            })
                            if (vfsKey == VfsKeys.LOCAL && selectedEntries.none { it.isDirectory }) {
                                DropdownMenuItem(text = { Text("Compartilhar") }, onClick = {
                                    menu = false
                                    shareFiles(ctx, selectedEntries.map { File(it.path) })
                                })
                            }
                        }
                    },
                )
            } else {
                TopAppBar(
                    navigationIcon = { IconButton(onClick = onClose) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") } },
                    title = {
                        if (searching) {
                            OutlinedTextField(
                                st.filter, vm::setFilter, singleLine = true,
                                placeholder = { Text("Filtrar nesta pasta") },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        } else {
                            Column {
                                Text(vm.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    st.path, style = MaterialTheme.typography.bodySmall, maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    },
                    actions = {
                        IconButton(onClick = {
                            searching = !searching; if (!searching) vm.setFilter("")
                        }) { Icon(if (searching) Icons.Filled.Close else Icons.Filled.Search, "Filtrar") }
                        IconButton(onClick = { sortMenu = true }) { Icon(Icons.AutoMirrored.Filled.Sort, "Ordenar") }
                        DropdownMenu(sortMenu, { sortMenu = false }) {
                            SortBy.entries.forEach { s ->
                                DropdownMenuItem(
                                    text = { Text(s.label + if (st.sortBy == s) (if (st.descending) " ↓" else " ↑") else "") },
                                    onClick = { vm.setSort(s); sortMenu = false },
                                )
                            }
                            HorizontalDivider()
                            DropdownMenuItem(
                                text = { Text(if (st.showHidden) "Ocultar arquivos ocultos" else "Mostrar arquivos ocultos") },
                                onClick = { vm.toggleHidden(); sortMenu = false },
                            )
                        }
                        IconButton(onClick = vm::refresh) { Icon(Icons.Filled.Refresh, "Atualizar") }
                    },
                )
            }
        },
        bottomBar = { TransferBar() },
        floatingActionButton = {
            if (!selecting) {
                Column(horizontalAlignment = Alignment.End) {
                    if (pendingImport.isNotEmpty()) {
                        ExtendedFloatingActionButton(
                            onClick = { tm.importUris(pendingImport, vfsKey, st.path); onImportHandled() },
                            icon = { Icon(Icons.AutoMirrored.Filled.DriveFileMove, null) },
                            text = { Text("Salvar ${pendingImport.size} recebido(s) aqui") },
                        )
                        Spacer(Modifier.height(12.dp))
                    }
                    val c = clip
                    if (c != null) {
                        ExtendedFloatingActionButton(
                            onClick = { tm.paste(vfsKey, st.path) },
                            icon = { Icon(Icons.Filled.ContentPaste, null) },
                            text = { Text((if (c.cut) "Mover" else "Colar") + " ${c.paths.size} aqui") },
                        )
                        Spacer(Modifier.height(12.dp))
                    }
                    Box {
                        FloatingActionButton(onClick = { fabMenu = true }) { Icon(Icons.Filled.Add, "Novo") }
                        DropdownMenu(fabMenu, { fabMenu = false }) {
                            DropdownMenuItem(text = { Text("Nova pasta") }, onClick = { fabMenu = false; dialog = Dialog.NewFolder })
                            DropdownMenuItem(text = { Text("Novo arquivo") }, onClick = { fabMenu = false; dialog = Dialog.NewFile })
                            DropdownMenuItem(text = { Text("Enviar arquivos do celular para cá") }, onClick = {
                                fabMenu = false; picker.launch(arrayOf("*/*"))
                            })
                            if (clip != null) {
                                DropdownMenuItem(text = { Text("Limpar área de transferência") }, onClick = {
                                    fabMenu = false; tm.clipboard.value = null
                                })
                            }
                        }
                    }
                }
            }
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            Breadcrumbs(st.path) { vm.navigate(it) }
            st.space?.let { (total, free) ->
                if (total > 0) {
                    Text(
                        "Livre: ${Format.size(free)} de ${Format.size(total)}",
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 16.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            when {
                st.loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                st.error != null -> ErrorView(
                    message = st.error!!,
                    showRoot = vfsKey == VfsKeys.LOCAL,
                    onRetry = vm::refresh,
                    onRoot = { onOpenRoot(st.path) },
                )
                st.visible.isEmpty() -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("Pasta vazia", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                else -> LazyColumn(Modifier.fillMaxSize()) {
                    items(st.visible, key = { it.path }) { e ->
                        FileRow(
                            e, selected = e.path in st.selected,
                            onClick = { if (selecting) vm.toggleSelect(e.path) else open(e) },
                            onLongClick = { vm.toggleSelect(e.path) },
                        )
                    }
                    item { Spacer(Modifier.height(160.dp)) }
                }
            }
        }
    }

    // ---------------- diálogos
    val err = { m: String -> toast(m) }
    when (val d = dialog) {
        null -> {}
        Dialog.NewFolder -> TextInputDialog("Nova pasta", onDismiss = { dialog = null }) { name ->
            dialog = null; vm.simpleAction(err) { it.mkdir(VPath.join(st.path, name)) }
        }
        Dialog.NewFile -> TextInputDialog("Novo arquivo", initial = "novo.txt", onDismiss = { dialog = null }) { name ->
            dialog = null; vm.simpleAction(err) { it.createFile(VPath.join(st.path, name)) }
        }
        is Dialog.Rename -> TextInputDialog("Renomear", initial = d.entry.name, confirm = "Renomear", onDismiss = { dialog = null }) { name ->
            dialog = null; vm.clearSelection()
            vm.simpleAction(err) { it.rename(d.entry.path, VPath.join(VPath.parent(d.entry.path), name)) }
        }
        is Dialog.Delete -> ConfirmDialog(
            "Apagar", "Apagar ${d.paths.size} item(s) definitivamente?", "Apagar",
            onDismiss = { dialog = null },
        ) { dialog = null; vm.clearSelection(); tm.delete(vfsKey, d.paths) }
        is Dialog.Zip -> TextInputDialog(
            "Compactar", initial = if (d.paths.size == 1) VPath.name(d.paths[0]) + ".zip" else "arquivos.zip",
            confirm = "Compactar", onDismiss = { dialog = null },
        ) { name -> dialog = null; vm.clearSelection(); tm.compress(vfsKey, d.paths, st.path, name) }
        is Dialog.Chmod -> TextInputDialog(
            "Permissões de ${d.entry.name}", initial = "644", label = "Modo octal (ex.: 755)",
            onDismiss = { dialog = null },
        ) { mode ->
            dialog = null
            vm.simpleAction(err) { v -> (v as? RootVfs)?.chmod(d.entry.path, mode.filter { it.isDigit() }) }
        }
        is Dialog.Info -> AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text(d.entry.name) },
            text = {
                Column {
                    InfoRow("Tipo", if (d.entry.isDirectory) "Pasta" else d.entry.extension.uppercase().ifEmpty { "Arquivo" })
                    InfoRow("Caminho", d.entry.path)
                    if (!d.entry.isDirectory) InfoRow("Tamanho", "${Format.size(d.entry.size)} (${d.entry.size} bytes)")
                    InfoRow("Modificado", Format.date(d.entry.modified))
                    d.entry.permissions?.let { InfoRow("Permissões", it) }
                    if (d.entry.isLink) InfoRow("Link simbólico", "sim")
                }
            },
            confirmButton = { TextButton(onClick = { dialog = null }) { Text("Fechar") } },
        )
    }
}

@Composable
private fun Breadcrumbs(path: String, onClick: (String) -> Unit) {
    val parts = path.split('/').filter { it.isNotEmpty() }
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(onClick = { onClick("/") }) { Text("/") }
        var acc = ""
        parts.forEach { p ->
            acc += "/$p"
            val target = acc
            Text("›", color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(onClick = { onClick(target) }) { Text(p, maxLines = 1) }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FileRow(e: VfsEntry, selected: Boolean, onClick: () -> Unit, onLongClick: () -> Unit) {
    val (icon, color) = iconFor(e)
    Row(
        Modifier
            .fillMaxWidth()
            .background(if (selected) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surface)
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box {
            Icon(icon, null, tint = color, modifier = Modifier.size(36.dp))
            if (selected) {
                Icon(
                    Icons.Filled.CheckCircle, null, tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(16.dp).align(Alignment.BottomEnd),
                )
            }
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(
                e.name + if (e.isLink) "  ↪" else "", maxLines = 1, overflow = TextOverflow.Ellipsis,
                color = if (e.isHidden) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
            val sub = listOfNotNull(
                Format.date(e.modified).ifEmpty { null },
                if (!e.isDirectory) Format.size(e.size) else null,
                e.permissions,
            ).joinToString("  •  ")
            Text(
                sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontFamily = if (e.permissions != null) FontFamily.Monospace else null, maxLines = 1,
            )
        }
    }
}

@Composable
private fun ErrorView(message: String, showRoot: Boolean, onRetry: () -> Unit, onRoot: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
    ) {
        Text(message, style = MaterialTheme.typography.bodyLarge)
        Spacer(Modifier.height(16.dp))
        Button(onClick = onRetry) { Text("Tentar novamente") }
        if (showRoot) {
            Spacer(Modifier.height(8.dp))
            Button(onClick = onRoot) {
                Icon(Icons.Filled.Security, null)
                Spacer(Modifier.width(8.dp))
                Text("Abrir como root")
            }
            Text(
                "Pastas protegidas pelo Android (/data, /system, Android/data de outros apps) só podem ser abertas com root.",
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(top = 8.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
