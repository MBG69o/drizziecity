package com.drizziecity.monitor

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.os.Build
import android.os.IBinder
import android.provider.Settings.canDrawOverlays
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

class OverlayService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var wm: WindowManager
    private var view: OverlayView? = null
    private lateinit var params: WindowManager.LayoutParams

    private val screen = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            if (i.action == Intent.ACTION_SCREEN_OFF) Monitor.release(this@OverlayService)
            else Monitor.acquire(this@OverlayService)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startInForeground()
        if (intent?.action == ACTION_STOP || !canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (view == null) show()
        return START_STICKY
    }

    private fun startInForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("overlay", "Overlay", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, OverlayService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "overlay")
            .setSmallIcon(R.drawable.ic_monitor)
            .setContentTitle("Overlay ligado")
            .setContentText("Toque para abrir o Drizzie Monitor")
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Desligar", stop).build())
            .build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
    }

    private fun show() {
        wm = getSystemService(WindowManager::class.java)
        params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, 0, PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = Prefs.raw.getInt("x", 24)
            y = Prefs.raw.getInt("y", 120)
        }
        applyLock(Prefs.current.locked)
        val v = OverlayView(this)
        makeDraggable(v)
        wm.addView(v, params)
        view = v
        _running.value = true
        Monitor.acquire(this)
        registerReceiver(screen, IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_SCREEN_ON) })
        scope.launch {
            var locked = Prefs.current.locked
            combine(Monitor.snapshot, Prefs.flow) { a, b -> a to b }.collect { (snap, set) ->
                v.update(snap, set)
                if (set.locked != locked) {
                    locked = set.locked
                    applyLock(locked)
                    wm.updateViewLayout(v, params)
                }
            }
        }
    }

    private fun applyLock(locked: Boolean) {
        params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
            if (locked) WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE else 0
        // Android 12+ bloqueia o toque no jogo se a janela por cima tiver mais de 80% de opacidade.
        params.alpha = if (locked && Build.VERSION.SDK_INT >= 31) 0.8f else 1f
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun makeDraggable(v: View) {
        var dx = 0f
        var dy = 0f
        v.setOnTouchListener { _, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> { dx = params.x - e.rawX; dy = params.y - e.rawY }
                MotionEvent.ACTION_MOVE -> {
                    val m = resources.displayMetrics
                    params.x = (e.rawX + dx).roundToInt().coerceIn(0, (m.widthPixels - v.width).coerceAtLeast(0))
                    params.y = (e.rawY + dy).roundToInt().coerceIn(0, (m.heightPixels - v.height).coerceAtLeast(0))
                    wm.updateViewLayout(v, params)
                }
                MotionEvent.ACTION_UP -> Prefs.raw.edit { putInt("x", params.x); putInt("y", params.y) }
            }
            true
        }
    }

    override fun onDestroy() {
        scope.cancel()
        view?.let {
            wm.removeView(it)
            unregisterReceiver(screen)
            Monitor.release(this)
        }
        view = null
        _running.value = false
        super.onDestroy()
    }

    companion object {
        private const val ACTION_STOP = "stop"
        private val _running = MutableStateFlow(false)
        val running: StateFlow<Boolean> = _running

        fun start(c: Context) { c.startForegroundService(Intent(c, OverlayService::class.java)) }
        fun stop(c: Context) { c.stopService(Intent(c, OverlayService::class.java)) }
    }
}

/** Linhas de rótulo + valor em fonte monoespaçada, no estilo dos monitores de PC. */
class OverlayView(context: Context) : View(context) {
    private data class Line(val label: String, val value: String, val color: Int)

    private var lines = emptyList<Line>()
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        setShadowLayer(3f, 0f, 1f, 0xFF000000.toInt())
    }
    private val back = Paint(Paint.ANTI_ALIAS_FLAG)
    private var maxWidth = 0

    fun update(s: Snapshot, p: Settings) {
        text.textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, p.textSp.toFloat(), resources.displayMetrics)
        back.color = (p.background * 255 / 100 shl 24) or 0x101113
        lines = buildList {
            if (p.fps) add(Line("FPS", s.fps?.toString() ?: "--", FPS))
            if (p.frameStats) s.session?.takeIf { it.pkg == s.pkg }?.let {
                add(Line("AVG", "${it.avgFps.roundToInt()}  1% ${it.low1Fps.roundToInt()}", FPS))
            }
            if (p.cpu) {
                val top = s.cores.mapNotNull { it.khz }.maxOrNull()
                add(Line("CPU", listOfNotNull(
                    s.cpu?.let { "%3.0f%%".format(it) }, top?.let(::ghz), s.cpuTemp?.let { "%.0f°".format(it) },
                ).joinToString(" ").ifEmpty { "--" }, CPU))
            }
            if (p.cores) s.cores.chunked(4).forEachIndexed { i, row ->
                val cells = row.map { c -> c.usage?.let { "%3.0f".format(it) } ?: c.khz?.let { "%.1f".format(it / 1e6) } ?: " --" }
                add(Line("C${i * 4}-${i * 4 + row.size - 1}", cells.joinToString(" "), CPU))
            }
            if (p.gpu) s.gpu?.let { add(Line("GPU", "%3d%%".format(it), GPU)) }
            if (p.ram) add(Line("RAM", "%3.0f%% %s/%s".format(s.memory.usedPct, gb(s.memory.usedKb), gb(s.memory.totalKb)), RAM))
            if (p.battery) add(Line("BAT", listOfNotNull(
                s.batteryPct?.let { "%3d%%".format(it) }, s.batteryTemp?.let { "%.0f°".format(it) },
                s.batteryWatts?.let { "%.1fW".format(it) },
            ).joinToString(" "), BAT))
        }
        requestLayout()
        invalidate()
    }

    private val pad get() = (text.textSize * 0.5f).toInt()
    private val labelWidth get() = text.measureText("00000")
    private var shape = 0f to 0

    override fun onMeasure(w: Int, h: Int) {
        val content = (labelWidth + (lines.maxOfOrNull { text.measureText(it.value) } ?: 0f)).toInt() + pad * 2
        // Só cresce, para o painel não ficar tremendo a cada leitura; recomeça se o formato mudar.
        val key = text.textSize to lines.size
        maxWidth = if (key == shape) maxOf(maxWidth, content) else content
        shape = key
        setMeasuredDimension(maxWidth, (lines.size * text.fontSpacing).toInt() + pad * 2)
    }

    override fun onDraw(c: Canvas) {
        val r = pad.toFloat()
        c.drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), r, r, back)
        var y = pad - text.ascent()
        for (l in lines) {
            text.color = l.color
            c.drawText(l.label, pad.toFloat(), y, text)
            text.color = 0xFFFFFFFF.toInt()
            c.drawText(l.value, pad + labelWidth, y, text)
            y += text.fontSpacing
        }
    }

    private companion object {
        const val FPS = 0xFF6DB1F8.toInt()
        const val CPU = 0xFFFF9A62.toInt()
        const val RAM = 0xFF3FD6B8.toInt()
        const val GPU = 0xFFB9ADF8.toInt()
        const val BAT = 0xFFC9CDD3.toInt()
    }
}

fun gb(kb: Long): String = "%.1f".format(kb / 1048576.0)
fun ghz(khz: Long): String = "%.2fGHz".format(khz / 1e6)
