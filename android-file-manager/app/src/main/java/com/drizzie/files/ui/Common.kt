package com.drizzie.files.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.InsertDriveFile
import androidx.compose.material.icons.filled.Android
import androidx.compose.material.icons.filled.AudioFile
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.FolderZip
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.VideoFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.IconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.drizzie.files.App
import com.drizzie.files.util.Format
import com.drizzie.files.vfs.VfsEntry

fun iconFor(e: VfsEntry): Pair<ImageVector, Color> {
    if (e.isDirectory) return Icons.Filled.Folder to Color(0xFFFFB300)
    return when (e.extension) {
        "jpg", "jpeg", "png", "gif", "webp", "bmp", "heic", "svg" -> Icons.Filled.Image to Color(0xFF43A047)
        "mp4", "mkv", "avi", "mov", "webm", "3gp" -> Icons.Filled.VideoFile to Color(0xFFE53935)
        "mp3", "wav", "ogg", "flac", "m4a", "aac", "opus" -> Icons.Filled.AudioFile to Color(0xFF8E24AA)
        "zip", "rar", "7z", "tar", "gz", "xz", "bz2" -> Icons.Filled.FolderZip to Color(0xFF6D4C41)
        "pdf" -> Icons.Filled.PictureAsPdf to Color(0xFFD32F2F)
        "apk", "apks", "xapk" -> Icons.Filled.Android to Color(0xFF7CB342)
        "txt", "md", "log", "doc", "docx", "odt", "rtf" -> Icons.Filled.Description to Color(0xFF1E88E5)
        "kt", "java", "js", "ts", "py", "json", "xml", "html", "css", "sh", "c", "cpp", "prop", "rc" ->
            Icons.Filled.Code to Color(0xFF00897B)
        else -> if (e.isLink) Icons.Filled.Link to Color(0xFF757575)
        else Icons.AutoMirrored.Filled.InsertDriveFile to Color(0xFF78909C)
    }
}

/** Barra de progresso global das transferências. */
@Composable
fun TransferBar() {
    val tm = App.instance.transfers
    val st by tm.state.collectAsStateWithLifecycle()
    val s = st ?: return
    Surface(tonalElevation = 6.dp, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(s.title, style = MaterialTheme.typography.titleSmall)
                    val detail = buildString {
                        if (s.currentName.isNotEmpty()) append(s.currentName)
                        if (s.totalBytes > 0) append("  •  ${Format.size(s.doneBytes)} / ${Format.size(s.totalBytes)}")
                        if (s.totalItems > 1) append("  •  ${s.doneItems}/${s.totalItems}")
                    }
                    if (detail.isNotEmpty()) {
                        Text(detail, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                IconButton(onClick = { tm.cancel() }) { Icon(Icons.Filled.Close, "Cancelar") }
            }
            val f = s.fraction
            if (f != null) LinearProgressIndicator(progress = { f }, modifier = Modifier.fillMaxWidth())
            else LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
fun TextInputDialog(
    title: String,
    initial: String = "",
    label: String = "Nome",
    confirm: String = "OK",
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(text, { text = it }, label = { Text(label) }, singleLine = true)
        },
        confirmButton = {
            TextButton(enabled = text.isNotBlank() && !text.contains('/'), onClick = { onConfirm(text.trim()) }) {
                Text(confirm)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
fun ConfirmDialog(title: String, text: String, confirm: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(confirm) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
fun InfoRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.width(16.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium)
    }
}
