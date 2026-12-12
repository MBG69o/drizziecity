package com.nexusarcade.app.ui

import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch
import org.json.JSONObject

@kotlin.OptIn(ExperimentalMaterial3Api::class)
@OptIn(UnstableApi::class)
@Composable
fun PlayerScreen(url: String, title: String, streamId: Int?, videoId: Int?, onBack: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val player = remember {
        ExoPlayer.Builder(ctx).build().apply {
            setMediaItem(MediaItem.fromUri(Api.fileUrl(url)))
            prepare(); playWhenReady = true
        }
    }
    DisposableEffect(Unit) { onDispose { player.release() } }
    LaunchedEffect(videoId) { videoId?.let { apiCall { viewVideo(it) } } }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text(title, maxLines = 1) },
            navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") } },
            actions = {
                if (videoId != null) IconButton(onClick = { scope.launch { apiCall { likeVideo(videoId) } } }) {
                    Icon(Icons.Filled.ThumbUp, "Curtir")
                }
            },
        )
        AndroidView(
            factory = { PlayerView(it).apply { this.player = player; useController = streamId == null } },
            modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f).background(Color.Black),
        )
        if (streamId != null) LiveChat(streamId)
    }
}

@Composable
private fun ColumnScope.LiveChat(streamId: Int) {
    val messages = remember { mutableStateListOf<ChatMessage>() }
    var viewers by remember { mutableIntStateOf(0) }
    var text by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    DisposableEffect(streamId) {
        val a = Realtime.on("stream:message") { j ->
            if (j.optInt("streamId") == streamId) { messages += Realtime.parseMessage(j); if (messages.size > 200) messages.removeAt(0) }
        }
        val b = Realtime.on("stream:viewers") { j -> if (j.optInt("streamId") == streamId) viewers = j.optInt("viewers") }
        Realtime.emit("stream:join", JSONObject().put("streamId", streamId))
        onDispose { a(); b(); Realtime.emit("stream:leave", JSONObject().put("streamId", streamId)) }
    }
    LaunchedEffect(messages.size) { if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1) }

    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        LiveBadge(); Text("  $viewers assistindo", color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    LazyColumn(Modifier.weight(1f).padding(horizontal = 12.dp), state = listState) {
        items(messages) { m ->
            Row(Modifier.padding(vertical = 3.dp)) {
                Text("${m.user.displayName ?: m.user.username}: ", color = Cyan, fontWeight = FontWeight.Bold)
                Text(m.content)
            }
        }
    }
    Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(text, { text = it }, placeholder = { Text("Diga algo…") }, singleLine = true, modifier = Modifier.weight(1f))
        IconButton(onClick = {
            if (text.isNotBlank()) { Realtime.emit("stream:message", JSONObject().put("streamId", streamId).put("content", text)); text = "" }
        }) { Icon(Icons.AutoMirrored.Filled.Send, "Enviar") }
    }
}
