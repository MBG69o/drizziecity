package com.drizziecity.monitor

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.drawable.Drawable
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display
import androidx.core.content.edit

data class GameApp(val pkg: String, val label: String, val icon: Drawable, val isGame: Boolean)

/** Ajustes reversíveis: o valor anterior é guardado antes de cada mudança. */
object Booster {
    private const val SAVED = "turbo_saved"

    val active get() = Prefs.raw.contains(SAVED)

    fun listApps(c: Context): List<GameApp> {
        val pm = c.packageManager
        return pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.applicationInfo }
            .distinctBy { it.packageName }
            .filter { it.packageName != c.packageName }
            .map {
                @Suppress("DEPRECATION")
                val game = it.category == ApplicationInfo.CATEGORY_GAME || it.flags and ApplicationInfo.FLAG_IS_GAME != 0
                GameApp(it.packageName, it.loadLabel(pm).toString(), it.loadIcon(pm), game)
            }
            .sortedBy { it.label.lowercase() }
    }

    /** Aplica os ajustes escolhidos e devolve o que de fato aconteceu com cada um. */
    fun apply(c: Context, pkg: String?): List<String> {
        val s = Prefs.current
        val log = ArrayList<String>()
        if (Shell.ready) {
            restore() // parte sempre do estado original
            val saved = ArrayList<String>()
            fun remember(entry: String) {
                saved += entry
                // grava antes de alterar: se o app morrer no meio, ainda dá para desfazer
                Prefs.raw.edit(commit = true) { putString(SAVED, saved.joinToString("\n")) }
            }

            if (s.turboRefresh) {
                val hz = maxRefresh(c)
                for (key in listOf("peak_refresh_rate", "min_refresh_rate")) {
                    remember("system $key ${get("system", key)}")
                    Shell.exec("settings put system $key $hz")
                }
                val ok = get("system", "min_refresh_rate").toFloatOrNull() == hz
                log += if (ok) "Tela pedida em ${hz.toInt()} Hz" else "O sistema recusou mudar a taxa da tela"
            }
            if (s.turboSaver) {
                if (get("global", "low_power") == "1") {
                    remember("saver 1")
                    Shell.exec("cmd power set-mode 0")
                    log += if (get("global", "low_power") == "1") "Não foi possível desligar a economia de bateria"
                    else "Economia de bateria desligada"
                } else log += "Economia de bateria já estava desligada"
            }
            if (s.turboGameMode && pkg != null) {
                if (Build.VERSION.SDK_INT >= 31) {
                    remember("game $pkg")
                    Shell.exec("cmd game mode performance $pkg")
                    log += "Modo de jogo \"desempenho\" pedido (só tem efeito em jogos compatíveis)"
                } else log += "Modo de jogo exige Android 12 ou mais novo"
            }
        } else if (s.turboRefresh || s.turboSaver || s.turboGameMode) {
            log += "Taxa da tela, economia e modo de jogo exigem o acesso avançado"
        }
        if (s.turboKill) log += freeRam(c, pkg)
        return log
    }

    fun restore() {
        val saved = Prefs.raw.getString(SAVED, null) ?: return
        if (!Shell.ready) return
        for (line in saved.lines()) {
            val p = line.split(' ')
            when (p[0]) {
                "system" -> Shell.exec(
                    if (p[2] == "null") "settings delete system ${p[1]}" else "settings put system ${p[1]} ${p[2]}",
                )
                "saver" -> Shell.exec("cmd power set-mode 1")
                "game" -> Shell.exec("cmd game mode standard ${p[1]}")
            }
        }
        Prefs.raw.edit(commit = true) { remove(SAVED) }
    }

    /** Encerra apps em segundo plano que o próprio sistema considera seguros de encerrar. */
    fun freeRam(c: Context, keep: String?): String {
        val am = c.getSystemService(ActivityManager::class.java)
        fun avail() = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }.availMem
        val before = avail()
        when {
            Shell.ready -> Shell.exec("am kill-all")
            Build.VERSION.SDK_INT < 34 ->
                listApps(c).filter { it.pkg != keep }.forEach { am.killBackgroundProcesses(it.pkg) }
            else -> return "No Android 14 ou mais novo, liberar RAM exige o acesso avançado"
        }
        Thread.sleep(1200)
        val mb = (avail() - before) / 1024 / 1024
        return if (mb > 0) "$mb MB de RAM liberados" else "Nenhuma RAM extra para liberar"
    }

    private fun get(space: String, key: String) =
        Shell.exec("settings get $space $key")?.trim().orEmpty().ifEmpty { "null" }

    fun maxRefresh(c: Context): Float = c.getSystemService(DisplayManager::class.java)
        .getDisplay(Display.DEFAULT_DISPLAY).supportedModes.maxOf { it.refreshRate }
}
