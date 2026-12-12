package com.nexusarcade.app.capture

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.IntentCompat
import com.nexusarcade.app.NexusApp
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Grava a tela (e opcionalmente o microfone) em MP4 usando MediaProjection. */
class RecordService : Service() {

    companion object {
        val recording = MutableStateFlow(false)

        fun dir(ctx: Context) = File(ctx.getExternalFilesDir(Environment.DIRECTORY_MOVIES), "NexusArcade").apply { mkdirs() }

        fun start(ctx: Context, resultCode: Int, data: Intent, withMic: Boolean) {
            val i = Intent(ctx, RecordService::class.java).putExtra("code", resultCode).putExtra("data", data).putExtra("mic", withMic)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        fun stop(ctx: Context) = ctx.startService(Intent(ctx, RecordService::class.java).setAction("stop"))
    }

    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var recorder: MediaRecorder? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { stopRecording(); stopSelf(); return START_NOT_STICKY }
        if (recording.value || intent == null) return START_NOT_STICKY

        // Android 14+: precisa estar em primeiro plano ANTES de pegar a MediaProjection
        val stopPi = PendingIntent.getService(this, 2, Intent(this, RecordService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        val notif = NotificationCompat.Builder(this, NexusApp.CHANNEL)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle("Gravando a tela")
            .setContentText("Toque em Parar para salvar o vídeo")
            .addAction(0, "Parar", stopPi)
            .setOngoing(true).build()
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0
        ServiceCompat.startForeground(this, 1, notif, type)

        val data = IntentCompat.getParcelableExtra(intent, "data", Intent::class.java) ?: return START_NOT_STICKY
        val mpm = getSystemService(MediaProjectionManager::class.java)
        projection = mpm.getMediaProjection(intent.getIntExtra("code", 0), data)?.apply {
            registerCallback(object : MediaProjection.Callback() {
                override fun onStop() { stopRecording(); stopSelf() }
            }, Handler(Looper.getMainLooper()))
        }
        startRecording(intent.getBooleanExtra("mic", true))
        return START_NOT_STICKY
    }

    private fun startRecording(withMic: Boolean) {
        val metrics = resources.displayMetrics
        // Limita o lado maior a 1280 px (bom equilíbrio entre qualidade e tamanho)
        val scale = minOf(1f, 1280f / maxOf(metrics.widthPixels, metrics.heightPixels))
        val w = ((metrics.widthPixels * scale).toInt() / 16) * 16
        val h = ((metrics.heightPixels * scale).toInt() / 16) * 16

        val name = "gravacao_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date()) + ".mp4"
        val file = File(dir(this), name)

        val rec = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
        try {
            if (withMic) rec.setAudioSource(MediaRecorder.AudioSource.MIC)
            rec.setVideoSource(MediaRecorder.VideoSource.SURFACE)
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setOutputFile(file.absolutePath)
            rec.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
            if (withMic) { rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC); rec.setAudioEncodingBitRate(128_000); rec.setAudioSamplingRate(44_100) }
            rec.setVideoSize(w, h)
            rec.setVideoFrameRate(30)
            rec.setVideoEncodingBitRate(6_000_000)
            rec.prepare()
            display = projection?.createVirtualDisplay(
                "NexusRecord", w, h, metrics.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, rec.surface, null, null,
            )
            rec.start()
            recorder = rec
            recording.value = true
        } catch (e: Exception) {
            rec.release()
            file.delete()
            stopSelf()
        }
    }

    private fun stopRecording() {
        if (!recording.value) return
        runCatching { recorder?.stop() }
        recorder?.release(); recorder = null
        display?.release(); display = null
        projection?.stop(); projection = null
        recording.value = false
    }

    override fun onDestroy() { stopRecording(); super.onDestroy() }
}
