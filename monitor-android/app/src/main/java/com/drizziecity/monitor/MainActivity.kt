package com.drizziecity.monitor

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION
import android.provider.Settings.canDrawOverlays
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource

object Ui {
    val bg = Color(0xFF111214)
    val card = Color(0xFF191B1E)
    val track = Color(0xFF2B2E33)
    val text = Color(0xFFEFEFEF)
    val dim = Color(0xFFA6A9AE)
    // A cor acompanha a métrica em todas as telas.
    val fps = Color(0xFF338CED)
    val cpu = Color(0xFFE76624)
    val ram = Color(0xFF00A888)
    val warn = Color(0xFFF2A600)
}

class MainActivity : ComponentActivity() {
    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val bars = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        setContent {
            MaterialTheme(
                darkColorScheme(
                    primary = Ui.fps, onPrimary = Color.White, background = Ui.bg, surface = Ui.bg,
                    surfaceContainer = Ui.card, onSurface = Ui.text, onSurfaceVariant = Ui.dim,
                    onBackground = Ui.text, secondaryContainer = Ui.track, onSecondaryContainer = Ui.text,
                    surfaceContainerHighest = Ui.track, outline = Color(0xFF5B5F66),
                ),
            ) {
                var tab by rememberSaveable { mutableIntStateOf(0) }
                val tabs = listOf(
                    "Monitor" to R.drawable.ic_monitor, "Memória" to R.drawable.ic_memory,
                    "Turbo" to R.drawable.ic_turbo, "Overlay" to R.drawable.ic_overlay,
                )
                Scaffold(bottomBar = {
                    NavigationBar {
                        tabs.forEachIndexed { i, (label, icon) ->
                            NavigationBarItem(
                                selected = tab == i, onClick = { tab = i },
                                icon = { Icon(painterResource(icon), null) }, label = { Text(label) },
                            )
                        }
                    }
                }) { inner ->
                    Box(Modifier.padding(inner)) {
                        when (tab) {
                            0 -> MonitorScreen()
                            1 -> MemoryScreen()
                            2 -> TurboScreen()
                            else -> OverlayScreen()
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        Shell.refresh() // o usuário pode ter acabado de iniciar o Shizuku
        Monitor.acquire(this)
    }

    override fun onStop() {
        Monitor.release(this)
        super.onStop()
    }

    /** Liga o overlay ou leva à tela de permissão. */
    fun startOverlay(): Boolean {
        if (!canDrawOverlays(this)) {
            startActivity(Intent(ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return false
        }
        if (Build.VERSION.SDK_INT >= 33) askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        OverlayService.start(this)
        return true
    }
}

fun Context.openShizuku() {
    val app = packageManager.getLaunchIntentForPackage(Shell.SHIZUKU_PKG)
    val store = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=${Shell.SHIZUKU_PKG}"))
    runCatching { startActivity((app ?: store).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}
