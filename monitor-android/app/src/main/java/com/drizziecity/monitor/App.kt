package com.drizziecity.monitor

import android.app.Application

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        Prefs.init(this)
        Shell.init(this)
        Monitor.init(this)
        if (Prefs.current.useRoot) Thread { Shell.tryRoot() }.start()
    }
}
