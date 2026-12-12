package com.nexusarcade.app.mc

import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread

/**
 * Protocolo do relay (igual ao backend/src/relay/protocol.js):
 *   [0xC0][JSON]                 controle
 *   [0xD0][sid u32][pacote]      dados do jogo
 */
private object Proto {
    const val CTRL = 0xC0.toByte()
    const val DATA = 0xD0.toByte()
    fun ctrl(o: JSONObject): ByteArray = byteArrayOf(CTRL) + o.toString().toByteArray()
    fun data(sid: Int, buf: ByteArray, off: Int, len: Int): ByteArray =
        ByteBuffer.allocate(5 + len).put(DATA).putInt(sid).put(buf, off, len).array()
    fun sidOf(buf: ByteArray, off: Int) = ByteBuffer.wrap(buf, off + 1, 4).int
    fun json(buf: ByteArray, off: Int, len: Int) = runCatching { JSONObject(String(buf, off + 1, len - 1)) }.getOrNull()
}

interface TunnelListener {
    fun onStatus(text: String, online: Boolean)
    fun onPlayers(count: Int)
    fun onError(msg: String)
}

private const val BUF = 65_535

/** Lado de quem compartilha o mundo: repassa jogadores remotos ao Minecraft local. */
class HostTunnel(
    private val relayHost: String, private val relayPort: Int,
    private val room: String, private val key: String,
    private val listener: TunnelListener,
) {
    private class Peer(val socket: DatagramSocket) { @Volatile var lastSeen = System.currentTimeMillis() }

    @Volatile private var running = false
    @Volatile private var online = false
    private val peers = ConcurrentHashMap<Int, Peer>()
    private lateinit var relay: DatagramSocket
    private lateinit var relayAddr: InetSocketAddress
    private val mcAddr = InetSocketAddress("127.0.0.1", RakNet.MC_PORT)

    fun start() {
        running = true
        thread(name = "mc-host-relay") {
            try {
                relayAddr = InetSocketAddress(InetAddress.getByName(relayHost), relayPort)
                relay = DatagramSocket()
                thread(name = "mc-host-announce") { announceLoop() }
                readRelay()
            } catch (e: Exception) {
                if (running) listener.onError("Falha no túnel: ${e.message}")
            }
        }
    }

    fun stop() {
        running = false
        peers.values.forEach { it.socket.close() }
        peers.clear()
        if (::relay.isInitialized) relay.close()
    }

    private fun sendRelay(bytes: ByteArray) = runCatching { relay.send(DatagramPacket(bytes, bytes.size, relayAddr)) }

    private fun announceLoop() {
        while (running) {
            val w = RakNet.detectLocalWorld(1000)
            if (w == null) listener.onStatus("Minecraft não respondeu — o mundo está aberto para LAN?", online)
            val motd = w?.let { JSONObject().put("name", it.name).put("world", it.world).put("version", it.version).put("gamemode", it.gamemode) }
            sendRelay(Proto.ctrl(JSONObject().put("op", "host").put("room", room).put("key", key).putOpt("motd", motd)))
            // Remove jogadores inativos
            val now = System.currentTimeMillis()
            peers.entries.filter { now - it.value.lastSeen > 60_000 }.forEach { dropPeer(it.key) }
            Thread.sleep(5000)
        }
    }

    private fun readRelay() {
        val buf = ByteArray(BUF)
        while (running) {
            val p = DatagramPacket(buf, buf.size)
            relay.receive(p)
            if (p.length < 1) continue
            when (buf[0]) {
                Proto.CTRL -> {
                    val m = Proto.json(buf, 0, p.length) ?: continue
                    when (m.optString("op")) {
                        "hostok" -> if (!online) { online = true; listener.onStatus("Mundo online! Código: $room", true) }
                        "peer" -> listener.onPlayers(peers.size + 1)
                        "peerleft" -> dropPeer(m.optLong("sid").toInt())
                        "error" -> listener.onError(m.optString("msg"))
                    }
                }
                Proto.DATA -> if (p.length >= 5) {
                    val sid = Proto.sidOf(buf, 0)
                    val peer = peers[sid] ?: createPeer(sid)
                    peer.lastSeen = System.currentTimeMillis()
                    runCatching { peer.socket.send(DatagramPacket(buf, 5, p.length - 5, mcAddr)) }
                }
            }
        }
    }

    /** Um socket local por jogador: o Minecraft enxerga cada um como um aparelho diferente na LAN. */
    private fun createPeer(sid: Int): Peer {
        val peer = Peer(DatagramSocket())
        peers[sid] = peer
        listener.onPlayers(peers.size)
        thread(name = "mc-peer-$sid") {
            val b = ByteArray(BUF)
            try {
                while (running && !peer.socket.isClosed) {
                    val p = DatagramPacket(b, b.size)
                    peer.socket.receive(p)
                    sendRelay(Proto.data(sid, b, 0, p.length))
                }
            } catch (_: Exception) { }
        }
        return peer
    }

    private fun dropPeer(sid: Int) {
        peers.remove(sid)?.socket?.close()
        listener.onPlayers(peers.size)
    }
}

