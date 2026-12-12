package com.nexusarcade.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen() {
    val me = Session.user ?: return
    val scope = rememberCoroutineScope()
    var full by remember { mutableStateOf<User?>(null) }
    var videos by remember { mutableStateOf<List<Video>>(emptyList()) }
    var editing by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf(me.displayName) }
    var bio by remember { mutableStateOf(me.bio ?: "") }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        apiCall { user(me.id) }.onSuccess { full = it }
        apiCall { videos(user = me.id) }.onSuccess { videos = it }
    }

    Column {
        TopAppBar(
            title = { Text("Perfil", fontWeight = FontWeight.Bold) },
            actions = { IconButton(onClick = { Session.logout() }) { Icon(Icons.AutoMirrored.Filled.Logout, "Sair") } },
        )
        Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Avatar(me.displayName, size = 88)
            Text(me.displayName, fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
            Text("@${me.username} · Nível ${full?.level ?: me.level}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (!me.bio.isNullOrBlank()) Text(me.bio, modifier = Modifier.padding(top = 6.dp))
            Row(Modifier.padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                Stat("Seguidores", full?.followers ?: 0)
                Stat("Seguindo", full?.following ?: 0)
                Stat("Vídeos", videos.size)
            }
            LinearProgressIndicator(
                progress = { ((full?.xp ?: me.xp) % 100) / 100f },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp),
            )
            Text("XP: ${(full?.xp ?: me.xp) % 100}/100 para o próximo nível", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)

            if (editing) {
                OutlinedTextField(name, { name = it }, label = { Text("Nome de exibição") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(bio, { bio = it.take(280) }, label = { Text("Bio") }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
                Button(onClick = {
                    scope.launch {
                        apiCall { updateProfile(ProfileBody(name, bio)) }
                            .onSuccess { Session.updateUser(it); editing = false }.onFailure { error = it.message }
                    }
                }, modifier = Modifier.padding(top = 8.dp)) { Text("Salvar") }
            } else OutlinedButton(onClick = { editing = true }, modifier = Modifier.padding(top = 12.dp)) { Text("Editar perfil") }
            ErrorText(error)

            Text("Servidor: ${Session.serverUrl}", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, modifier = Modifier.padding(top = 24.dp))
        }
    }
}

@Composable
private fun Stat(label: String, value: Int) = Column(horizontalAlignment = Alignment.CenterHorizontally) {
    Text("$value", fontWeight = FontWeight.Bold, fontSize = 18.sp)
    Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
}
