package com.nexusarcade.app.data

import com.google.gson.Gson
import com.google.gson.JsonParser
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.RequestBody
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import java.io.IOException
import java.util.concurrent.TimeUnit

interface NexusService {
    // ---- Conta
    @POST("api/auth/register") suspend fun register(@Body body: RegisterBody): AuthResponse
    @POST("api/auth/login") suspend fun login(@Body body: LoginBody): AuthResponse
    @GET("api/auth/me") suspend fun me(): User

    // ---- Usuários
    @GET("api/users/search") suspend fun searchUsers(@Query("q") q: String): List<User>
    @GET("api/users/{id}") suspend fun user(@Path("id") id: Int): User
    @PATCH("api/users/me") suspend fun updateProfile(@Body body: ProfileBody): User
    @POST("api/users/{id}/follow") suspend fun follow(@Path("id") id: Int): OkResponse
    @DELETE("api/users/{id}/follow") suspend fun unfollow(@Path("id") id: Int): OkResponse

    // ---- Vídeos
    @GET("api/videos") suspend fun videos(@Query("user") user: Int? = null): List<Video>
    @Multipart @POST("api/videos")
    suspend fun uploadVideo(@Part video: MultipartBody.Part, @Part("title") title: RequestBody, @Part("game") game: RequestBody): Video
    @POST("api/videos/{id}/view") suspend fun viewVideo(@Path("id") id: Int): OkResponse
    @POST("api/videos/{id}/like") suspend fun likeVideo(@Path("id") id: Int): OkResponse
    @DELETE("api/videos/{id}") suspend fun deleteVideo(@Path("id") id: Int): OkResponse

    // ---- Lives
    @GET("api/streams/live") suspend fun liveStreams(): List<Stream>
    @GET("api/streams/me") suspend fun myStream(): Stream
    @PATCH("api/streams/me") suspend fun updateMyStream(@Body body: StreamUpdate): Stream
    @POST("api/streams/me/reset-key") suspend fun resetStreamKey(): OkResponse
    @GET("api/streams/{id}") suspend fun stream(@Path("id") id: Int): Stream

    // ---- Guildas
    @GET("api/guilds") suspend fun guilds(@Query("mine") mine: Int? = null, @Query("q") q: String? = null): List<Guild>
    @POST("api/guilds") suspend fun createGuild(@Body body: CreateGuildBody): Guild
    @GET("api/guilds/{id}") suspend fun guild(@Path("id") id: Int): Guild
    @POST("api/guilds/{id}/join") suspend fun joinGuild(@Path("id") id: Int): Guild
    @POST("api/guilds/{id}/leave") suspend fun leaveGuild(@Path("id") id: Int): OkResponse
    @POST("api/guilds/{id}/members/{uid}")
    suspend fun memberAction(@Path("id") id: Int, @Path("uid") uid: Int, @Body body: MemberAction): OkResponse
    @DELETE("api/guilds/{id}") suspend fun deleteGuild(@Path("id") id: Int): OkResponse
    @GET("api/guilds/{id}/messages")
    suspend fun guildMessages(@Path("id") id: Int, @Query("before") before: Int? = null): List<ChatMessage>

    // ---- Minecraft
    @GET("api/mc/rooms") suspend fun mcRooms(): RoomsResponse
    @POST("api/mc/rooms") suspend fun createMcRoom(@Body body: CreateRoomBody): CreatedRoom
    @DELETE("api/mc/rooms/{id}") suspend fun closeMcRoom(@Path("id") id: String): OkResponse
}

object Api {
    val gson = Gson()
    lateinit var service: NexusService
        private set
    var baseUrl: String = ""
        private set

    fun init(serverUrl: String) {
        baseUrl = normalize(serverUrl)
        val client = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(10, TimeUnit.MINUTES) // upload de vídeos grandes
            .addInterceptor { chain ->
                val token = Session.token
                val req = if (token != null) chain.request().newBuilder().header("Authorization", "Bearer $token").build()
                else chain.request()
                chain.proceed(req)
            }
            .build()
        service = Retrofit.Builder()
            .baseUrl("$baseUrl/")
            .client(client)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()
            .create(NexusService::class.java)
    }

    /** Converte caminhos relativos do backend (ex.: /files/x.mp4) em URL completa. */
    fun fileUrl(url: String): String =
        if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("rtmp://")) url
        else baseUrl + (if (url.startsWith("/")) url else "/$url")

    fun normalize(url: String): String {
        var u = url.trim().trimEnd('/')
        if (u.isEmpty()) u = Session.DEFAULT_SERVER
        if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://$u"
        return u
    }
}

/** Executa uma chamada da API e devolve Result com a mensagem de erro do servidor em português. */
suspend fun <T> apiCall(block: suspend NexusService.() -> T): Result<T> =
    try {
        Result.success(Api.service.block())
    } catch (e: HttpException) {
        val msg = runCatching {
            JsonParser.parseString(e.response()?.errorBody()?.string() ?: "").asJsonObject.get("error").asString
        }.getOrNull()
        if (e.code() == 401 && Session.user != null) Session.logout()
        Result.failure(Exception(msg ?: "Erro ${e.code()} no servidor"))
    } catch (e: IOException) {
        Result.failure(Exception("Sem conexão com o servidor (${Api.baseUrl})"))
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        Result.failure(Exception(e.message ?: "Erro inesperado"))
    }