/**
 * Lado de quem entra: finge ser um servidor LAN dentro do próprio celular.
 *  lanMode = true  -> escuta 0.0.0.0:19132 (o mundo aparece na aba Amigos do Minecraft)
 *  lanMode = false -> escuta 127.0.0.1:19140 (adicionar como servidor externo)
 */
class ClientTunnel(
    private val relayHost: String, private val relayPort: Int,
    private val room: String, private val lanMode: Boolean,
    private val listener: TunnelListener,
) {
    @Volatile private var running = false
    @Volatile private var sid: Int? = null
    @Volatile private var game: InetSocketAddress? = null
    private lateinit var relay: DatagramSocket
    private lateinit var local: DatagramSocket
    private lateinit var relayAddr: InetSocketAddress
    val localPort get() = if (lanMode) RakNet.MC_PORT else 19140

    fun start() {
        running = true
        thread(name = "mc-client") {
            try {
                relayAddr = InetSocketAddress(InetAddress.getByName(relayHost), relayPort)
                relay = DatagramSocket()
                local = DatagramSocket(null).apply {
                    reuseAddress = true
                    broadcast = true
                    bind(if (lanMode) InetSocketAddress(localPort) else InetSocketAddress("127.0.0.1", localPort))
                }
                thread(name = "mc-client-local") { readLocal() }
                thread(name = "mc-client-ka") { keepAlive() }
                readRelay()
            } catch (e: java.net.BindException) {
                listener.onError("A porta $localPort está ocupada. Feche mundos abertos no Minecraft ou use o modo Servidor.")
            } catch (e: Exception) {
                if (running) listener.onError("Falha no túnel: ${e.message}")
            }
        }
    }

    fun stop() {
        running = false
        sid?.let { s -> thread { sendRelay(Proto.ctrl(JSONObject().put("op", "leave").put("room", room).put("sid", s.toLong() and 0xffffffffL))) } }
        Thread.sleep(50)
        if (::relay.isInitialized) relay.close()
        if (::local.isInitialized) local.close()
    }

    private fun sendRelay(bytes: ByteArray) = runCatching { relay.send(DatagramPacket(bytes, bytes.size, relayAddr)) }
    private fun join() = sendRelay(Proto.ctrl(JSONObject().put("op", "join").put("room", room)))

    private fun keepAlive() {
        while (running) {
            val s = sid
            if (s == null) join()
            else sendRelay(Proto.ctrl(JSONObject().put("op", "ka").put("room", room).put("sid", s.toLong() and 0xffffffffL)))
            Thread.sleep(if (s == null) 1500 else 5000)
        }
    }

    private fun readRelay() {
        val buf = ByteArray(BUF)
        while (running) {
            val p = DatagramPacket(buf, buf.size)
            relay.receive(p)
            if (p.length < 1) continue
            when (buf[0]) {
                Proto.CTRL -> {
                    val m = Proto.json(buf, 0, p.length) ?: continue
                    when (m.optString("op")) {
                        "joined" -> {
                            val first = sid == null
                            sid = m.optLong("sid").toInt()
                            if (first) listener.onStatus(
                                if (lanMode) "Conectado! Abra o Minecraft > Jogar > Amigos" else "Conectado! Adicione o servidor 127.0.0.1 porta 19140", true)
                        }
                        "error" -> if (m.optBoolean("rejoin")) { sid = null } else listener.onError(m.optString("msg"))
                    }
                }
                Proto.DATA -> {
                    val g = game ?: continue
                    if (p.length < 5 || Proto.sidOf(buf, 0) != sid) continue
                    val out = if (RakNet.isPong(buf, 5, p.length - 5)) RakNet.rewritePongPort(buf, 5, p.length - 5, localPort)
                              else buf.copyOfRange(5, p.length)
                    runCatching { local.send(DatagramPacket(out, out.size, g)) }
                }
            }
        }
    }

    private fun readLocal() {
        val buf = ByteArray(BUF)
        try {
            while (running) {
                val p = DatagramPacket(buf, buf.size)
                local.receive(p)
                val s = sid ?: continue
                game = InetSocketAddress(p.address, p.port)
                sendRelay(Proto.data(s, buf, 0, p.length))
            }
        } catch (_: Exception) { }
    }
}
