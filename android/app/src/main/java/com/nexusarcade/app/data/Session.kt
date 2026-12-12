package com.nexusarcade.app.data

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.nexusarcade.app.BuildConfig

/** Sessão do usuário (token + perfil), salva no aparelho. */
object Session {
    val DEFAULT_SERVER: String = BuildConfig.DEFAULT_SERVER

    private lateinit var prefs: SharedPreferences

    /** Observável pelo Compose: trocar faz o app ir para login/telas principais. */
    var user by mutableStateOf<User?>(null)
        private set

    var token: String? = null
        private set

    var serverUrl: String
        get() = prefs.getString("server", null) ?: DEFAULT_SERVER
        set(value) { prefs.edit().putString("server", Api.normalize(value)).apply() }

    fun init(ctx: Context) {
        prefs = ctx.getSharedPreferences("nexus_session", Context.MODE_PRIVATE)
        token = prefs.getString("token", null)
        user = prefs.getString("user", null)?.let { runCatching { Api.gson.fromJson(it, User::class.java) }.getOrNull() }
        if (token == null) user = null
    }

    fun login(auth: AuthResponse) {
        token = auth.token
        prefs.edit().putString("token", auth.token).putString("user", Api.gson.toJson(auth.user)).apply()
        user = auth.user
    }

    fun updateUser(u: User) {
        prefs.edit().putString("user", Api.gson.toJson(u)).apply()
        user = u
    }

    fun logout() {
        Realtime.disconnect()
        token = null
        prefs.edit().remove("token").remove("user").apply()
        user = null
    }
}
