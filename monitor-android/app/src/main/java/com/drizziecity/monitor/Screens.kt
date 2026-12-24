package com.drizziecity.monitor

import android.content.Context
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

private fun label(c: Context, pkg: String): String = runCatching {
    c.packageManager.run { getApplicationLabel(getApplicationInfo(pkg, 0)).toString() }
}.getOrDefault(pkg)

@Composable
fun MonitorScreen() {
    val s by Monitor.snapshot.collectAsStateWithLifecycle()
    val h by Monitor.history.collectAsStateWithLifecycle()
    val context = LocalContext.current

    Screen("Monitor") {
        AccessPanel()
        val top = maxOf(s.screenHz, 60f)
        HistoryChart("FPS", h.fps, top, Ui.fps, "")
        s.session?.let { f ->
            Panel {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Heading("Última partida")
                        Hint(label(context, f.pkg))
                    }
                    OutlinedButton(onClick = { Monitor.resetSession() }) { Text("Zerar") }
                }
                ValueRow("FPS médio", "%.1f".format(f.avgFps))
                ValueRow("1% low (média dos piores quadros)", "%.1f".format(f.low1Fps))
                ValueRow("Quadro mais demorado", "%.1f ms".format(f.worstMs))
                ValueRow("Quadros medidos", f.frames.toString())
            }
        }
        if (s.advanced) HistoryChart("CPU", h.cpu, 100f, Ui.cpu, "%")
        CoresPanel(s)
        HistoryChart("RAM em uso", h.ram, 100f, Ui.ram, "%")
        Panel {
            Heading("Aparelho")
            s.gpu?.let { ValueRow("Uso da GPU", "$it%") }
            s.cpuTemp?.let { ValueRow("Temperatura da CPU", "%.0f °C".format(it)) }
            s.batteryTemp?.let { ValueRow("Temperatura da bateria", "%.1f °C".format(it)) }
            s.batteryPct?.let { ValueRow("Bateria", "$it%") }
            s.batteryWatts?.let { ValueRow("Consumo agora", "%.1f W".format(it)) }
            s.thermalStatus?.let {
                ValueRow("Redução por calor", listOf("Nenhuma", "Leve", "Moderada", "Forte", "Crítica", "Emergência", "Desligamento").getOrElse(it) { "--" })
            }
            ValueRow("Taxa da tela", "${s.screenHz.roundToInt()} Hz")
        }
    }
}

@Composable
private fun CoresPanel(s: Snapshot) = Panel {
    Heading("Núcleos da CPU")
    if (!s.advanced) Hint("As barras mostram a frequência atual em relação à máxima. O uso em % aparece com o acesso avançado.")
    for (c in s.cores) {
        val fraction = if (s.advanced) c.usage?.div(100f)
        else if (c.khz != null && c.maxKhz != null && c.maxKhz > 0) c.khz.toFloat() / c.maxKhz else null
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("${c.index}", Modifier.size(width = 24.dp, height = 20.dp), color = Ui.dim, fontSize = 14.sp)
            Meter(fraction ?: 0f, Ui.cpu, Modifier.weight(1f))
            Text(
                listOfNotNull(c.usage?.let { "${it.roundToInt()}%" }, c.khz?.let(::ghz)).joinToString("  ").ifEmpty { "--" },
                Modifier.padding(start = 12.dp).size(width = 112.dp, height = 20.dp), fontSize = 13.sp,
                textAlign = androidx.compose.ui.text.style.TextAlign.End, maxLines = 1,
            )
        }
    }
}

@Composable
private fun AccessPanel() {
    val state by Shell.state.collectAsStateWithLifecycle()
    if (state == ShellState.SHIZUKU || state == ShellState.ROOT) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rootFailed by remember { mutableStateOf(false) }

    Panel {
        Heading("Ative o acesso avançado para ver o FPS")
        Hint("O Android não deixa um app comum ler o FPS de jogos nem o uso por núcleo. O Shizuku, gratuito e sem root, libera essa leitura.")
        when (state) {
            ShellState.SHIZUKU_MISSING -> {
                Hint("1. Instale o Shizuku.\n2. Nele, siga os passos de \"Iniciar via depuração sem fio\".\n3. Volte aqui e autorize.")
                Button(onClick = { context.openShizuku() }) { Text("Instalar o Shizuku") }
            }
            ShellState.SHIZUKU_STOPPED -> {
                Hint("O Shizuku está instalado, mas parado. Ele precisa ser iniciado de novo quando o celular reinicia.")
                Button(onClick = { context.openShizuku() }) { Text("Abrir o Shizuku") }
            }
            ShellState.NEEDS_PERMISSION -> Button(onClick = { Shell.requestShizuku() }) { Text("Autorizar") }
            else -> Hint("Conectando ao Shizuku…")
        }
        OutlinedButton(onClick = {
            scope.launch {
                val ok = withContext(Dispatchers.IO) { Shell.tryRoot() }
                rootFailed = !ok
                if (ok) Prefs.update { it.copy(useRoot = true) }
            }
        }) { Text("Tenho root") }
        if (rootFailed) Hint("O root não foi concedido neste celular.")
    }
}

