package com.drizzie.files.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.drizzie.files.App
import com.drizzie.files.data.Connection
import com.drizzie.files.data.Protocol
import com.drizzie.files.vfs.FtpVfs
import com.drizzie.files.vfs.SftpVfs
import com.drizzie.files.vfs.SmbVfs
import com.drizzie.files.vfs.VfsKeys
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ConnectionScreen(id: String?, onDone: () -> Unit) {
    val app = App.instance
    val original = remember { id?.let { app.connections.get(it) } }
    var c by remember { mutableStateOf(original ?: Connection()) }
    var showPass by remember { mutableStateOf(false) }
    var testing by remember { mutableStateOf(false) }
    var testResult by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { IconButton(onClick = onDone) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") } },
                title = { Text(if (original == null) "Nova conexão" else "Editar conexão") },
                actions = {
                    if (original != null) {
                        IconButton(onClick = {
                            app.registry.invalidate(VfsKeys.connection(original.id))
                            app.connections.delete(original.id); onDone()
                        }) { Icon(Icons.Filled.Delete, "Excluir") }
                    }
                },
            )
        },
    ) { pad ->
        Column(
            Modifier.padding(pad).padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Protocolo", style = MaterialTheme.typography.titleSmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Protocol.entries.forEach { p ->
                    FilterChip(
                        selected = c.protocol == p,
                        onClick = {
                            val port = if (c.port == c.protocol.defaultPort) p.defaultPort else c.port
                            c = c.copy(protocol = p, port = port)
                        },
                        label = { Text(p.name) },
                    )
                }
            }
            Text(c.protocol.label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

            OutlinedTextField(c.name, { c = c.copy(name = it) }, label = { Text("Nome (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    c.host, { c = c.copy(host = it.trim()) }, label = { Text("Servidor (IP ou domínio)") },
                    singleLine = true, modifier = Modifier.weight(1f),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                OutlinedTextField(
                    c.port.toString(), { v -> v.toIntOrNull()?.let { c = c.copy(port = it) } }, label = { Text("Porta") },
                    singleLine = true, modifier = Modifier.weight(0.4f),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
            }

            if (c.protocol != Protocol.SFTP) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Acesso anônimo / convidado", Modifier.weight(1f))
                    Switch(c.anonymous, { c = c.copy(anonymous = it) })
                }
            }
            if (!c.anonymous || c.protocol == Protocol.SFTP) {
                OutlinedTextField(c.username, { c = c.copy(username = it) }, label = { Text("Usuário") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    c.password, { c = c.copy(password = it) },
                    label = { Text(if (c.protocol == Protocol.SFTP && c.privateKey.isNotBlank()) "Senha da chave (opcional)" else "Senha") },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                    visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { showPass = !showPass }) {
                            Icon(if (showPass) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, "Mostrar senha")
                        }
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                )
            }

            when (c.protocol) {
                Protocol.SMB -> {
                    OutlinedTextField(c.domain, { c = c.copy(domain = it) }, label = { Text("Domínio (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(
                        c.path, { c = c.copy(path = it) }, label = { Text("Compartilhamento (opcional, ex.: Users)") },
                        singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                    WindowsHelp()
                }
                Protocol.SFTP -> {
                    OutlinedTextField(c.path, { c = c.copy(path = it) }, label = { Text("Pasta inicial (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(
                        c.privateKey, { c = c.copy(privateKey = it) },
                        label = { Text("Chave privada (opcional, cole o conteúdo de id_rsa / id_ed25519)") },
                        modifier = Modifier.fillMaxWidth().height(120.dp),
                    )
                }
                Protocol.FTP, Protocol.FTPS -> {
                    OutlinedTextField(c.path, { c = c.copy(path = it) }, label = { Text("Pasta inicial (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Modo passivo (recomendado)", Modifier.weight(1f))
                        Switch(c.passive, { c = c.copy(passive = it) })
                    }
                }
            }

            testResult?.let {
                Card { Text(it, Modifier.padding(12.dp)) }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(enabled = c.host.isNotBlank() && !testing, onClick = {
                    testing = true; testResult = null
                    scope.launch {
                        val r = withContext(Dispatchers.IO) {
                            runCatching {
                                val v = when (c.protocol) {
                                    Protocol.FTP, Protocol.FTPS -> FtpVfs(c)
                                    Protocol.SFTP -> SftpVfs(c)
                                    Protocol.SMB -> SmbVfs(c)
                                }
                                v.use { it.list(it.rootPath).size }
                            }
                        }
                        testResult = r.fold(
                            { "✔ Conectado! $it item(s) na pasta inicial." },
                            { "✘ Falhou: ${it.message ?: it.javaClass.simpleName}" },
                        )
                        testing = false
                    }
                }) { Text("Testar") }
                if (testing) CircularProgressIndicator(Modifier.padding(4.dp))
                Spacer(Modifier.weight(1f))
                Button(enabled = c.host.isNotBlank(), onClick = {
                    app.registry.invalidate(VfsKeys.connection(c.id))
                    app.connections.save(c); onDone()
                }) { Text("Salvar") }
            }
        }
    }
}

@Composable
private fun WindowsHelp() {
    Card {
        Column(Modifier.padding(12.dp)) {
            Text("Como acessar o PC com Windows", style = MaterialTheme.typography.titleSmall)
            Text(
                "1. No Windows, clique com o botão direito na pasta → Propriedades → Compartilhamento → Compartilhar.\n" +
                    "2. Descubra o IP do PC: abra o Prompt de Comando e digite ipconfig (Endereço IPv4).\n" +
                    "3. Aqui, use esse IP, porta 445, e o usuário/senha da sua conta do Windows " +
                    "(conta Microsoft: use o e-mail e a senha da conta, não o PIN).\n" +
                    "4. Celular e PC precisam estar na mesma rede Wi-Fi (ou use uma VPN como Tailscale/ZeroTier para acessar de fora).",
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}
