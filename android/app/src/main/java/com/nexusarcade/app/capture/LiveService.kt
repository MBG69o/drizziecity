package com.nexusarcade.app.capture

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.IntentCompat
import com.nexusarcade.app.NexusApp
import com.pedro.common.ConnectChecker
import com.pedro.library.rtmp.RtmpDisplay
import kotlinx.coroutines.flow.MutableStateFlow

/** Transmite a tela + áudio do jogo em RTMP para o servidor (que converte para HLS). */
class LiveService : Service(), ConnectChecker {

    companion object {
        /** offline | connecting | live | error:<motivo> */
        val state = MutableStateFlow("offline")

        fun start(ctx: Context, resultCode: Int, data: Intent, rtmpUrl: String) {
            val i = Intent(ctx, LiveService::class.java).putExtra("code", resultCode).putExtra("data", data).putExtra("url", rtmpUrl)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        fun stop(ctx: Context) = ctx.startService(Intent(ctx, LiveService::class.java).setAction("stop"))
    }

    private var display: RtmpDisplay? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { stopLive(); stopSelf(); return START_NOT_STICKY }
        if (intent == null || display?.isStreaming == true) return START_NOT_STICKY

        val stopPi = PendingIntent.getService(this, 4, Intent(this, LiveService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        val notif = NotificationCompat.Builder(this, NexusApp.CHANNEL)
            .setSmallIcon(android.R.drawable.presence_video_busy)
            .setContentTitle("Você está AO VIVO")
            .setContentText("Transmitindo a tela")
            .addAction(0, "Encerrar live", stopPi)
            .setOngoing(true).build()
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0
        ServiceCompat.startForeground(this, 2, notif, type)

        val data = IntentCompat.getParcelableExtra(intent, "data", Intent::class.java) ?: return START_NOT_STICKY
        val url = intent.getStringExtra("url") ?: return START_NOT_STICKY

        state.value = "connecting"
        val d = RtmpDisplay(this, true, this)
        d.setIntentResult(intent.getIntExtra("code", 0), data)
        // Android 10+: captura o áudio interno do jogo; antes disso usa o microfone
        val audioOk = if (Build.VERSION.SDK_INT >= 29) d.prepareInternalAudio(128 * 1024, 44100, true) else d.prepareAudio()
        val videoOk = d.prepareVideo(1280, 720, 30, 2500 * 1024, 0, 320)
        if (audioOk && videoOk) {
            d.startStream(url)
            display = d
        } else {
            state.value = "error:Este aparelho não suporta a codificação necessária"
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun stopLive() {
        display?.let { if (it.isStreaming) it.stopStream() }
        display = null
        if (!state.value.startsWith("error")) state.value = "offline"
    }

    override fun onDestroy() { stopLive(); super.onDestroy() }

    // ---- ConnectChecker (RootEncoder)
    override fun onConnectionStarted(url: String) { state.value = "connecting" }
    override fun onConnectionSuccess() { state.value = "live" }
    override fun onConnectionFailed(reason: String) {
        state.value = "error:Falha na conexão ($reason)"
        stopLive(); stopSelf()
    }
    override fun onNewBitrate(bitrate: Long) {}
    override fun onDisconnect() { if (state.value == "live") state.value = "offline" }
    override fun onAuthError() { state.value = "error:Chave da live recusada"; stopLive(); stopSelf() }
    override fun onAuthSuccess() {}
}
