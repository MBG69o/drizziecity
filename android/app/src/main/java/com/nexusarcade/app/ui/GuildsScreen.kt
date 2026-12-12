package com.nexusarcade.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch
import org.json.JSONObject

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuildsScreen(onOpen: (Int) -> Unit) {
    var tab by remember { mutableIntStateOf(0) }
    var query by remember { mutableStateOf("") }
    var guilds by remember { mutableStateOf<List<Guild>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var creating by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val load: () -> Unit = {
        scope.launch {
            apiCall { if (tab == 0) guilds(mine = 1) else guilds(q = query) }
                .onSuccess { guilds = it; error = null }.onFailure { error = it.message }
        }
    }
    LaunchedEffect(tab) { load() }

    Scaffold(
        topBar = { TopAppBar(title = { Text("Guildas", fontWeight = FontWeight.Bold) }) },
        floatingActionButton = { FloatingActionButton(onClick = { creating = true }) { Icon(Icons.Filled.Add, "Criar guilda") } },
    ) { pad ->
        Column(Modifier.padding(pad)) {
            TabRow(selectedTabIndex = tab) {
                Tab(tab == 0, { tab = 0 }, text = { Text("Minhas") })
                Tab(tab == 1, { tab = 1 }, text = { Text("Explorar") })
            }
            if (tab == 1) OutlinedTextField(
                query, { query = it }, placeholder = { Text("Buscar por nome ou jogo") }, singleLine = true,
                trailingIcon = { IconButton(onClick = load) { Icon(Icons.Filled.Search, "Buscar") } },
                modifier = Modifier.fillMaxWidth().padding(12.dp),
            )
            ErrorText(error)
            if (guilds.isEmpty()) Text(
                if (tab == 0) "Você ainda não está em nenhuma guilda. Explore ou crie a sua!" else "Nenhuma guilda encontrada.",
                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp),
            )
            LazyColumn {
                items(guilds) { g ->
                    ListItem(
                        leadingContent = { Avatar(g.tag) },
                        headlineContent = { Text("[${g.tag}] ${g.name}", fontWeight = FontWeight.SemiBold) },
                        supportingContent = { Text("${g.members} membros${g.game?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: ""}") },
                        trailingContent = { g.myRole?.let { Text(roleLabel(it), color = Cyan) } },
                        modifier = Modifier.clickable { onOpen(g.id) },
                    )
                }
            }
        }
    }

    if (creating) CreateGuildDialog(onDismiss = { creating = false }, onCreated = { creating = false; onOpen(it.id) })
}

