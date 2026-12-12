package com.nexusarcade.app.ui

import android.app.Activity
import android.media.projection.MediaProjectionManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nexusarcade.app.capture.LiveService
import com.nexusarcade.app.capture.RecordService
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaptureScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val mpm = remember { ctx.getSystemService(MediaProjectionManager::class.java) }
    val recording by RecordService.recording.collectAsStateWithLifecycle()
    val liveState by LiveService.state.collectAsStateWithLifecycle()

    var withMic by remember { mutableStateOf(true) }
    var files by remember { mutableStateOf(listFiles(ctx)) }
    var myStream by remember { mutableStateOf<Stream?>(null) }
    var liveTitle by remember { mutableStateOf("") }
    var liveGame by remember { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var uploading by remember { mutableStateOf<File?>(null) }
    var publishTarget by remember { mutableStateOf<File?>(null) }

    LaunchedEffect(Unit) {
        apiCall { myStream() }.onSuccess { myStream = it; liveTitle = it.title; liveGame = it.game ?: "" }
    }
    LaunchedEffect(recording) { if (!recording) files = listFiles(ctx) }

    val recordLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK && r.data != null) RecordService.start(ctx, r.resultCode, r.data!!, withMic)
    }
    val liveLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val url = myStream?.rtmpUrl
        if (r.resultCode == Activity.RESULT_OK && r.data != null && url != null) LiveService.start(ctx, r.resultCode, r.data!!, url)
    }

    Column {
        TopAppBar(title = { Text("Gravar & Transmitir", fontWeight = FontWeight.Bold) })
        Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) {
            // ---------- Gravação
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.FiberManualRecord, null, tint = LiveRed)
                        Text("  Gravar a tela", fontWeight = FontWeight.Bold)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Switch(withMic, { withMic = it }, enabled = !recording)
                        Text("  Gravar microfone")
                    }
                    Button(
                        onClick = { if (recording) RecordService.stop(ctx) else recordLauncher.launch(mpm.createScreenCaptureIntent()) },
                        colors = if (recording) ButtonDefaults.buttonColors(containerColor = LiveRed) else ButtonDefaults.buttonColors(),
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text(if (recording) "Parar gravação" else "Começar a gravar") }
                    Text("Dica: comece a gravar e abra o jogo. Para parar, use a notificação.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                }
            }

            if (files.isNotEmpty()) {
                Text("Minhas gravações", fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                files.forEach { f ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(f.nameWithoutExtension, maxLines = 1)
                            Text("%.1f MB".format(f.length() / 1_048_576.0), color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (uploading == f) CircularProgressIndicator(Modifier.size(24.dp))
                        else IconButton(onClick = { publishTarget = f }) { Icon(Icons.Filled.CloudUpload, "Publicar") }
                        IconButton(onClick = { f.delete(); files = listFiles(ctx) }) { Icon(Icons.Filled.Delete, "Apagar") }
                    }
                }
            }

            // ---------- Live
            Card(Modifier.fillMaxWidth().padding(top = 20.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Sensors, null, tint = Pink)
                        Text("  Transmitir ao vivo", fontWeight = FontWeight.Bold)
                        Spacer(Modifier.weight(1f))
                        if (liveState == "live") LiveBadge()
                    }
                    val isOn = liveState == "live" || liveState == "connecting"
                    OutlinedTextField(liveTitle, { liveTitle = it }, label = { Text("Título da live") }, enabled = !isOn, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(liveGame, { liveGame = it }, label = { Text("Jogo") }, enabled = !isOn, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
                    if (liveState.startsWith("error:")) ErrorText(liveState.removePrefix("error:"))
                    Button(
                        enabled = myStream != null,
                        onClick = {
                            if (isOn) LiveService.stop(ctx)
                            else scope.launch {
                                apiCall { updateMyStream(StreamUpdate(liveTitle, liveGame)) }
                                liveLauncher.launch(mpm.createScreenCaptureIntent())
                            }
                        },
                        colors = if (isOn) ButtonDefaults.buttonColors(containerColor = LiveRed) else ButtonDefaults.buttonColors(),
                        modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                    ) { Text(when (liveState) { "live" -> "Encerrar live"; "connecting" -> "Conectando… (toque para cancelar)"; else -> "Entrar ao vivo" }) }
                    if (myStream == null) Text("Não foi possível carregar seu canal.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            if (liveState == "live") myStream?.let { StreamerChat(it.id) }
            ErrorText(message)
        }
    }

    publishTarget?.let { f ->
        var title by remember { mutableStateOf("") }
        var game by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { publishTarget = null },
            title = { Text("Publicar gravação") },
            text = {
                Column {
                    OutlinedTextField(title, { title = it }, label = { Text("Título") }, singleLine = true)
                    OutlinedTextField(game, { game = it }, label = { Text("Jogo") }, singleLine = true)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    publishTarget = null; uploading = f
                    scope.launch {
                        val part = MultipartBody.Part.createFormData("video", f.name, f.asRequestBody("video/mp4".toMediaType()))
                        val plain = "text/plain".toMediaType()
                        apiCall { uploadVideo(part, title.ifBlank { f.nameWithoutExtension }.toRequestBody(plain), game.toRequestBody(plain)) }
                            .onSuccess { message = "Vídeo publicado!" }.onFailure { message = it.message }
                        uploading = null
                    }
                }) { Text("Publicar") }
            },
            dismissButton = { TextButton(onClick = { publishTarget = null }) { Text("Cancelar") } },
        )
    }
}

/** Chat da própria live, para o streamer acompanhar. */
@Composable
private fun StreamerChat(streamId: Int) {
    val messages = remember { mutableStateListOf<ChatMessage>() }
    var viewers by remember { mutableIntStateOf(0) }
    DisposableEffect(streamId) {
        val a = Realtime.on("stream:message") { j -> if (j.optInt("streamId") == streamId) { messages += Realtime.parseMessage(j); if (messages.size > 30) messages.removeAt(0) } }
        val b = Realtime.on("stream:viewers") { j -> if (j.optInt("streamId") == streamId) viewers = j.optInt("viewers") }
        Realtime.emit("stream:join", JSONObject().put("streamId", streamId))
        onDispose { a(); b(); Realtime.emit("stream:leave", JSONObject().put("streamId", streamId)) }
    }
    Card(Modifier.fillMaxWidth().padding(top = 12.dp)) {
        Column(Modifier.padding(12.dp)) {
            Text("Chat da live · ${(viewers - 1).coerceAtLeast(0)} assistindo", fontWeight = FontWeight.Bold)
            if (messages.isEmpty()) Text("Nenhuma mensagem ainda.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            messages.forEach { m -> Text("${m.user.displayName ?: m.user.username}: ${m.content}") }
        }
    }
}

private fun listFiles(ctx: android.content.Context): List<File> =
    RecordService.dir(ctx).listFiles { f -> f.extension == "mp4" && f.length() > 0 }?.sortedByDescending { it.lastModified() } ?: emptyList()