@Composable
fun MemoryScreen() {
    val s by Monitor.snapshot.collectAsStateWithLifecycle()
    val m = s.memory
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    DisposableEffect(Unit) {
        Monitor.wantProcesses = true
        onDispose { Monitor.wantProcesses = false }
    }

    Screen("Memória") {
        Panel {
            Text("${gb(m.usedKb)} GB em uso", fontSize = 28.sp, fontWeight = FontWeight.SemiBold)
            Hint("de ${gb(m.totalKb)} GB disponíveis para o Android")
            if (m.totalKb > 0) {
                val parts = listOf(m.usedKb to Ui.ram, m.reclaimableKb to Ui.fps, m.freeKb to Ui.track)
                Row(Modifier.fillMaxWidth().height(16.dp), Arrangement.spacedBy(2.dp)) {
                    parts.filter { it.first > 0 }.forEach { (kb, color) ->
                        Box(Modifier.weight(kb.toFloat()).fillMaxHeight().background(color))
                    }
                }
                Legend(Ui.ram, "Em uso", m.usedKb)
                Legend(Ui.fps, "Cache que pode ser liberado", m.reclaimableKb)
                Legend(Color(0xFF5B5F66), "Livre", m.freeKb)
            }
            if (m.low) Text("Memória baixa: o Android está fechando apps.", color = Ui.warn, fontSize = 14.sp)
            Button(enabled = !busy, onClick = {
                scope.launch {
                    busy = true
                    result = withContext(Dispatchers.IO) { Booster.freeRam(context, null) }
                    busy = false
                }
            }) { Text(if (busy) "Liberando…" else "Liberar RAM") }
            result?.let { Hint(it) }
        }
        Panel {
            Heading("Memória virtual (zRAM/swap)")
            if (m.swapTotalKb > 0) {
                Meter(m.swapUsedKb.toFloat() / m.swapTotalKb, Ui.ram)
                Hint("${gb(m.swapUsedKb)} GB em uso de ${gb(m.swapTotalKb)} GB")
            } else Hint("Este celular não usa memória virtual.")
        }
        Panel {
            Heading("Quem mais usa")
            if (!s.advanced) Hint("A lista de processos aparece com o acesso avançado, ativado na aba Monitor.")
            else {
                Hint("Inclui memória compartilhada entre apps, então a soma passa do total em uso.")
                s.processes.forEach { (name, kb) -> ValueRow(name, mb(kb)) }
            }
        }
        Panel {
            Heading("Todos os dados do sistema")
            ValueRow("Limite de memória baixa", mb(m.lowThresholdKb))
            for ((key, kb) in m.raw) ValueRow(MEM_NAMES[key]?.let { "$it ($key)" } ?: key,
                if (key.startsWith("HugePages_")) kb.toString() else mb(kb))
        }
    }
}

private fun mb(kb: Long) = if (kb in 1..1023) "$kb kB" else "%,d MB".format(kb / 1024)

private val MEM_NAMES = mapOf(
    "MemTotal" to "Total", "MemFree" to "Livre", "MemAvailable" to "Disponível", "Buffers" to "Buffers de disco",
    "Cached" to "Cache de arquivos", "SwapCached" to "Cache do swap", "Active" to "Ativa", "Inactive" to "Inativa",
    "SwapTotal" to "Swap total", "SwapFree" to "Swap livre", "Dirty" to "Aguardando gravação",
    "AnonPages" to "Dados dos apps", "Mapped" to "Arquivos mapeados", "Shmem" to "Compartilhada",
    "Slab" to "Estruturas do kernel", "KernelStack" to "Pilhas do kernel", "PageTables" to "Tabelas de páginas",
    "CmaTotal" to "Reservada para hardware", "CmaFree" to "Reservada livre",
)

@Composable
private fun Legend(color: Color, name: String, kb: Long) = Row(verticalAlignment = Alignment.CenterVertically) {
    Box(Modifier.size(10.dp).background(color, CircleShape))
    Box(Modifier.padding(start = 8.dp)) { ValueRow(name, "${gb(kb)} GB") }
}

