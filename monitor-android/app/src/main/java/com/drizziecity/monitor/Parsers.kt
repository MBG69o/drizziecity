package com.drizziecity.monitor

/** Leitura dos textos do sistema. Sem dependência do Android, para poder ser testada na JVM. */
object Parsers {

    data class CpuTimes(val busy: Long, val total: Long)

    /** /proc/stat → tempos acumulados; a chave -1 é o total e as demais são os núcleos. */
    fun procStat(text: String): Map<Int, CpuTimes> {
        val out = HashMap<Int, CpuTimes>()
        for (line in text.lineSequence()) {
            if (!line.startsWith("cpu")) continue
            val p = line.trim().split(Regex("\\s+"))
            val id = if (p[0] == "cpu") -1 else p[0].drop(3).toIntOrNull() ?: continue
            // user nice system idle iowait irq softirq steal (guest já está contado em user)
            val v = p.drop(1).take(8).mapNotNull { it.toLongOrNull() }
            if (v.size < 4) continue
            val total = v.sum()
            val idle = v[3] + (v.getOrNull(4) ?: 0)
            out[id] = CpuTimes(total - idle, total)
        }
        return out
    }

    fun usage(prev: CpuTimes?, now: CpuTimes?): Float? {
        if (prev == null || now == null) return null
        val total = now.total - prev.total
        if (total <= 0) return null
        return ((now.busy - prev.busy).toFloat() / total * 100f).coerceIn(0f, 100f)
    }

    /** /proc/meminfo → valores em kB, na ordem original. */
    fun memInfo(text: String): Map<String, Long> {
        val out = LinkedHashMap<String, Long>()
        for (line in text.lineSequence()) {
            val i = line.indexOf(':')
            if (i <= 0) continue
            val v = line.substring(i + 1).trim().substringBefore(' ').toLongOrNull() ?: continue
            out[line.substring(0, i).trim()] = v
        }
        return out
    }

    /** Linha "…ResumedActivity… u0 com.jogo/.Tela t12" → com.jogo */
    fun foregroundPackage(text: String): String? =
        Regex("""\bu\d+ ([A-Za-z0-9_.]+)/""").find(text)?.groupValues?.get(1)

    private val ignoredLayers = listOf(
        "Background for", "Bounds for", "ActivityRecord", "Splash Screen", "bbq-wrapper", "Input", "Dim",
    )

    /** `dumpsys SurfaceFlinger --list` → camadas em que o jogo pode estar desenhando. */
    fun gameLayers(list: String, pkg: String): List<String> = list.lineSequence()
        .map { it.trim() }
        // Android 14+: RequestedLayerState{nome#id parentId=…}
        .map { l ->
            if (l.startsWith("RequestedLayerState{"))
                l.removePrefix("RequestedLayerState{").substringBefore(" parentId=").removeSuffix("}")
            else l
        }
        .filter { l -> l.contains("$pkg/") && ignoredLayers.none { l.startsWith(it) } }
        .distinct()
        .sortedByDescending { it.startsWith("SurfaceView") }
        .take(6)
        .toList()

    /** `dumpsys SurfaceFlinger --latency` → instantes (ns) em que cada quadro foi exibido. */
    fun presentTimes(text: String): LongArray = text.lineSequence().drop(1)
        .mapNotNull { line ->
            val p = line.trim().split(Regex("\\s+"))
            if (p.size < 3) null else p[1].toLongOrNull()
        }
        // 0 = posição vazia; Long.MAX = quadro ainda não exibido
        .filter { it > 0 && it < Long.MAX_VALUE }
        .distinct().sorted().toList().toLongArray()

    private const val SECOND = 1_000_000_000L

    /** Quadros exibidos no último segundo, vistos no instante [now]. */
    fun fps(times: LongArray, now: Long): Int {
        // Os quadros mais novos ainda não têm horário confirmado: contar até o último
        // confirmado evita mostrar 58 em um jogo a 60. Se a imagem parou, conta até agora.
        val last = times.lastOrNull { it <= now } ?: return 0
        val end = if (now - last < SECOND / 4) last else now
        val w = times.filter { it > end - SECOND && it <= end }
        // O histórico guarda ~127 quadros: acima disso ele não cobre o segundo inteiro.
        if (w.size >= 120 && w.size >= times.count { it <= now } - 1) {
            val span = w.last() - w.first()
            if (span > 0) return Math.round((w.size - 1).toDouble() * SECOND / span).toInt()
        }
        return w.size
    }

    /** Linhas "tipo valor" das zonas térmicas → temperatura mais alta da CPU em °C. */
    fun cpuTemp(text: String): Float? = text.lineSequence().mapNotNull { line ->
        val type = line.substringBeforeLast(' ').lowercase()
        if (!Regex("cpu|soc|tsens|ap_therm|^ap$|big|little").containsMatchIn(type)) return@mapNotNull null
        val raw = line.substringAfterLast(' ').toFloatOrNull() ?: return@mapNotNull null
        val c = if (raw > 1000) raw / 1000 else if (raw > 200) raw / 10 else raw
        c.takeIf { it in 10f..125f }
    }.maxOrNull()

    /** `ps -o RSS,NAME` ordenado → (nome, kB) */
    fun processes(text: String): List<Pair<String, Long>> = text.lineSequence().mapNotNull { l ->
        val p = l.trim().split(Regex("\\s+"), limit = 2)
        val kb = p[0].toLongOrNull() ?: return@mapNotNull null
        if (p.size < 2 || kb <= 0) null else p[1] to kb
    }.toList()
}

/** Acumula os tempos de quadro de uma partida. */
class FrameSession(val pkg: String) {
    private val frameMs = ArrayDeque<Float>()
    private var last = 0L

    fun add(times: LongArray) {
        if (last != 0L && times.isNotEmpty() && last !in times) last = 0L // buraco entre leituras
        for (t in times) {
            if (t <= last) continue
            if (last != 0L) {
                val ms = (t - last) / 1e6f
                if (ms < 2000f) { // pausas longas (telas paradas) não são travadas do jogo
                    if (frameMs.size >= MAX) frameMs.removeFirst()
                    frameMs.addLast(ms)
                }
            }
            last = t
        }
    }

    /** Ao trocar de tela: o próximo quadro não deve ser comparado com o último. */
    fun interrupt() { last = 0L }

    fun stats(): FrameStats? {
        if (frameMs.size < 30) return null
        val sorted = frameMs.sortedDescending()
        val worst = sorted.take(maxOf(1, sorted.size / 100))
        return FrameStats(
            pkg = pkg,
            frames = frameMs.size,
            avgFps = (1000.0 * frameMs.size / frameMs.sumOf { it.toDouble() }).toFloat(),
            low1Fps = (1000.0 * worst.size / worst.sumOf { it.toDouble() }).toFloat(),
            worstMs = sorted.first(),
        )
    }

    private companion object { const val MAX = 36_000 } // ~10 min a 60 FPS
}

data class FrameStats(
    val pkg: String,
    val frames: Int,
    val avgFps: Float,
    val low1Fps: Float,
    val worstMs: Float,
)
