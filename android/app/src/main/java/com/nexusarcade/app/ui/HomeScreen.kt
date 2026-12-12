package com.nexusarcade.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(onWatchStream: (Stream) -> Unit, onWatchVideo: (Video) -> Unit) {
    var lives by remember { mutableStateOf<List<Stream>>(emptyList()) }
    var videos by remember { mutableStateOf<List<Video>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    val load: () -> Unit = {
        scope.launch {
            apiCall { liveStreams() }.onSuccess { lives = it }.onFailure { error = it.message }
            apiCall { videos() }.onSuccess { videos = it; error = null }
        }
    }
    LaunchedEffect(Unit) { load() }
    DisposableEffect(Unit) {
        val a = Realtime.on("stream:started") { load() }
        val b = Realtime.on("stream:ended") { load() }
        onDispose { a(); b() }
    }

    Column {
        TopAppBar(
            title = { Text("Nexus Arcade", fontWeight = FontWeight.Black) },
            actions = { IconButton(onClick = load) { Icon(Icons.Filled.Refresh, "Atualizar") } },
        )
        LazyColumn(Modifier.fillMaxSize()) {
            item { ErrorText(error) }
            item { SectionTitle("Ao vivo agora") }
            item {
                if (lives.isEmpty()) Text("Ninguém ao vivo. Que tal ser o primeiro? Vá em Gravar > Live.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp))
                LazyRow(contentPadding = PaddingValues(horizontal = 12.dp)) {
                    items(lives) { s -> LiveCard(s) { onWatchStream(s) } }
                }
            }
            item { SectionTitle("Vídeos recentes") }
            if (videos.isEmpty()) item {
                Text("Nenhum vídeo publicado ainda.", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp))
            }
            items(videos) { v -> VideoRow(v) { onWatchVideo(v) } }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

@Composable
private fun LiveCard(s: Stream, onClick: () -> Unit) {
    Card(Modifier.padding(4.dp).width(240.dp).clickable(onClick = onClick)) {
        Box(
            Modifier.fillMaxWidth().height(135.dp)
                .background(Brush.linearGradient(listOf(Purple, Pink))),
        ) {
            Box(Modifier.padding(8.dp)) { LiveBadge() }
            Row(Modifier.align(Alignment.BottomEnd).padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Visibility, null, Modifier.size(14.dp))
                Text(" ${s.viewers}")
            }
            Icon(Icons.Filled.PlayCircle, null, Modifier.align(Alignment.Center).size(48.dp))
        }
        Column(Modifier.padding(10.dp)) {
            Text(s.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("${s.user.displayName ?: s.user.username}${s.game?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: ""}",
                color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
    }
}

@Composable
private fun VideoRow(v: Video, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(120.dp, 68.dp).background(Brush.linearGradient(listOf(Color2, Purple)), MaterialTheme.shapes.medium),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Filled.PlayCircle, null) }
        Column(Modifier.padding(start = 12.dp)) {
            Text(v.title, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(v.user.displayName ?: v.user.username, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("${v.views} visualizações · ${v.likes} curtidas", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

private val Color2 = androidx.compose.ui.graphics.Color(0xFF3A2E6B)
