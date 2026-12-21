package com.drizzie.files.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.drizzie.files.App
import com.drizzie.files.util.storageVolumes
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WifiShareScreen(onBack: () -> Unit) {
    val ctx = LocalContext.current
    val share = App.instance.share
    val st by share.status.collectAsStateWithLifecycle()
    val volumes = remember { storageVolumes(ctx) }
    var root by remember { mutableStateOf(st.rootPath.ifEmpty { volumes.first().path }) }
    var port by remember { mutableStateOf(st.port.toString()) }
    var password by remember { mutableStateOf("") }
    var readOnly by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") } },
                title = { Text("Compartilhar via Wi-Fi") },
            )
        },
    ) { pad ->
        Column(
            Modifier.padding(pad).padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (st.running) {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                    Column(Modifier.padding(16.dp)) {
                        Text("Servidor ligado ✔", style = MaterialTheme.typography.titleMedium)
                        Text("Pasta: ${st.rootPath}", style = MaterialTheme.typography.bodySmall)
                        if (st.urls.isEmpty()) {
                            Text("Conecte-se a uma rede Wi-Fi (ou ligue o roteador/hotspot) para obter um endereço.")
                        }
                        st.urls.forEach { url ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                SelectionContainer(Modifier.weight(1f)) {
                                    Text(url, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.titleMedium)
                                }
                                IconButton(onClick = {
                                    ctx.getSystemService(ClipboardManager::class.java)
                                        .setPrimaryClip(ClipData.newPlainText("url", url))
                                    Toast.makeText(ctx, "Copiado", Toast.LENGTH_SHORT).show()
                                }) { Icon(Icons.Filled.ContentCopy, "Copiar") }
                            }
                        }
                    }
                }
                Button(onClick = { share.stop() }, modifier = Modifier.fillMaxWidth()) { Text("Desligar servidor") }

                val url = st.urls.firstOrNull() ?: "http://IP-DO-CELULAR:${st.port}/"
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("No computador", style = MaterialTheme.typography.titleSmall)
                        Text("• Navegador (qualquer sistema): abra $url para baixar e enviar arquivos (pode arrastar arquivos para a página).")
                        Text(
                            "• Windows Explorer como unidade de rede: Este Computador → Mapear unidade de rede → " +
                                "Pasta: ${url}dav/ → Concluir. O celular aparece como uma unidade (ex.: Z:) e você copia arquivos " +
                                "arrastando, como num pendrive."
                        )
                        Text(
                            "Obs.: com senha ativada, o Windows só aceita a senha em HTTP após ajustar o registro " +
                                "(BasicAuthLevel = 2 em HKLM\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters). " +
                                "Pelo navegador funciona sem ajustes.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            } else {
                Text(
                    "Transforma o celular em um servidor na sua rede Wi-Fi. No PC você acessa os arquivos pelo " +
                        "navegador ou mapeia o celular como unidade no Windows Explorer — sem cabo e sem instalar nada no PC.",
                )
                Text("Pasta compartilhada", style = MaterialTheme.typography.titleSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    volumes.forEach { v ->
                        FilterChip(selected = root == v.path, onClick = { root = v.path }, label = { Text(v.label) })
                    }
                }
                OutlinedTextField(root, { root = it }, label = { Text("Caminho") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    port, { port = it.filter(Char::isDigit) }, label = { Text("Porta") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    password, { password = it }, label = { Text("Senha (opcional, usuário qualquer)") },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Somente leitura (o PC não pode alterar nada)", Modifier.weight(1f))
                    Switch(readOnly, { readOnly = it })
                }
                st.error?.let { Text("Erro: $it", color = MaterialTheme.colorScheme.error) }
                Button(
                    onClick = {
                        share.start(File(root), port.toIntOrNull() ?: 8080, password, readOnly)
                    },
                    enabled = File(root).isDirectory,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Ligar servidor") }

                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("E a Área de Trabalho Remota do Windows?", style = MaterialTheme.typography.titleSmall)
                        Text(
                            "A Área de Trabalho Remota (RDP) serve para controlar a tela do PC; ela não é um protocolo de " +
                                "transferência de arquivos para o celular. Para enviar arquivos com facilidade use:\n" +
                                "• este servidor Wi-Fi (o PC acessa o celular), ou\n" +
                                "• uma conexão \"Windows / SMB\" na tela inicial (o celular acessa as pastas compartilhadas do PC).\n" +
                                "Fora de casa, instale Tailscale ou ZeroTier no PC e no celular e use o IP da VPN.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
                OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) { Text("Voltar") }
            }
        }
    }
}
