package com.nexusarcade.app.data

// Modelos espelhando as respostas do backend (backend/src/routes/*)

data class User(
    val id: Int,
    val username: String,
    val displayName: String,
    val bio: String? = null,
    val avatarUrl: String? = null,
    val level: Int = 1,
    val xp: Int = 0,
    val createdAt: Long? = null,
    val followers: Int? = null,
    val following: Int? = null,
    val isFollowing: Boolean? = null,
)

data class UserRef(val id: Int, val username: String, val displayName: String? = null)

data class AuthResponse(val token: String, val user: User)
data class RegisterBody(val username: String, val email: String, val password: String, val displayName: String?)
data class LoginBody(val login: String, val password: String)
data class ProfileBody(val displayName: String?, val bio: String?)

data class Video(
    val id: Int,
    val title: String,
    val game: String? = null,
    val size: Long = 0,
    val views: Int = 0,
    val likes: Int = 0,
    val createdAt: Long? = null,
    val url: String,
    val user: UserRef,
)

data class Stream(
    val id: Int,
    val title: String,
    val game: String? = null,
    val isLive: Boolean = false,
    val startedAt: Long? = null,
    val viewers: Int = 0,
    val hlsUrl: String,
    val user: UserRef,
    val rtmpUrl: String? = null,
)

data class StreamUpdate(val title: String?, val game: String?)

data class Member(val id: Int, val username: String, val displayName: String, val role: String)

data class Guild(
    val id: Int,
    val name: String,
    val tag: String,
    val description: String? = null,
    val game: String? = null,
    val isPublic: Boolean = true,
    val ownerId: Int = 0,
    val members: Int = 0,
    val myRole: String? = null,
    val createdAt: Long? = null,
    val memberList: List<Member>? = null,
)

data class CreateGuildBody(val name: String, val tag: String, val description: String?, val game: String?, val isPublic: Boolean)
data class MemberAction(val action: String)

data class ChatMessage(
    val id: Int? = null,
    val content: String,
    val createdAt: Long = 0,
    val user: UserRef,
)

data class RelayInfo(val host: String, val port: Int)
data class RoomOwner(val id: Int, val username: String)

data class McRoom(
    val id: String,
    val name: String,
    val world: String? = null,
    val version: String? = null,
    val gamemode: String? = null,
    val players: Int = 0,
    val maxPlayers: Int = 0,
    val isPublic: Boolean = true,
    val guildId: Int? = null,
    val online: Boolean = true,
    val owner: RoomOwner,
)

data class RoomsResponse(val relay: RelayInfo, val rooms: List<McRoom>)
data class CreateRoomBody(
    val name: String, val world: String, val version: String, val gamemode: String,
    val isPublic: Boolean, val guildId: Int?,
)
data class CreatedRoom(val relay: RelayInfo, val room: McRoom, val hostKey: String)

data class OkResponse(val ok: Boolean = false)
