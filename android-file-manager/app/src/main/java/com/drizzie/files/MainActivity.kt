package com.drizzie.files

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.drizzie.files.ui.BrowserScreen
import com.drizzie.files.ui.ConnectionScreen
import com.drizzie.files.ui.HomeScreen
import com.drizzie.files.ui.WifiShareScreen
import com.drizzie.files.util.openWithSystem
import com.drizzie.files.vfs.VfsKeys

class MainActivity : ComponentActivity() {
    /** Arquivos recebidos via "Compartilhar com…" esperando um destino. */
    private val pendingImport = mutableStateOf<List<Uri>>(emptyList())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleIntent(intent)
        setContent { AppTheme { AppNav(pendingImport.value) { pendingImport.value = emptyList() } } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        val uris: List<Uri> = when (intent?.action) {
            Intent.ACTION_SEND -> listOfNotNull(
                if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            )
            Intent.ACTION_SEND_MULTIPLE ->
                (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()
            else -> emptyList()
        }
        if (uris.isNotEmpty()) pendingImport.value = uris
    }
}

@Composable
private fun AppNav(pendingImport: List<Uri>, clearImport: () -> Unit) {
    val nav = rememberNavController()
    val ctx = LocalContext.current
    val tm = App.instance.transfers

    // Mensagens das operações e abertura de arquivos baixados
    LaunchedEffect(Unit) {
        tm.events.collect { ev ->
            ev.openFile?.let { openWithSystem(ctx, it) }
            if (ev.message.isNotEmpty()) Toast.makeText(ctx, ev.message, Toast.LENGTH_LONG).show()
        }
    }

    fun browse(key: String, path: String?) {
        nav.navigate("browse?key=${Uri.encode(key)}&path=${path?.let { Uri.encode(it) } ?: ""}")
    }

    NavHost(nav, startDestination = "home") {
        composable("home") {
            HomeScreen(
                onBrowse = ::browse,
                onEditConnection = { id -> nav.navigate("connection?id=${id ?: ""}") },
                onWifiShare = { nav.navigate("wifi") },
                pendingImportCount = pendingImport.size,
            )
        }
        composable(
            "browse?key={key}&path={path}",
            arguments = listOf(
                navArgument("key") { type = NavType.StringType; defaultValue = VfsKeys.LOCAL },
                navArgument("path") { type = NavType.StringType; defaultValue = "" },
            ),
        ) { entry ->
            val key = entry.arguments?.getString("key") ?: VfsKeys.LOCAL
            val path = entry.arguments?.getString("path")?.takeIf { it.isNotEmpty() }
            BrowserScreen(
                vfsKey = key,
                startPath = path,
                pendingImport = pendingImport,
                onImportHandled = clearImport,
                onOpenRoot = { p -> browse(VfsKeys.ROOT, p) },
                onClose = { nav.popBackStack() },
            )
        }
        composable(
            "connection?id={id}",
            arguments = listOf(navArgument("id") { type = NavType.StringType; defaultValue = "" }),
        ) { entry ->
            ConnectionScreen(entry.arguments?.getString("id")?.takeIf { it.isNotEmpty() }) { nav.popBackStack() }
        }
        composable("wifi") { WifiShareScreen { nav.popBackStack() } }
    }
}

@Composable
private fun AppTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val ctx = LocalContext.current
    val scheme = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> if (dark) dynamicDarkColorScheme(ctx) else dynamicLightColorScheme(ctx)
        dark -> darkColorScheme(primary = Color(0xFF90CAF9), secondary = Color(0xFFFFCA28))
        else -> lightColorScheme(primary = Color(0xFF1E3A5F), secondary = Color(0xFFFFA000))
    }
    MaterialTheme(colorScheme = scheme, content = content)
}
