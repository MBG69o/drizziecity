package com.nexusarcade.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.nexusarcade.app.data.Api
import com.nexusarcade.app.data.Session

class NexusApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Session.init(this)
        Api.init(Session.serverUrl)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, "Gravação, lives e Minecraft", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }

    companion object { const val CHANNEL = "nexus_services" }
}
