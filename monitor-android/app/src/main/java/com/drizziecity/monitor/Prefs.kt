package com.drizziecity.monitor

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

data class Settings(
    val fps: Boolean = true,
    val frameStats: Boolean = true,
    val cpu: Boolean = true,
    val cores: Boolean = true,
    val gpu: Boolean = true,
    val ram: Boolean = true,
    val battery: Boolean = true,
    val textSp: Int = 12,
    val background: Int = 55,
    val intervalMs: Int = 1000,
    val locked: Boolean = false,
    val useRoot: Boolean = false,
    val turboRefresh: Boolean = true,
    val turboSaver: Boolean = true,
    val turboGameMode: Boolean = true,
    val turboKill: Boolean = true,
)

object Prefs {
    lateinit var raw: SharedPreferences
        private set
    private val _flow = MutableStateFlow(Settings())
    val flow: StateFlow<Settings> = _flow
    val current get() = _flow.value

    fun init(c: Context) {
        raw = c.getSharedPreferences("settings", Context.MODE_PRIVATE)
        val d = Settings()
        fun b(k: String, v: Boolean) = raw.getBoolean(k, v)
        _flow.value = Settings(
            b("fps", d.fps), b("frameStats", d.frameStats), b("cpu", d.cpu), b("cores", d.cores),
            b("gpu", d.gpu), b("ram", d.ram), b("battery", d.battery),
            raw.getInt("textSp", d.textSp), raw.getInt("background", d.background),
            raw.getInt("intervalMs", d.intervalMs), b("locked", d.locked), b("useRoot", d.useRoot),
            b("turboRefresh", d.turboRefresh), b("turboSaver", d.turboSaver),
            b("turboGameMode", d.turboGameMode), b("turboKill", d.turboKill),
        )
    }

    fun update(change: (Settings) -> Settings) {
        val s = change(current)
        _flow.value = s
        raw.edit {
            putBoolean("fps", s.fps); putBoolean("frameStats", s.frameStats)
            putBoolean("cpu", s.cpu); putBoolean("cores", s.cores); putBoolean("gpu", s.gpu)
            putBoolean("ram", s.ram); putBoolean("battery", s.battery)
            putInt("textSp", s.textSp); putInt("background", s.background)
            putInt("intervalMs", s.intervalMs); putBoolean("locked", s.locked)
            putBoolean("useRoot", s.useRoot)
            putBoolean("turboRefresh", s.turboRefresh); putBoolean("turboSaver", s.turboSaver)
            putBoolean("turboGameMode", s.turboGameMode); putBoolean("turboKill", s.turboKill)
        }
    }
}