@Composable
fun TurboScreen() {
    val context = LocalContext.current
    val activity = LocalActivity.current as MainActivity
    val scope = rememberCoroutineScope()
    val p by Prefs.flow.collectAsStateWithLifecycle()
    var apps by remember { mutableStateOf<List<GameApp>?>(null) }
    var all by remember { mutableStateOf(false) }
    var log by remember { mutableStateOf<List<String>>(emptyList()) }
    var active by remember { mutableStateOf(Booster.active) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { apps = withContext(Dispatchers.IO) { Booster.listApps(context) } }

    fun launchGame(g: GameApp) {
        if (busy) return
        scope.launch {
            busy = true
            log = withContext(Dispatchers.IO) { Booster.apply(context, g.pkg) }
            active = Booster.active
            busy = false
            if (OverlayService.running.value || activity.startOverlay())
                context.packageManager.getLaunchIntentForPackage(g.pkg)?.let { context.startActivity(it) }
        }
    }

    Screen("Turbo") {
        Panel {
            Hint("Escolha o que ajustar. Depois toque em um jogo para aplicar, ligar o overlay e abrir.")
            Toggle("Taxa máxima da tela", p.turboRefresh) { v -> Prefs.update { it.copy(turboRefresh = v) } }
            Toggle("Desligar economia de bateria", p.turboSaver) { v -> Prefs.update { it.copy(turboSaver = v) } }
            Toggle("Modo de jogo do Android", p.turboGameMode) { v -> Prefs.update { it.copy(turboGameMode = v) } }
            Toggle("Fechar apps em segundo plano", p.turboKill) { v -> Prefs.update { it.copy(turboKill = v) } }
            if (busy) Hint("Aplicando…")
            log.forEach { Hint("• $it") }
            if (active) OutlinedButton(enabled = !busy, onClick = {
                scope.launch {
                    busy = true
                    withContext(Dispatchers.IO) { Booster.restore() }
                    active = Booster.active
                    log = listOf(if (active) "Reative o acesso avançado para desfazer" else "Ajustes originais restaurados")
                    busy = false
                }
            }) { Text("Desfazer ajustes") }
        }
        Panel {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Heading(if (all) "Apps" else "Jogos")
                FilterChip(selected = all, onClick = { all = !all }, label = { Text("Mostrar todos") })
            }
            val shown = apps?.filter { all || it.isGame }
            when {
                shown == null -> Hint("Procurando jogos…")
                shown.isEmpty() -> Hint("Nenhum app se declara como jogo. Use \"Mostrar todos\" para achar o seu.")
                else -> shown.forEach { g ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
                        val icon = remember(g.pkg) { g.icon.toBitmap(96, 96).asImageBitmap() }
                        Image(icon, null, Modifier.size(36.dp))
                        Text(g.label, Modifier.weight(1f).padding(horizontal = 12.dp))
                        Button(enabled = !busy, onClick = { launchGame(g) }) { Text("Jogar") }
                    }
                }
            }
        }
    }
}

@Composable
private fun Toggle(label: String, value: Boolean, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(value, role = Role.Switch, onValueChange = onChange),
    Arrangement.SpaceBetween, Alignment.CenterVertically,
) {
    Text(label, Modifier.weight(1f).padding(end = 12.dp))
    Switch(value, null)
}

@Composable
fun OverlayScreen() {
    val context = LocalContext.current
    val activity = LocalActivity.current as MainActivity
    val running by OverlayService.running.collectAsStateWithLifecycle()
    val p by Prefs.flow.collectAsStateWithLifecycle()
    fun set(f: (Settings) -> Settings) = Prefs.update(f)

    Screen("Overlay") {
        Panel {
            Toggle("Mostrar sobre os jogos", running) { on ->
                if (on) activity.startOverlay() else OverlayService.stop(context)
            }
            Hint("Arraste o painel para mudar de lugar.")
            Toggle("Travar posição", p.locked) { v -> set { it.copy(locked = v) } }
            Hint("Travado, o painel deixa os toques passarem para o jogo.")
        }
        Panel {
            Heading("O que mostrar")
            Toggle("FPS", p.fps) { v -> set { it.copy(fps = v) } }
            Toggle("FPS médio e 1% low", p.frameStats) { v -> set { it.copy(frameStats = v) } }
            Toggle("CPU", p.cpu) { v -> set { it.copy(cpu = v) } }
            Toggle("Cada núcleo", p.cores) { v -> set { it.copy(cores = v) } }
            Toggle("GPU", p.gpu) { v -> set { it.copy(gpu = v) } }
            Toggle("RAM", p.ram) { v -> set { it.copy(ram = v) } }
            Toggle("Bateria", p.battery) { v -> set { it.copy(battery = v) } }
        }
        Panel {
            Heading("Aparência")
            ValueRow("Tamanho do texto", "${p.textSp}")
            Slider(p.textSp.toFloat(), { v -> set { it.copy(textSp = v.roundToInt()) } }, valueRange = 8f..20f)
            ValueRow("Fundo", "${p.background}%")
            Slider(p.background.toFloat(), { v -> set { it.copy(background = v.roundToInt()) } }, valueRange = 0f..100f)
        }
        Panel {
            Heading("Intervalo de leitura")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for ((ms, name) in listOf(500 to "0,5 s", 1000 to "1 s", 2000 to "2 s"))
                    FilterChip(selected = p.intervalMs == ms, onClick = { set { it.copy(intervalMs = ms) } }, label = { Text(name) })
            }
            Hint("Leituras mais rápidas gastam um pouco mais de CPU e bateria.")
        }
    }
}
