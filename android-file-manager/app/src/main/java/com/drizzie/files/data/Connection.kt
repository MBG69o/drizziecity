package com.drizzie.files.data

import org.json.JSONObject
import java.util.UUID

enum class Protocol(val label: String, val defaultPort: Int) {
    FTP("FTP", 21),
    FTPS("FTPS (FTP com TLS)", 21),
    SFTP("SFTP (SSH)", 22),
    SMB("Windows / SMB (pasta compartilhada)", 445),
}

/** Uma conexão salva com um servidor remoto. */
data class Connection(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val protocol: Protocol = Protocol.FTP,
    val host: String = "",
    val port: Int = protocol.defaultPort,
    val username: String = "",
    val password: String = "",
    /** Pasta inicial (FTP/SFTP) ou nome do compartilhamento (SMB, opcional). */
    val path: String = "",
    /** SMB: domínio/grupo de trabalho (opcional). */
    val domain: String = "",
    /** FTP: usar modo passivo. */
    val passive: Boolean = true,
    /** SFTP: chave privada em formato OpenSSH/PEM (opcional). */
    val privateKey: String = "",
    val anonymous: Boolean = false,
) {
    val displayName: String get() = name.ifBlank { "$host" }

    fun toJson(encrypt: (String) -> String): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("protocol", protocol.name)
        put("host", host)
        put("port", port)
        put("username", username)
        put("password", if (password.isEmpty()) "" else encrypt(password))
        put("path", path)
        put("domain", domain)
        put("passive", passive)
        put("privateKey", if (privateKey.isEmpty()) "" else encrypt(privateKey))
        put("anonymous", anonymous)
    }

    companion object {
        fun fromJson(o: JSONObject, decrypt: (String) -> String): Connection {
            val pw = o.optString("password")
            val key = o.optString("privateKey")
            return Connection(
                id = o.getString("id"),
                name = o.optString("name"),
                protocol = runCatching { Protocol.valueOf(o.getString("protocol")) }.getOrDefault(Protocol.FTP),
                host = o.optString("host"),
                port = o.optInt("port"),
                username = o.optString("username"),
                password = if (pw.isEmpty()) "" else runCatching { decrypt(pw) }.getOrDefault(""),
                path = o.optString("path"),
                domain = o.optString("domain"),
                passive = o.optBoolean("passive", true),
                privateKey = if (key.isEmpty()) "" else runCatching { decrypt(key) }.getOrDefault(""),
                anonymous = o.optBoolean("anonymous"),
            )
        }
    }
}
