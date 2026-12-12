package com.nexusarcade.app.mc

import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.nexusarcade.app.NexusApp
import com.nexusarcade.app.ui.MainActivity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

data class TunnelState(
    val mode: String = "off",       // off | host | client
    val roomId: String? = null,
    val roomName: String? = null,
    val status: String = "",
    val online: Boolean = false,
    val players: Int = 0,
    val error: String? = null,
)

/** Mantém o túnel vivo enquanto o jogador está dentro do Minecraft. */
class McTunnelService : Service(), TunnelListener {

    companion object {
        private val _state = MutableStateFlow(TunnelState())
        val state: StateFlow<TunnelState> = _state

        fun startHost(ctx: Context, relayHost: String, relayPort: Int, roomId: String, roomName: String, key: String) =
            start(ctx, Intent(ctx, McTunnelService::class.java).setAction("host")
                .putExtra("relayHost", relayHost).putExtra("relayPort", relayPort)
                .putExtra("room", roomId).putExtra("name", roomName).putExtra("key", key))

        fun startClient(ctx: Context, relayHost: String, relayPort: Int, roomId: String, roomName: String, lanMode: Boolean) =
            start(ctx, Intent(ctx, McTunnelService::class.java).setAction("client")
                .putExtra("relayHost", relayHost).putExtra("relayPort", relayPort)
                .putExtra("room", roomId).putExtra("name", roomName).putExtra("lan", lanMode))

        fun stop(ctx: Context) = ctx.startService(Intent(ctx, McTunnelService::class.java).setAction("stop"))

        private fun start(ctx: Context, i: Intent) {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }
    }

    private var host: HostTunnel? = null
    private var client: ClientTunnel? = null
    private var multicastLock: WifiManager.MulticastLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: return START_NOT_STICKY
        if (action == "stop") { stopSelf(); return START_NOT_STICKY }

        teardown()
        val relayHost = intent.getStringExtra("relayHost")!!
        val relayPort = intent.getIntExtra("relayPort", 19200)
        val room = intent.getStringExtra("room")!!
        val name = intent.getStringExtra("name") ?: room

        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        ServiceCompat.startForeground(this, 3, notification(if (action == "host") "Compartilhando: $name" else "Conectado a: $name"), type)
        acquireLocks()

        _state.value = TunnelState(mode = action, roomId = room, roomName = name, status = "Conectando ao relay…")
        if (action == "host") {
            host = HostTunnel(relayHost, relayPort, room, intent.getStringExtra("key")!!, this).also { it.start() }
        } else {
            client = ClientTunnel(relayHost, relayPort, room, intent.getBooleanExtra("lan", true), this).also { it.start() }
        }
        return START_NOT_STICKY
    }

    override fun onStatus(text: String, online: Boolean) {
        _state.value = _state.value.copy(status = text, online = online, error = null)
    }
    override fun onPlayers(count: Int) { _state.value = _state.value.copy(players = count) }
    override fun onError(msg: String) { _state.value = _state.value.copy(error = msg) }

    private fun notification(text: String): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, McTunnelService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, NexusApp.CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_upload_done)
            .setContentTitle("Minecraft multiplayer")
            .setContentText(text)
            .setContentIntent(open)
            .addAction(0, "Parar", stop)
            .setOngoing(true)
            .build()
    }

    @SuppressLint("WakelockTimeout")
    private fun acquireLocks() {
        val wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        multicastLock = wifi.createMulticastLock("nexus-mc").apply { setReferenceCounted(false); acquire() }
        @Suppress("DEPRECATION")
        wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "nexus-mc").apply { setReferenceCounted(false); acquire() }
        wakeLock = (getSystemService(POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nexus:mc").apply { setReferenceCounted(false); acquire() }
    }

    private fun teardown() {
        host?.stop(); host = null
        client?.stop(); client = null
        multicastLock?.release(); wifiLock?.release(); wakeLock?.release()
        multicastLock = null; wifiLock = null; wakeLock = null
    }

    override fun onDestroy() {
        teardown()
        _state.value = TunnelState()
        super.onDestroy()
    }
}
