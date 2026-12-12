package com.nexusarcade.app.mc

import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetSocketAddress
import java.net.SocketTimeoutException
import java.nio.ByteBuffer

data class WorldInfo(
    val name: String, val world: String, val version: String, val gamemode: String,
    val players: Int, val maxPlayers: Int,
)

/** Descoberta de mundos LAN do Minecraft Bedrock (Unconnected Ping/Pong do RakNet). */
object RakNet {
    const val MC_PORT = 19132
    private const val PING: Byte = 0x01
    private const val PONG: Byte = 0x1c
    val MAGIC = byteArrayOf(
        0x00, 0xff.toByte(), 0xff.toByte(), 0x00, 0xfe.toByte(), 0xfe.toByte(), 0xfe.toByte(), 0xfe.toByte(),
        0xfd.toByte(), 0xfd.toByte(), 0xfd.toByte(), 0xfd.toByte(), 0x12, 0x34, 0x56, 0x78,
    )

    fun buildPing(): ByteArray = ByteBuffer.allocate(33).apply {
        put(PING); putLong(System.currentTimeMillis()); put(MAGIC); putLong(0x4E455855L)
    }.array()

    private fun hasMagic(buf: ByteArray, off: Int) = (0 until 16).all { buf[off + it] == MAGIC[it] }

    fun isPong(buf: ByteArray, off: Int, len: Int) =
        len >= 35 && buf[off] == PONG && hasMagic(buf, off + 17)

    private fun motdOf(buf: ByteArray, off: Int, len: Int): String {
        val strLen = ((buf[off + 33].toInt() and 0xff) shl 8) or (buf[off + 34].toInt() and 0xff)
        return String(buf, off + 35, minOf(strLen, len - 35), Charsets.UTF_8)
    }

    fun parsePong(buf: ByteArray, off: Int, len: Int): WorldInfo? {
        if (!isPong(buf, off, len)) return null
        val f = motdOf(buf, off, len).split(';')
        return WorldInfo(
            name = f.getOrElse(1) { "Mundo" }, world = f.getOrElse(7) { "" }, version = f.getOrElse(3) { "" },
            gamemode = f.getOrElse(8) { "" }, players = f.getOrNull(4)?.toIntOrNull() ?: 0,
            maxPlayers = f.getOrNull(5)?.toIntOrNull() ?: 0,
        )
    }

    /** Reescreve as portas do MOTD para a porta local do túnel. */
    fun rewritePongPort(buf: ByteArray, off: Int, len: Int, port: Int): ByteArray {
        val f = motdOf(buf, off, len).split(';').toMutableList()
        if (f.size > 11) { f[10] = port.toString(); f[11] = (port + 1).toString() }
        val str = f.joinToString(";").toByteArray(Charsets.UTF_8)
        return ByteBuffer.allocate(35 + str.size).apply {
            put(buf, off, 33) // id + tempo + guid + magic
            putShort(str.size.toShort()); put(str)
        }.array()
    }

    /** Pergunta ao Minecraft deste aparelho se há um mundo aberto para LAN. */
    fun detectLocalWorld(timeoutMs: Int = 1500): WorldInfo? = try {
        DatagramSocket().use { s ->
            s.soTimeout = timeoutMs
            val ping = buildPing()
            s.send(DatagramPacket(ping, ping.size, InetSocketAddress("127.0.0.1", MC_PORT)))
            val buf = ByteArray(2048)
            val deadline = System.currentTimeMillis() + timeoutMs
            var info: WorldInfo? = null
            while (info == null && System.currentTimeMillis() < deadline) {
                val p = DatagramPacket(buf, buf.size)
                s.receive(p)
                info = parsePong(p.data, p.offset, p.length)
            }
            info
        }
    } catch (_: SocketTimeoutException) { null } catch (_: Exception) { null }
}
