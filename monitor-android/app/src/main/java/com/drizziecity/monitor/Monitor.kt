package com.drizziecity.monitor

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.display.DisplayManager
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.view.Display
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.File
import kotlin.math.abs

data class Core(val index: Int, val usage: Float?, val khz: Long?, val maxKhz: Long?)

data class Memory(
    val totalKb: Long = 0,
    val availableKb: Long = 0,
    val freeKb: Long = 0,
    val swapTotalKb: Long = 0,
    val swapUsedKb: Long = 0,
    val lowThresholdKb: Long = 0,
    val low: Boolean = false,
    val raw: Map<String, Long> = emptyMap(),
) {
    val usedKb get() = (totalKb - availableKb).coerceAtLeast(0)
    val reclaimableKb get() = (availableKb - freeKb).coerceAtLeast(0)
    val usedPct get() = if (totalKb > 0) usedKb * 100f / totalKb else 0f
}

data class Snapshot(
    val advanced: Boolean = false,
    val pkg: String? = null,
    val fps: Int? = null,
    val session: FrameStats? = null,
    val cpu: Float? = null,
    val cores: List<Core> = emptyList(),
    val cpuTemp: Float? = null,
    val gpu: Int? = null,
    val memory: Memory = Memory(),
    val processes: List<Pair<String, Long>> = emptyList(),
    val batteryPct: Int? = null,
    val batteryTemp: Float? = null,
    val batteryWatts: Float? = null,
    val thermalStatus: Int? = null,
    val screenHz: Float = 0f,
)

data class History(
    val fps: List<Float?> = emptyList(),
    val cpu: List<Float?> = emptyList(),
    val ram: List<Float?> = emptyList(),
)

/** Laço de leitura compartilhado pela tela do app e pelo overlay; só roda enquanto alguém usa. */
object Monitor {
    private lateinit var app: Context
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val users = HashSet<Any>()
    private var job: Job? = null

    private val _snapshot = MutableStateFlow(Snapshot())
    val snapshot: StateFlow<Snapshot> = _snapshot
    private val _history = MutableStateFlow(History())
    val history: StateFlow<History> = _history

    /** A lista de processos só é lida com a aba Memória aberta. */
    @Volatile var wantProcesses = false

    private var prevStat: Map<Int, Parsers.CpuTimes> = emptyMap()
    private var session: FrameSession? = null
    @Volatile private var resetRequested = false
    private var pkg: String? = null
    private var temp: Float? = null
    private var procs: List<Pair<String, Long>> = emptyList()
    private var homePackages: Set<String> = emptySet()
    private var tick = 0

    fun init(context: Context) {
        app = context.applicationContext
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        homePackages = app.packageManager.queryIntentActivities(home, 0)
            .map { it.activityInfo.packageName }.toSet()
    }

    @Synchronized fun acquire(user: Any) {
        users += user
        if (job?.isActive == true) return
        job = scope.launch {
            prevStat = emptyMap()
            session?.interrupt()
            while (isActive) {
                val start = System.nanoTime()
                val s = runCatching { sample() }.getOrNull()
                if (s != null) {
                    _snapshot.value = s
                    _history.value = _history.value.let {
                        History(it.fps.push(s.fps?.toFloat()), it.cpu.push(s.cpu), it.ram.push(s.memory.usedPct))
                    }
                }
                val spent = (System.nanoTime() - start) / 1_000_000
                delay((Prefs.current.intervalMs - spent).coerceAtLeast(100))
            }
        }
    }

    @Synchronized fun release(user: Any) {
        users -= user
        if (users.isEmpty()) { job?.cancel(); job = null }
    }

    fun resetSession() { resetRequested = true }

    private fun List<Float?>.push(v: Float?) = (this + v).takeLast(HISTORY)

