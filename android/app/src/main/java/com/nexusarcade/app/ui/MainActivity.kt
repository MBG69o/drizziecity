package com.nexusarcade.app.ui

import android.Manifest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.nexusarcade.app.data.Realtime
import com.nexusarcade.app.data.Session

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val perms = buildList {
            add(Manifest.permission.RECORD_AUDIO)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        }
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {}.launch(perms.toTypedArray())

        setContent {
            NexusTheme {
                if (Session.user == null) AuthScreen()
                else { LaunchedEffect(Unit) { Realtime.connect() }; MainScaffold() }
            }
        }
    }
}

private data class Tab(val route: String, val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab("home", "Início", Icons.Filled.Home),
    Tab("mc", "Minecraft", Icons.Filled.SportsEsports),
    Tab("capture", "Gravar", Icons.Filled.Videocam),
    Tab("guilds", "Guildas", Icons.Filled.Groups),
    Tab("profile", "Perfil", Icons.Filled.Person),
)

@Composable
private fun MainScaffold() {
    val nav = rememberNavController()
    val current = nav.currentBackStackEntryAsState().value?.destination?.route

    Scaffold(
        bottomBar = {
            if (tabs.any { it.route == current }) NavigationBar {
                tabs.forEach { t ->
                    NavigationBarItem(
                        selected = current == t.route,
                        onClick = { nav.navigate(t.route) { popUpTo("home"); launchSingleTop = true } },
                        icon = { Icon(t.icon, null) }, label = { Text(t.label) },
                    )
                }
            }
        },
    ) { pad ->
        NavHost(nav, startDestination = "home", modifier = Modifier.padding(pad)) {
            composable("home") {
                HomeScreen(
                    onWatchStream = { s -> nav.navigate("watch?url=${Uri.encode(s.hlsUrl)}&title=${Uri.encode(s.title)}&stream=${s.id}") },
                    onWatchVideo = { v -> nav.navigate("watch?url=${Uri.encode(v.url)}&title=${Uri.encode(v.title)}&stream=-1&video=${v.id}") },
                )
            }
            composable("mc") { MinecraftScreen() }
            composable("capture") { CaptureScreen() }
            composable("guilds") { GuildsScreen(onOpen = { nav.navigate("guild/$it") }) }
            composable("profile") { ProfileScreen() }
            composable("guild/{id}", listOf(navArgument("id") { type = NavType.IntType })) {
                GuildDetailScreen(it.arguments!!.getInt("id"), onBack = { nav.popBackStack() })
            }
            composable(
                "watch?url={url}&title={title}&stream={stream}&video={video}",
                listOf(
                    navArgument("url") { type = NavType.StringType },
                    navArgument("title") { type = NavType.StringType; defaultValue = "" },
                    navArgument("stream") { type = NavType.IntType; defaultValue = -1 },
                    navArgument("video") { type = NavType.IntType; defaultValue = -1 },
                ),
            ) {
                val a = it.arguments!!
                PlayerScreen(
                    url = a.getString("url")!!, title = a.getString("title") ?: "",
                    streamId = a.getInt("stream").takeIf { id -> id > 0 },
                    videoId = a.getInt("video").takeIf { id -> id > 0 },
                    onBack = { nav.popBackStack() },
                )
            }
        }
    }
}
