package com.nexusarcade.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val Purple = Color(0xFF7C4DFF)
val Cyan = Color(0xFF00E5FF)
val Pink = Color(0xFFFF4081)
val LiveRed = Color(0xFFFF1744)

private val scheme = darkColorScheme(
    primary = Purple, onPrimary = Color.White,
    secondary = Cyan, onSecondary = Color.Black,
    tertiary = Pink,
    background = Color(0xFF0E0B1A), onBackground = Color(0xFFECE8F7),
    surface = Color(0xFF17132A), onSurface = Color(0xFFECE8F7),
    surfaceVariant = Color(0xFF231D3D), onSurfaceVariant = Color(0xFFB9B2D3),
    error = Color(0xFFFF5370),
)

@Composable
fun NexusTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = scheme, content = content)

@Composable
fun SectionTitle(text: String) =
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp))

@Composable
fun LiveBadge() = Surface(color = LiveRed, shape = MaterialTheme.shapes.small) {
    Text("AO VIVO", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
}

@Composable
fun Avatar(name: String, size: Int = 40) = Surface(
    color = Purple, shape = MaterialTheme.shapes.extraLarge, modifier = Modifier.size(size.dp),
) {
    Box(contentAlignment = Alignment.Center) {
        Text(name.take(1).uppercase(), fontWeight = FontWeight.Bold, fontSize = (size / 2.4).sp, color = Color.White)
    }
}

@Composable
fun ErrorText(msg: String?) {
    if (msg != null) Text(msg, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(8.dp))
}