    private fun sample(): Snapshot {
        val advanced = Shell.ready
        var stat = emptyMap<Int, Parsers.CpuTimes>()
        var gpu: Int? = null
        var fps: Int? = null
        if (resetRequested) { session = null; resetRequested = false }

        if (advanced) {
            val slow = tick++ % 3 == 0
            val cmd = listOf(
                "grep ^cpu /proc/stat",
                GPU_CMD,
                FOREGROUND_CMD,
                if (slow) THERMAL_CMD else ":",
                if (slow && wantProcesses) "ps -A -o RSS,NAME | sort -rn | head -n 20" else ":",
            ).joinToString("; echo '$SEP'; ")
            val parts = Shell.exec(cmd)?.split(SEP).orEmpty()
            stat = Parsers.procStat(parts.getOrElse(0) { "" })
            gpu = Regex("\\d+").find(parts.getOrElse(1) { "" })?.value?.toIntOrNull()?.takeIf { it in 0..100 }
            pkg = Parsers.foregroundPackage(parts.getOrElse(2) { "" })
            if (slow) {
                temp = Parsers.cpuTemp(parts.getOrElse(3) { "" })
                if (wantProcesses) procs = Parsers.processes(parts.getOrElse(4) { "" })
            }
            fps = pkg?.let { readFps(it) }
        } else {
            pkg = null; temp = null; procs = emptyList()
        }

        val cores = (0 until Runtime.getRuntime().availableProcessors().coerceAtLeast(coreCount)).map { i ->
            val dir = "/sys/devices/system/cpu/cpu$i/cpufreq"
            Core(i, Parsers.usage(prevStat[i], stat[i]), readLong("$dir/scaling_cur_freq"), readLong("$dir/cpuinfo_max_freq"))
        }
        val total = Parsers.usage(prevStat[-1], stat[-1])
        prevStat = stat

        val battery = app.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        return Snapshot(
            advanced = advanced,
            pkg = pkg,
            fps = fps,
            session = session?.stats(),
            cpu = total,
            cores = cores,
            cpuTemp = temp,
            gpu = gpu,
            memory = readMemory(),
            processes = procs,
            batteryPct = battery?.let {
                val level = it.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                val scale = it.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
                if (level >= 0 && scale > 0) level * 100 / scale else null
            },
            batteryTemp = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0)?.takeIf { it > 0 }?.div(10f),
            batteryWatts = readWatts(battery),
            thermalStatus = if (Build.VERSION.SDK_INT >= 29)
                app.getSystemService(PowerManager::class.java).currentThermalStatus else null,
            screenHz = app.getSystemService(DisplayManager::class.java)
                .getDisplay(Display.DEFAULT_DISPLAY)?.refreshRate ?: 0f,
        )
    }

    /** null = o sistema não informou quadros para este app; 0 = a imagem está parada. */
    private fun readFps(pkg: String): Int? {
        val list = Shell.exec("dumpsys SurfaceFlinger --list | grep -F '$pkg/'") ?: return null
        val layers = Parsers.gameLayers(list, pkg)
        if (layers.isEmpty()) return null
        val now = System.nanoTime() // mesmo relógio (CLOCK_MONOTONIC) usado pelo SurfaceFlinger
        val cmd = layers.joinToString("; echo '$SEP'; ") {
            "dumpsys SurfaceFlinger --latency '" + it.replace("'", "'\\''") + "'"
        }
        val best = Shell.exec(cmd)?.split(SEP).orEmpty()
            .map { Parsers.presentTimes(it.trimStart()) }
            .filter { it.isNotEmpty() }
            .maxByOrNull { Parsers.fps(it, now) } ?: return null

        // A sessão pertence ao jogo: abrir este app ou a tela inicial não apaga o resultado.
        if (pkg != app.packageName && pkg !in homePackages) {
            val s = session?.takeIf { it.pkg == pkg } ?: FrameSession(pkg).also { session = it }
            s.add(best)
        } else {
            session?.interrupt()
        }
        return Parsers.fps(best, now)
    }

    private fun readMemory(): Memory {
        val info = ActivityManager.MemoryInfo()
        app.getSystemService(ActivityManager::class.java).getMemoryInfo(info)
        val m = Parsers.memInfo(runCatching { File("/proc/meminfo").readText() }.getOrDefault(""))
        val swap = m["SwapTotal"] ?: 0
        return Memory(
            totalKb = info.totalMem / 1024,
            availableKb = info.availMem / 1024,
            freeKb = m["MemFree"] ?: 0,
            swapTotalKb = swap,
            swapUsedKb = swap - (m["SwapFree"] ?: swap),
            lowThresholdKb = info.threshold / 1024,
            low = info.lowMemory,
            raw = m,
        )
    }

    /** Potência só faz sentido descarregando; no carregador o valor seria o da recarga. */
    private fun readWatts(battery: Intent?): Float? {
        if (battery == null || battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0) return null
        val mv = battery.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0)
        val cur = abs(app.getSystemService(BatteryManager::class.java)
            .getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW))
        // A API define µA, mas alguns fabricantes informam mA.
        val amps = if (cur < 20_000) cur / 1e3f else cur / 1e6f
        return (mv / 1000f * amps).takeIf { it in 0.05f..40f }
    }

    private val coreCount by lazy {
        File("/sys/devices/system/cpu").list()?.count { it.matches(Regex("cpu\\d+")) } ?: 0
    }

    private fun readLong(path: String) = runCatching { File(path).readText().trim().toLong() }.getOrNull()

    const val HISTORY = 90
    private const val SEP = "@@--@@"
    private const val FOREGROUND_CMD = "dumpsys activity activities | grep -m1 -E 'ResumedActivity.*ActivityRecord'"
    private const val GPU_CMD =
        "for f in /sys/class/kgsl/kgsl-3d0/gpu_busy_percentage /sys/kernel/gpu/gpu_busy " +
            "/sys/class/misc/mali0/device/utilization; do cat \$f 2>/dev/null && break; done"
    private const val THERMAL_CMD =
        "for z in /sys/class/thermal/thermal_zone*; do t=; v=; read t < \$z/type; read v < \$z/temp; echo \"\$t \$v\"; done"
}