@Composable
private fun CreateGuildDialog(onDismiss: () -> Unit, onCreated: (Guild) -> Unit) {
    var name by remember { mutableStateOf("") }
    var tag by remember { mutableStateOf("") }
    var game by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var isPub by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Nova guilda") },
        text = {
            Column {
                OutlinedTextField(name, { name = it }, label = { Text("Nome") }, singleLine = true)
                OutlinedTextField(tag, { tag = it.take(5) }, label = { Text("Tag (2-5)") }, singleLine = true)
                OutlinedTextField(game, { game = it }, label = { Text("Jogo principal") }, singleLine = true)
                OutlinedTextField(desc, { desc = it }, label = { Text("Descrição") })
                Row(verticalAlignment = Alignment.CenterVertically) { Switch(isPub, { isPub = it }); Text("  Pública") }
                ErrorText(error)
            }
        },
        confirmButton = {
            TextButton(onClick = {
                scope.launch {
                    apiCall { createGuild(CreateGuildBody(name.trim(), tag.trim(), desc, game, isPub)) }
                        .onSuccess(onCreated).onFailure { error = it.message }
                }
            }) { Text("Criar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

fun roleLabel(r: String) = when (r) { "owner" -> "Líder"; "admin" -> "Admin"; else -> "Membro" }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuildDetailScreen(id: Int, onBack: () -> Unit) {
    var guild by remember { mutableStateOf<Guild?>(null) }
    var tab by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val reload: () -> Unit = { scope.launch { apiCall { guild(id) }.onSuccess { guild = it }.onFailure { error = it.message } } }
    LaunchedEffect(id) { reload() }

    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text(guild?.let { "[${it.tag}] ${it.name}" } ?: "Guilda", maxLines = 1) },
            navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") } },
        )
        ErrorText(error)
        val g = guild ?: return@Column
        Column(Modifier.padding(horizontal = 16.dp)) {
            if (!g.description.isNullOrBlank()) Text(g.description)
            Text("${g.members} membros${g.game?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: ""}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(Modifier.padding(vertical = 8.dp)) {
                when (g.myRole) {
                    null -> Button(onClick = { scope.launch { apiCall { joinGuild(id) }.onSuccess { reload() }.onFailure { error = it.message } } }) { Text("Entrar na guilda") }
                    "owner" -> Text("Você é o líder", color = Cyan)
                    else -> OutlinedButton(onClick = { scope.launch { apiCall { leaveGuild(id) }.onSuccess { onBack() }.onFailure { error = it.message } } }) { Text("Sair da guilda") }
                }
            }
        }
        if (g.myRole == null) return@Column
        TabRow(selectedTabIndex = tab) {
            Tab(tab == 0, { tab = 0 }, text = { Text("Chat") })
            Tab(tab == 1, { tab = 1 }, text = { Text("Membros") })
        }
        when (tab) {
            0 -> GuildChat(id)
            else -> LazyColumn {
                items(g.memberList ?: emptyList()) { m ->
                    ListItem(
                        leadingContent = { Avatar(m.displayName) },
                        headlineContent = { Text(m.displayName) },
                        supportingContent = { Text("@${m.username}") },
                        trailingContent = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(roleLabel(m.role), color = Cyan)
                                val canManage = (g.myRole == "owner" && m.role != "owner") || (g.myRole == "admin" && m.role == "member")
                                if (canManage) TextButton(onClick = {
                                    scope.launch { apiCall { memberAction(id, m.id, MemberAction("kick")) }.onSuccess { reload() }.onFailure { error = it.message } }
                                }) { Text("Expulsar") }
                                if (g.myRole == "owner" && m.role != "owner") TextButton(onClick = {
                                    scope.launch { apiCall { memberAction(id, m.id, MemberAction(if (m.role == "admin") "demote" else "promote")) }.onSuccess { reload() } }
                                }) { Text(if (m.role == "admin") "Rebaixar" else "Promover") }
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.GuildChat(guildId: Int) {
    val messages = remember { mutableStateListOf<ChatMessage>() }
    var text by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val me = Session.user?.id

    LaunchedEffect(guildId) { apiCall { guildMessages(guildId) }.onSuccess { messages.clear(); messages.addAll(it) } }
    DisposableEffect(guildId) {
        Realtime.emit("guild:join", JSONObject().put("guildId", guildId)) {}
        val off = Realtime.on("guild:message") { j -> if (j.optInt("guildId") == guildId) messages += Realtime.parseMessage(j) }
        onDispose { off(); Realtime.emit("guild:leave", JSONObject().put("guildId", guildId)) }
    }
    LaunchedEffect(messages.size) { if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1) }

    LazyColumn(Modifier.weight(1f).padding(horizontal = 12.dp), state = listState) {
        items(messages) { m ->
            val mine = m.user.id == me
            Column(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                if (!mine) Text(m.user.displayName ?: m.user.username, color = Cyan, fontWeight = FontWeight.Bold)
                Surface(color = if (mine) Purple else MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.medium) {
                    Text(m.content, Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
                }
            }
        }
    }
    Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(text, { text = it }, placeholder = { Text("Mensagem para a guilda") }, modifier = Modifier.weight(1f))
        IconButton(onClick = {
            if (text.isNotBlank()) { Realtime.emit("guild:message", JSONObject().put("guildId", guildId).put("content", text)) {}; text = "" }
        }) { Icon(Icons.AutoMirrored.Filled.Send, "Enviar") }
    }
}
