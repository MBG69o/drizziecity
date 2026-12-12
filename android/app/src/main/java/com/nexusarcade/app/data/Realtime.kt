package com.nexusarcade.app.data

import android.os.Handler
import android.os.Looper
import io.socket.client.Ack
import io.socket.client.IO
import io.socket.client.Socket
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList

/** Chat e eventos em tempo real (Socket.IO). Os callbacks rodam na thread principal. */
object Realtime {
    private var socket: Socket? = null
    private val main = Handler(Looper.getMainLooper())
    private val listeners = ConcurrentHashMap<String, CopyOnWriteArrayList<(JSONObject) -> Unit>>()

    @Synchronized
    fun connect() {
        if (socket != null) return
        val token = Session.token ?: return
        val opts = IO.Options.builder()
            .setAuth(mapOf("token" to token))
            .setReconnection(true)
            .build()
        val s = IO.socket(Api.baseUrl, opts)
        s.onAnyIncoming { args ->
            val event = args.getOrNull(0) as? String ?: return@onAnyIncoming
            val data = args.getOrNull(1) as? JSONObject ?: JSONObject()
            val list = listeners[event] ?: return@onAnyIncoming
            main.post { list.forEach { runCatching { it(data) } } }
        }
        s.on(Socket.EVENT_CONNECT_ERROR) { args ->
            val err = args.getOrNull(0)
            if (err is JSONObject && err.optString("message") == "unauthorized") main.post { Session.logout() }
        }
        socket = s
        s.connect()
    }

    @Synchronized
    fun disconnect() {
        socket?.let { it.off(); it.disconnect() }
        socket = null
    }

    /** Registra um ouvinte e devolve a função que o remove. */
    fun on(event: String, cb: (JSONObject) -> Unit): () -> Unit {
        val list = listeners.getOrPut(event) { CopyOnWriteArrayList() }
        list += cb
        return { list.remove(cb) }
    }

    fun emit(event: String, data: JSONObject) {
        socket?.emit(event, data)
    }

    fun emit(event: String, data: JSONObject, ack: (JSONObject?) -> Unit) {
        socket?.emit(event, arrayOf<Any>(data), Ack { args -> main.post { ack(args.getOrNull(0) as? JSONObject) } })
    }

    fun parseMessage(j: JSONObject): ChatMessage = Api.gson.fromJson(j.toString(), ChatMessage::class.java)
}
