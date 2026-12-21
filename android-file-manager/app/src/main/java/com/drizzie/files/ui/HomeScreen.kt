package com.drizzie.files.ui

import android.Manifest
import android.os.Build
import android.os.Environment
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.SdCard
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Terminal
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.drizzie.files.App
import com.drizzie.files.data.Protocol
import com.drizzie.files.util.StoragePermission
import com.drizzie.files.util.storageVolumes
import com.drizzie.files.vfs.RootShell
import com.drizzie.files.vfs.VfsKeys
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onBrowse: (key: String, path: String?) -> Unit,
    onEditConnection: (id: String?) -> Unit,
    onWifiShare: () -> Unit,
    pendingImportCount: Int,
) {
    val ctx = LocalContext.current
    val app = App.instance
    val connections by app.connections.items.collectAsStateWithLifecycle()
    val share by app.share.status.collectAsStateWithLifecycle()
    var permission by remember { mutableStateOf(StoragePermission.granted(ctx)) }
    var rootState by remember { mutableStateOf<Boolean?>(null) }
    val scope = rememberCoroutineScope()
    val lifecycle = LocalLifecycleOwner.current.lifecycle

    // Reavalia a permissão ao voltar das configurações
    LaunchedEffect(Unit) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { permission = StoragePermission.granted(ctx) }
    }

    val legacyPerm = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        permission = StoragePermission.granted(ctx)
    }
    val notifPerm = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= 33) notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    val volumes = remember { storageVolumes(ctx) }
    val ext = Environment.getExternalStorageDirectory().absolutePath

    Scaffold(
        topBar = { TopAppBar(title = { Text("Drizzie Files") }) },
        bottomBar = { TransferBar() },
    ) { pad ->
        LazyColumn(Modifier.padding(pad).fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp)) {
            if (pendingImportCount > 0) {
                item {
                    Banner(
                        "Você recebeu $pendingImportCount arquivo(s). Abra a pasta (local ou remota) de destino e toque em \"Salvar aqui\".",
                    )
                }
            }
            if (!permission) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp),
                    ) {
                        Column(Modifier.padding(16.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Warning, null)
                                Spacer(Modifier.width(8.dp))
                                Text("Permissão necessária", style = MaterialTheme.typography.titleMedium)
                            }
                            Text(
                                "Para gerenciar todas as pastas do celular, permita \"Acesso a todos os arquivos\".",
                                modifier = Modifier.padding(vertical = 8.dp),
                            )
                            Button(onClick = {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                    ctx.startActivity(StoragePermission.manageIntent(ctx))
                                } else {
                                    legacyPerm.launch(
                                        arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                                    )
                                }
                            }) { Text("Conceder permissão") }
                        }
                    }
                }
            }

            item { Section("Armazenamento") }
            items(volumes) { v ->
                Place(
                    if (v.removable) Icons.Filled.SdCard else Icons.Filled.PhoneAndroid,
                    v.label, v.path,
                ) { onBrowse(VfsKeys.LOCAL, v.path) }
            }

            item { Section("Atalhos") }
            item {
                val shortcuts = listOf(
                    Triple(Icons.Filled.Download, "Downloads", Environment.DIRECTORY_DOWNLOADS),
                    Triple(Icons.Filled.PhotoCamera, "Câmera", Environment.DIRECTORY_DCIM),
                    Triple(Icons.Filled.Image, "Imagens", Environment.DIRECTORY_PICTURES),
                    Triple(Icons.Filled.Description, "Documentos", Environment.DIRECTORY_DOCUMENTS),
                    Triple(Icons.Filled.MusicNote, "Músicas", Environment.DIRECTORY_MUSIC),
                    Triple(Icons.Filled.Movie, "Vídeos", Environment.DIRECTORY_MOVIES),
                )
                Column {
                    shortcuts.chunked(3).forEach { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { (icon, label, dir) ->
                                Card(
                                    Modifier.weight(1f).padding(vertical = 4.dp)
                                        .clickable { onBrowse(VfsKeys.LOCAL, File(ext, dir).absolutePath) },
                                ) {
                                    Column(
                                        Modifier.fillMaxWidth().padding(12.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        Icon(icon, null, tint = MaterialTheme.colorScheme.primary)
                                        Text(label, style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item { Section("Sistema") }
            item {
                Place(Icons.Filled.Terminal, "Sistema de arquivos (/)", "Navegação sem root: só o que o Android libera") {
                    onBrowse(VfsKeys.LOCAL, "/")
                }
            }
            item {
                val sub = when (rootState) {
                    null -> "Acesso total: /data, /system, Android/data… (precisa de root)"
                    true -> "Root concedido ✔"
                    false -> "Root não disponível neste aparelho (ou negado no Magisk/KernelSU)"
                }
                Place(Icons.Filled.Security, "Modo root", sub) {
                    scope.launch {
                        val ok = withContext(Dispatchers.IO) { RootShell.isAvailable(forceCheck = true) }
                        rootState = ok
                        if (ok) onBrowse(VfsKeys.ROOT, "/")
                    }
                }
            }

            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Section("Nuvem e rede", Modifier.weight(1f))
                    IconButton(onClick = { onEditConnection(null) }) { Icon(Icons.Filled.Add, "Nova conexão") }
                }
            }
            if (connections.isEmpty()) {
                item {
                    Text(
                        "Nenhuma conexão. Toque em + para adicionar um servidor FTP, SFTP ou uma pasta compartilhada do Windows (SMB).",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(bottom = 8.dp),
                    )
                }
            }
            items(connections, key = { it.id }) { c ->
                Place(
                    if (c.protocol == Protocol.SMB) Icons.Filled.Computer else Icons.Filled.Cloud,
                    c.displayName,
                    "${c.protocol.label} • ${c.host}:${c.port}",
                    trailing = {
                        IconButton(onClick = { onEditConnection(c.id) }) { Icon(Icons.Filled.Edit, "Editar") }
                    },
                ) { onBrowse(VfsKeys.connection(c.id), null) }
            }

            item { Section("Computador") }
            item {
                Place(
                    Icons.Filled.Wifi, "Compartilhar via Wi-Fi",
                    if (share.running) "Ligado: ${share.urls.firstOrNull() ?: ""}"
                    else "Acesse o celular pelo navegador ou Explorador do Windows",
                ) { onWifiShare() }
            }
            item { Spacer(Modifier.height(80.dp)) }
        }
    }
}

@Composable
private fun Section(title: String, modifier: Modifier = Modifier) {
    Text(
        title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary,
        modifier = modifier.padding(top = 16.dp, bottom = 8.dp),
    )
}

@Composable
private fun Banner(text: String) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer),
        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
    ) { Text(text, Modifier.padding(16.dp)) }
}

@Composable
private fun Place(
    icon: ImageVector,
    title: String,
    subtitle: String,
    trailing: (@Composable () -> Unit)? = null,
    onClick: () -> Unit,
) {
    Card(Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable(onClick = onClick)) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
            Spacer(Modifier.width(16.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            trailing?.invoke()
        }
    }
}
