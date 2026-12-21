package com.drizzie.files

import com.drizzie.files.server.WifiShareServer
import com.drizzie.files.vfs.VPath
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.net.Socket
import java.nio.file.Files

class WifiShareServerTest {
    private lateinit var root: File
    private lateinit var server: WifiShareServer
    private val port = 18080

    class Resp(val status: Int, val headers: Map<String, String>, val raw: ByteArray) {
        fun statusCode() = status
        fun body() = String(raw, Charsets.UTF_8)
        fun header(n: String) = headers[n.lowercase()] ?: ""
    }

    @Before
    fun setUp() {
        root = Files.createTempDirectory("share").toFile()
        File(root, "pasta com espaço").mkdir()
        File(root, "pasta com espaço/olá.txt").writeText("conteúdo")
        server = WifiShareServer(port, root, null, readOnly = false)
        server.start(5000, false)
    }

    @After
    fun tearDown() {
        server.stop()
        root.deleteRecursively()
    }

    private fun req(method: String, path: String, body: ByteArray? = null, headers: Map<String, String> = emptyMap()): Resp {
        Socket("127.0.0.1", port).use { sock ->
            val out = sock.getOutputStream()
            val sb = StringBuilder("$method $path HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n")
            headers.forEach { (k, v) -> sb.append("$k: $v\r\n") }
            sb.append("Content-Length: ${body?.size ?: 0}\r\n\r\n")
            out.write(sb.toString().toByteArray())
            body?.let { out.write(it) }
            out.flush()
            val all = sock.getInputStream().readBytes()
            val sep = String(all, Charsets.ISO_8859_1).indexOf("\r\n\r\n")
            val head = String(all, 0, sep, Charsets.ISO_8859_1).split("\r\n")
            val status = head[0].split(" ")[1].toInt()
            val h = head.drop(1).associate { it.substringBefore(':').lowercase() to it.substringAfter(':').trim() }
            return Resp(status, h, all.copyOfRange(sep + 4, all.size))
        }
    }

    @Test
    fun webPageListsAndServesFiles() {
        val page = req("GET", "/")
        assertEquals(200, page.statusCode())
        assertTrue(page.body().contains("pasta com espaço"))
        val f = req("GET", "/pasta%20com%20espa%C3%A7o/ol%C3%A1.txt")
        assertEquals(200, f.statusCode())
        assertEquals("conteúdo", f.body())
        val range = req("GET", "/pasta%20com%20espa%C3%A7o/ol%C3%A1.txt", headers = mapOf("Range" to "bytes=0-3"))
        assertEquals(206, range.statusCode())
    }

    @Test
    fun webdavOperations() {
        val opt = req("OPTIONS", "/dav/")
        assertEquals("1, 2", opt.header("DAV"))

        val pf = req("PROPFIND", "/dav/", headers = mapOf("Depth" to "1"))
        assertEquals(207, pf.statusCode())
        assertTrue(pf.body().contains("/dav/pasta%20com%20espa%C3%A7o/"))

        assertEquals(201, req("MKCOL", "/dav/nova").statusCode())
        assertTrue(File(root, "nova").isDirectory)

        val data = ByteArray(300_000) { (it % 251).toByte() }
        assertEquals(201, req("PUT", "/dav/nova/a.bin", data).statusCode())
        assertTrue(File(root, "nova/a.bin").readBytes().contentEquals(data))

        val mv = req("MOVE", "/dav/nova/a.bin", headers = mapOf("Destination" to "http://127.0.0.1:$port/dav/nova/b%20c.bin"))
        assertEquals(201, mv.statusCode())
        assertTrue(File(root, "nova/b c.bin").exists())

        assertEquals(200, req("LOCK", "/dav/nova/b%20c.bin", "<x/>".toByteArray()).statusCode())
        assertEquals(204, req("DELETE", "/dav/nova").statusCode())
        assertFalse(File(root, "nova").exists())

        // Não pode sair da pasta compartilhada
        assertTrue(req("GET", "/dav/../../etc/passwd").statusCode() in setOf(403, 404))
    }

    @Test
    fun paths() {
        assertEquals("/a/c", VPath.normalize("/a/b/../c/"))
        assertEquals("/", VPath.parent("/a"))
        assertTrue(VPath.isAncestor("/a", "/a/b"))
        assertFalse(VPath.isAncestor("/a", "/ab"))
    }
}
