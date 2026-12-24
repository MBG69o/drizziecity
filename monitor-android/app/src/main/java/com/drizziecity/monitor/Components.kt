package com.drizziecity.monitor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt

private const val TNUM = "tnum"

@Composable
fun Screen(title: String, content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
) {
    Text(title, Modifier.padding(top = 16.dp), fontSize = 26.sp, fontWeight = FontWeight.Bold)
    content()
    Box(Modifier.height(8.dp))
}

@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Column(
    modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Ui.card).padding(16.dp),
    verticalArrangement = Arrangement.spacedBy(8.dp), content = content,
)

@Composable
fun Heading(text: String) = Text(text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)

@Composable
fun Hint(text: String) = Text(text, color = Ui.dim, fontSize = 14.sp, lineHeight = 20.sp)

@Composable
fun ValueRow(label: String, value: String) = Row(
    Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically,
) {
    Text(label, Modifier.weight(1f).padding(end = 12.dp), color = Ui.dim, fontSize = 14.sp)
    Text(value, fontSize = 14.sp, style = TextStyle(fontFeatureSettings = TNUM))
}

@Composable
fun Meter(fraction: Float, color: Color, modifier: Modifier = Modifier) = Box(
    modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp)).background(Ui.track),
) {
    Box(
        Modifier.fillMaxHeight().fillMaxWidth(fraction.coerceIn(0f, 1f))
            .clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp)).background(color),
    )
}

/** Histórico de uma métrica. Tocar e arrastar mostra o valor daquele instante. */
@Composable
fun HistoryChart(title: String, data: List<Float?>, max: Float, color: Color, unit: String) {
    var touch by remember { mutableStateOf<Float?>(null) }
    val slots = Monitor.HISTORY
    val offset = slots - data.size
    val index = touch?.let { ((it * (slots - 1)).roundToInt() - offset).coerceIn(0, (data.size - 1).coerceAtLeast(0)) }
    val value = if (index != null) data.getOrNull(index) else data.lastOrNull()

    Panel {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.Bottom) {
            Heading(title)
            Text(
                value?.let { "${it.roundToInt()}$unit" } ?: "--",
                fontSize = 20.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = TNUM),
            )
        }
        Row {
            Canvas(
                Modifier.weight(1f).height(84.dp).pointerInput(Unit) {
                    awaitEachGesture {
                        touch = (awaitFirstDown().position.x / size.width).coerceIn(0f, 1f)
                        do {
                            val e = awaitPointerEvent()
                            e.changes.firstOrNull()?.let { touch = (it.position.x / size.width).coerceIn(0f, 1f) }
                        } while (e.changes.any { it.pressed && !it.isConsumed })
                        touch = null
                    }
                },
            ) {
                for (g in 0..2) {
                    val y = size.height * g / 2
                    drawLine(Ui.track, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                }
                fun at(i: Int, v: Float) = Offset(
                    size.width * (i + offset) / (slots - 1), size.height * (1 - (v / max).coerceIn(0f, 1f)),
                )
                // Uma leitura sem valor interrompe a linha em vez de virar zero.
                var i = 0
                while (i < data.size) {
                    if (data[i] == null) { i++; continue }
                    val from = i
                    val line = Path()
                    while (i < data.size && data[i] != null) {
                        val p = at(i, data[i]!!)
                        if (i == from) line.moveTo(p.x, p.y) else line.lineTo(p.x, p.y)
                        i++
                    }
                    val area = Path().apply {
                        addPath(line)
                        lineTo(at(i - 1, 0f).x, size.height); lineTo(at(from, 0f).x, size.height); close()
                    }
                    drawPath(area, color.copy(alpha = 0.1f))
                    drawPath(line, color, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
                val mark = index ?: data.lastIndex
                data.getOrNull(mark)?.let {
                    val p = at(mark, it)
                    if (index != null) drawLine(Ui.dim, Offset(p.x, 0f), Offset(p.x, size.height), 1.dp.toPx())
                    drawCircle(Ui.card, 6.dp.toPx(), p)
                    drawCircle(color, 4.dp.toPx(), p)
                }
            }
            Column(Modifier.height(84.dp).padding(start = 8.dp), Arrangement.SpaceBetween) {
                for (v in listOf(max, max / 2, 0f)) Text(v.roundToInt().toString(), color = Ui.dim, fontSize = 11.sp, lineHeight = 12.sp)
            }
        }
    }
}
