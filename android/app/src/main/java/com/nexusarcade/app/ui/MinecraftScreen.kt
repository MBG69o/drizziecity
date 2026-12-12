package com.nexusarcade.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import com.nexusarcade.app.data.*
import com.nexusarcade.app.mc.McTunnelService
import com.nexusarcade.app.mc.RakNet
import com.nexusarcade.app.mc.WorldInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MinecraftScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val tunnel by McTunnelService.state.collectAsStateWithLifecycle()

    var rooms by remember { mutableStateOf<List<McRoom>>(emptyList()) }
    var relay by remember { mutableStateOf<RelayInfo?>(null) }
    var detected by remember { mutableStateOf<WorldInfo?>(null) }
    var detecting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var myGuilds by remember { mutableStateOf<List<Guild>>(emptyList()) }
    var shareGuild by remember { mutableStateOf<Guild?>(null) }
    var joinTarget by remember { mutableStateOf<McRoom?>(null) }
    var showHelp by remember { mutableStateOf(false) }

    val load: () -> Unit = {
        scope.launch {
            apiCall { mcRooms() }.onSuccess { rooms = it.rooms; relay = it.relay; error = null }.onFailure { error = it.message }
        }
    }
    LaunchedEffect(Unit) { load(); apiCall { guilds(mine = 1) }.onSuccess { myGuilds = it } }
    DisposableEffect(Unit) { val off = Realtime.on("mc:rooms-changed") { load() }; onDispose { off() } }

    Column {
        TopAppBar(
            title = { Text("Minecraft Multiplayer", fontWeight = FontWeight.Bold) },
            actions = {
                IconButton(onClick = { showHelp = true }) { Icon(Icons.Filled.HelpOutline, "Ajuda") }
                IconButton(onClick = load) { Icon(Icons.Filled.Refresh, "Atualizar") }
            },
        )
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp)) {
            // ---------- Túnel ativo
            if (tunnel.mode != "off") item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(if (tunnel.mode == "host") "Compartilhando: ${tunnel.roomName}" else "Conectado a: ${tunnel.roomName}", fontWeight = FontWeight.Bold)
                        Text(tunnel.status, color = if (tunnel.online) Cyan else MaterialTheme.colorScheme.onSurfaceVariant)
                        if (tunnel.mode == "host") Text("Jogadores conectados: ${tunnel.players}")
                        ErrorText(tunnel.error)
                        Button(
                            onClick = {
                                if (tunnel.mode == "host") tunnel.roomId?.let { id -> scope.launch { apiCall { closeMcRoom(id) } } }
                                McTunnelService.stop(ctx)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = LiveRed), modifier = Modifier.padding(top = 8.dp),
                        ) { Text(if (tunnel.mode == "host") "Parar de compartilhar" else "Desconectar") }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }

            // ---------- Compartilhar
            if (tunnel.mode == "off") item {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Public, null, tint = Cyan); Text("  Compartilhar meu mundo", fontWeight = FontWeight.Bold)
                        }
                        Text("1. No Minecraft, abra o mundo com \"Visível para jogadores da LAN\" ligado.\n2. Volte aqui e toque em Detectar.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 8.dp))
                        OutlinedButton(enabled = !detecting, onClick = {
                            detecting = true
                            scope.launch {
                                detected = withContext(Dispatchers.IO) { RakNet.detectLocalWorld(2000) }
                                detecting = false
                                if (detected == null) error = "Nenhum mundo encontrado. O Minecraft está com um mundo aberto para LAN?"
                            }
                        }) { Text(if (detecting) "Procurando…" else "Detectar mundo aberto") }

                        detected?.let { w ->
                            Text("${w.world} — ${w.name}", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 10.dp))
                            Text("Versão ${w.version} · ${w.gamemode}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                            if (myGuilds.isNotEmpty()) {
                                Text("Visível para:", modifier = Modifier.padding(top = 8.dp))
                                Row(Modifier.padding(top = 4.dp)) {
                                    FilterChip(shareGuild == null, { shareGuild = null }, label = { Text("Todos") })
                                    myGuilds.take(3).forEach { g ->
                                        Spacer(Modifier.width(6.dp))
                                        FilterChip(shareGuild?.id == g.id, { shareGuild = g }, label = { Text(g.tag) })
                                    }
                                }
                            }
                            Button(
                                onClick = {
                                    scope.launch {
                                        apiCall {
                                            createMcRoom(CreateRoomBody(w.name, w.world, w.version, w.gamemode, shareGuild == null, shareGuild?.id))
                                        }.onSuccess { r ->
                                            McTunnelService.startHost(ctx, r.relay.host, r.relay.port, r.room.id, r.room.name, r.hostKey)
                                        }.onFailure { error = it.message }
                                    }
                                },
                                modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                            ) { Text("Compartilhar agora") }
                        }
                    }
                }
            }

            item { ErrorText(error) }
            item { Text("Mundos online", fontWeight = FontWeight.Bold, modifier = Modifier.padding(vertical = 12.dp)) }
            if (rooms.isEmpty()) item { Text("Nenhum mundo online agora.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            items(rooms) { r ->
                val isMine = r.owner.id == Session.user?.id
                Card(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Avatar(r.owner.username)
                        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                            Text(r.world?.takeIf { it.isNotBlank() } ?: r.name, fontWeight = FontWeight.SemiBold)
                            Text("${r.owner.username} · ${r.gamemode ?: ""} · v${r.version ?: "?"}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("${r.players}/${r.maxPlayers} jogadores${if (r.guildId != null) " · guilda" else ""}", color = Cyan)
                        }
                        if (!isMine) Button(enabled = tunnel.mode == "off", onClick = { joinTarget = r }) { Text("Entrar") }
                    }
                }
            }
        }
    }

    joinTarget?.let { r ->
        AlertDialog(
            onDismissRequest = { joinTarget = null },
            title = { Text("Entrar em ${r.world ?: r.name}") },
            text = {
                Text("Modo LAN (recomendado): o mundo aparece no Minecraft em Jogar > Amigos, como se o dono estivesse na mesma Wi-Fi.\n\n" +
                    "Modo Servidor: use se o mundo não aparecer. Adicione em Jogar > Servidores o endereço 127.0.0.1 porta 19140.\n\n" +
                    "Não precisa de conta Xbox/Microsoft para entrar. A versão do seu Minecraft deve ser a mesma do dono (${r.version}).")
            },
            confirmButton = {
                TextButton(onClick = {
                    relay?.let { McTunnelService.startClient(ctx, it.host, it.port, r.id, r.world ?: r.name, lanMode = true) }
                    joinTarget = null
                }) { Text("Modo LAN") }
            },
            dismissButton = {
                TextButton(onClick = {
                    relay?.let { McTunnelService.startClient(ctx, it.host, it.port, r.id, r.world ?: r.name, lanMode = false) }
                    joinTarget = null
                }) { Text("Modo Servidor") }
            },
        )
    }

    if (showHelp) AlertDialog(
        onDismissRequest = { showHelp = false },
        title = { Text("Como funciona") },
        text = {
            Text("O app cria um túnel pela internet entre os celulares. Para o Minecraft, todos parecem estar na mesma rede Wi-Fi, " +
                "então ninguém precisa de conta nem de servidor pago.\n\n" +
                "• Dono do mundo: deixe o Nexus rodando (a notificação mostra que o túnel está ativo).\n" +
                "• Se o Android fechar o app, desative a otimização de bateria do Nexus Arcade.\n" +
                "• Funciona com Minecraft Bedrock (celular, Windows, console via PC).")
        },
        confirmButton = { TextButton(onClick = { showHelp = false }) { Text("Entendi") } },
    )
}
