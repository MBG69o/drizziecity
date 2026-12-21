package com.drizzie.files.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.drizzie.files.MainActivity
import com.drizzie.files.R

/**
 * Serviço em primeiro plano que mantém o app vivo enquanto há transferências em
 * andamento ou o servidor Wi-Fi está ligado.
 */
class KeepAliveService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val text = KeepAlive.description()
        if (text == null) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        val n = buildNotification(this, text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(ID, n)
        }
        return START_NOT_STICKY
    }

    companion object {
        private const val ID = 42
        private const val CHANNEL = "background"

        fun buildNotification(ctx: Context, text: String): Notification {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL, "Tarefas em segundo plano", NotificationManager.IMPORTANCE_LOW)
                )
            }
            val pi = PendingIntent.getActivity(
                ctx, 0, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            return NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("Drizzie Files")
                .setContentText(text)
                .setOngoing(true)
                .setContentIntent(pi)
                .build()
        }
    }
}

/** Contador de motivos para manter o serviço ligado. */
object KeepAlive {
    private val reasons = LinkedHashMap<String, String>()

    @Synchronized
    fun description(): String? = reasons.values.lastOrNull()

    @Synchronized
    fun acquire(ctx: Context, key: String, text: String) {
        reasons[key] = text
        val i = Intent(ctx, KeepAliveService::class.java)
        runCatching { ContextCompat.startForegroundService(ctx, i) }
    }

    @Synchronized
    fun release(ctx: Context, key: String) {
        if (reasons.remove(key) == null) return
        val i = Intent(ctx, KeepAliveService::class.java)
        if (reasons.isEmpty()) runCatching { ctx.stopService(i) }
        else runCatching { ctx.startService(i) } // atualiza o texto da notificação
    }
}
