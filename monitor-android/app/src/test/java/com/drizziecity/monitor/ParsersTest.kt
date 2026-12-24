package com.drizziecity.monitor

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ParsersTest {
    private val s = 1_000_000_000L
    private fun frames(fps: Int, n: Int, end: Long) = LongArray(n) { end - (n - 1 - it) * s / fps }

    @Test fun cpuUsagePerCore() {
        val a = Parsers.procStat("cpu  100 0 100 800 0 0 0 0 0 0\ncpu0 10 0 10 80 0 0 0 0 0 0\n")
        val b = Parsers.procStat("cpu  150 0 150 900 0 0 0 0 0 0\ncpu0 10 0 10 180 0 0 0 0 0 0\n")
        assertEquals(50f, Parsers.usage(a[-1], b[-1])!!, 0.01f)
        assertEquals(0f, Parsers.usage(a[0], b[0])!!, 0.01f)
        assertNull(Parsers.usage(a[3], b[3])) // núcleo desligado
    }

    @Test fun memInfo() {
        val m = Parsers.memInfo("MemTotal:        8000000 kB\nActive(anon):    12 kB\nHugePages_Total:       0\n")
        assertEquals(listOf("MemTotal", "Active(anon)", "HugePages_Total"), m.keys.toList())
        assertEquals(8000000L, m["MemTotal"])
    }

    @Test fun foreground() {
        assertEquals("com.jogo.x", Parsers.foregroundPackage(
            "  topResumedActivity=ActivityRecord{a1b2 u0 com.jogo.x/com.unity3d.player.UnityPlayerActivity t12}"))
        assertNull(Parsers.foregroundPackage(""))
    }

    @Test fun layersAcrossAndroidVersions() {
        val list = """
            Background for SurfaceView - com.jogo/com.jogo.Main#0
            com.jogo/com.jogo.Main#0
            SurfaceView - com.jogo/com.jogo.Main#0
            RequestedLayerState{SurfaceView[com.jogo/com.jogo.Main](BLAST)#123 parentId=122 z=0}
            RequestedLayerState{ActivityRecord{1 u0 com.jogo/.Main}#90 parentId=80}
            com.outro/com.outro.Main#0
        """
        assertEquals(
            listOf("SurfaceView - com.jogo/com.jogo.Main#0", "SurfaceView[com.jogo/com.jogo.Main](BLAST)#123", "com.jogo/com.jogo.Main#0"),
            Parsers.gameLayers(list, "com.jogo"),
        )
    }

    @Test fun presentTimesSkipsEmptyAndPending() {
        val t = Parsers.presentTimes("16666666\n0\t0\t0\n1\t500\t2\n1\t${Long.MAX_VALUE}\t2\n3\t900\t4\n\n")
        assertEquals(listOf(500L, 900L), t.toList())
    }

    @Test fun fpsAtCommonRates() {
        for (rate in listOf(30, 60, 90, 120, 144)) {
            val now = 100 * s
            assertEquals(rate.toFloat(), Parsers.fps(frames(rate, 127, now), now).toFloat(), 1f)
        }
    }

    @Test fun fpsIgnoresUnconfirmedTail() =
        assertEquals(60, Parsers.fps(frames(60, 127, 10 * s), 10 * s + 50_000_000))

    @Test fun fpsFallsDuringFreeze() =
        assertEquals(30f, Parsers.fps(frames(60, 127, 10 * s), 10 * s + s / 2).toFloat(), 1f)

    @Test fun fpsIsZeroWhenImageStops() = assertEquals(0, Parsers.fps(frames(60, 127, 10 * s), 15 * s))

    @Test fun sessionStatsDoNotDoubleCount() {
        val f = FrameSession("g")
        val all = frames(60, 301, 100 * s)
        for (end in 127..301 step 58) f.add(all.copyOfRange(end - 127, end))
        f.add(all.copyOfRange(174, 301)); f.add(all.copyOfRange(174, 301))
        val st = f.stats()!!
        assertEquals(300, st.frames)
        assertEquals(60f, st.avgFps, 0.1f)
    }

    @Test fun sessionLowReflectsStutter() {
        val f = FrameSession("g")
        var t = s
        f.add(LongArray(100) { i -> t += if (i == 50) 100_000_000L else 10_000_000L; t })
        val st = f.stats()!!
        assertEquals(10f, st.low1Fps, 0.1f)
        assertEquals(100f, st.worstMs, 0.1f)
    }

    @Test fun gapBetweenReadsIsNotAFrame() {
        val f = FrameSession("g")
        f.add(frames(60, 60, 10 * s)); f.add(frames(60, 60, 12 * s))
        assertEquals(118, f.stats()!!.frames)
    }

    @Test fun cpuTemperatureUnits() {
        assertEquals(61.5f, Parsers.cpuTemp("battery 90000\ncpu-0-0 61500\ncpu-0-1 58\ncpu-bad -40000\n")!!, 0.01f)
        assertNull(Parsers.cpuTemp("battery 30000\n"))
    }

    @Test fun processes() =
        assertEquals(listOf("com.jogo" to 900L), Parsers.processes(" 900 com.jogo\n RSS NAME\n   0 [kthreadd]\n"))
}
