package com.drizzie.files.server

import fi.iki.elonen.NanoHTTPD
import java.io.File
import java.io.FileInputStream
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URI
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Servidor HTTP + WebDAV para trocar arquivos com o computador pela rede Wi-Fi.
 *
 *  - No navegador (Windows, Mac, Linux): http://IP:PORTA/  → página para baixar e enviar arquivos.
 *  - No Windows Explorer: "Mapear unidade de rede" → http://IP:PORTA/dav/  → o celular vira uma unidade (Z:).
 */
class WifiShareServer(
    port: Int,
    private val root: File,
    private val password: String?,
    private val readOnly: Boolean,
) : NanoHTTPD(port) {

    private object MultiStatus : Response.IStatus {
        override fun getDescription() = "207 Multi-Status"
        override fun getRequestStatus() = 207
    }

    override fun serve(session: IHTTPSession): Response {
        if (!authorized(session)) {
            return newFixedLengthResponse(Response.Status.UNAUTHORIZED, MIME_PLAINTEXT, "Senha necessária").apply {
                addHeader("WWW-Authenticate", "Basic realm=\"Drizzie Files\"")
            }
        }
        return try {
            val uri = session.uri ?: "/"
            if (uri == "/dav" || uri.startsWith("/dav/")) dav(session, uri.removePrefix("/dav"))
            else web(session, uri)
        } catch (e: SecurityException) {
            newFixedLengthResponse(Response.Status.FORBIDDEN, MIME_PLAINTEXT, "Proibido")
        } catch (e: Exception) {
            newFixedLengthResponse(Response.Status.INTERNAL_ERROR, MIME_PLAINTEXT, "Erro: ${e.message}")
        }
    }

    private fun authorized(s: IHTTPSession): Boolean {
        if (password.isNullOrEmpty()) return true
        val h = s.headers["authorization"] ?: return false
        if (!h.startsWith("Basic ", ignoreCase = true)) return false
        val decoded = runCatching { String(java.util.Base64.getDecoder().decode(h.substring(6).trim())) }.getOrNull() ?: return false
        return decoded.substringAfter(':') == password
    }

    /** Converte o caminho da URL num arquivo, impedindo sair da pasta compartilhada. */
    private fun resolve(path: String): File {
        val f = File(root, path.trimStart('/')).canonicalFile
        val r = root.canonicalFile
        if (f != r && !f.path.startsWith(r.path + File.separator)) throw SecurityException()
        return f
    }

    private fun relative(f: File): String {
        val r = root.canonicalFile.path
        val p = f.canonicalFile.path.removePrefix(r).replace(File.separatorChar, '/')
        return if (p.isEmpty()) "/" else p
    }

    private fun encodePath(p: String): String =
        p.split('/').joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") }

    // ------------------------------------------------------------------ página web

    private fun web(s: IHTTPSession, path: String): Response {
        val f = resolve(path)
        if (!f.exists()) return newFixedLengthResponse(Response.Status.NOT_FOUND, MIME_PLAINTEXT, "Não encontrado")
        if (f.isFile) return serveFile(s, f, download = s.parameters.containsKey("dl"))
        return newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", page(f))
    }

    private fun page(dir: File): String {
        val rel = relative(dir)
        val items = (dir.listFiles() ?: emptyArray())
            .sortedWith(compareBy<File> { !it.isDirectory }.thenBy { it.name.lowercase() })
        val fmt = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault())
        val rows = StringBuilder()
        if (rel != "/") {
            val up = rel.substringBeforeLast('/').ifEmpty { "/" }
            rows.append("<tr><td colspan=3><a href=\"${encodePath(up)}\">⬆️ ..</a></td></tr>")
        }
        for (it in items) {
            val href = encodePath(if (rel == "/") "/${it.name}" else "$rel/${it.name}")
            val name = esc(it.name)
            if (it.isDirectory) {
                rows.append("<tr><td><a href=\"$href/\">📁 $name</a></td><td></td><td>${fmt.format(Date(it.lastModified()))}</td></tr>")
            } else {
                rows.append(
                    "<tr><td><a href=\"$href\">📄 $name</a> <a class=dl href=\"$href?dl=1\" title=Baixar>⬇</a></td>" +
                        "<td>${human(it.length())}</td><td>${fmt.format(Date(it.lastModified()))}</td></tr>"
                )
            }
        }
        val upload = if (readOnly) "" else """
            <div class=box>
              <input type=file id=files multiple>
              <button onclick="up()">Enviar para esta pasta</button>
              <button onclick="mk()">Nova pasta</button>
              <div id=st></div>
            </div>
            <p class=drop>Ou arraste arquivos para esta página.</p>
        """
        return """<!doctype html><html lang=pt-br><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<title>Drizzie Files - ${esc(rel)}</title>
<style>
body{font-family:Segoe UI,Roboto,sans-serif;margin:0;background:#f4f6fa;color:#1d2433}
header{background:#1E3A5F;color:#fff;padding:14px 20px;font-size:18px}
main{padding:16px 20px;max-width:1000px;margin:auto}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden}
td{padding:9px 12px;border-bottom:1px solid #eceff4}
a{color:#1a5fb4;text-decoration:none}
a.dl{margin-left:8px;opacity:.6}
.box{background:#fff;padding:12px;border-radius:8px;margin:12px 0}
button{background:#1E3A5F;color:#fff;border:0;border-radius:6px;padding:8px 14px;margin:4px;cursor:pointer}
.drop{color:#777;font-size:13px}
code{background:#e6eaf0;padding:2px 6px;border-radius:4px}
</style></head><body>
<header>📱 Drizzie Files &mdash; ${esc(rel)}</header>
<main>
$upload
<table>$rows</table>
<p class=drop>Dica (Windows): no Explorador de Arquivos, clique com o botão direito em "Este Computador" →
"Mapear unidade de rede" e use <code id=dav></code> para abrir o celular como uma unidade.</p>
</main>
<script>
const dir = ${jsString(if (rel == "/") "" else rel)};
document.getElementById('dav').textContent = location.origin + '/dav/';
function enc(p){return p.split('/').map(encodeURIComponent).join('/')}
function send(list){
  const st=document.getElementById('st'); let i=0;
  const next=()=>{
    if(i>=list.length){st.textContent='Concluído!';setTimeout(()=>location.reload(),500);return}
    const f=list[i++]; const x=new XMLHttpRequest();
    x.open('PUT','/dav'+enc(dir+'/'+f.name));
    x.upload.onprogress=e=>{st.textContent='Enviando '+f.name+' ('+i+'/'+list.length+') '+(e.total?Math.round(e.loaded*100/e.total):0)+'%'};
    x.onload=()=>{ if(x.status>=300){st.textContent='Erro ao enviar '+f.name+': '+x.status} else next() };
    x.onerror=()=>{st.textContent='Falha de rede'};
    x.send(f);
  };
  next();
}
function up(){const f=document.getElementById('files').files; if(f.length) send([...f])}
function mk(){const n=prompt('Nome da nova pasta'); if(n) fetch('/dav'+enc(dir+'/'+n),{method:'MKCOL'}).then(()=>location.reload())}
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault(); if(!${readOnly}) send([...e.dataTransfer.files])});
</script></body></html>"""
    }

    private fun serveFile(s: IHTTPSession, f: File, download: Boolean): Response {
        val mime = getMimeTypeForFile(f.name) ?: "application/octet-stream"
        val len = f.length()
        val range = s.headers["range"]
        val resp: Response
        if (range != null && range.startsWith("bytes=")) {
            val (a, b) = range.removePrefix("bytes=").substringBefore(',').split('-').let {
                it[0] to it.getOrElse(1) { "" }
            }
            var start = a.toLongOrNull() ?: 0L
            var end = b.toLongOrNull() ?: (len - 1)
            if (a.isEmpty() && b.isNotEmpty()) { start = len - b.toLong(); end = len - 1 }
            if (start >= len || start < 0) {
                return newFixedLengthResponse(Response.Status.RANGE_NOT_SATISFIABLE, MIME_PLAINTEXT, "").apply {
                    addHeader("Content-Range", "bytes */$len")
                }
            }
            end = end.coerceAtMost(len - 1)
            val input = FileInputStream(f).apply { skip(start) }
            resp = newFixedLengthResponse(Response.Status.PARTIAL_CONTENT, mime, input, end - start + 1)
            resp.addHeader("Content-Range", "bytes $start-$end/$len")
        } else {
            resp = newFixedLengthResponse(Response.Status.OK, mime, FileInputStream(f), len)
        }
        resp.addHeader("Accept-Ranges", "bytes")
        resp.addHeader("Last-Modified", httpDate(f.lastModified()))
        if (download) resp.addHeader("Content-Disposition", "attachment; filename*=UTF-8''" + URLEncoder.encode(f.name, "UTF-8").replace("+", "%20"))
        return resp
    }

    // ------------------------------------------------------------------ WebDAV

    private fun dav(s: IHTTPSession, path: String): Response {
        val method = s.method
        val write = method in setOf(Method.PUT, Method.DELETE, Method.MKCOL, Method.MOVE, Method.COPY, Method.PROPPATCH)
        if (readOnly && write) return newFixedLengthResponse(Response.Status.FORBIDDEN, MIME_PLAINTEXT, "Somente leitura")
        val f = resolve(path)
        return when (method) {
            Method.OPTIONS -> empty(Response.Status.OK).apply {
                addHeader("DAV", "1, 2")
                addHeader("MS-Author-Via", "DAV")
                addHeader("Allow", "OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, MOVE, COPY, PROPFIND, PROPPATCH, LOCK, UNLOCK")
            }
            Method.GET, Method.HEAD -> when {
                !f.exists() -> notFound()
                f.isDirectory -> newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", page(f))
                else -> serveFile(s, f, download = false)
            }
            Method.PROPFIND -> propfind(s, f)
            Method.PROPPATCH -> {
                drain(s)
                xml(MultiStatus, "<D:multistatus xmlns:D=\"DAV:\"><D:response><D:href>${href(f)}</D:href>" +
                    "<D:propstat><D:prop/><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>")
            }
            Method.MKCOL -> when {
                f.exists() -> empty(Response.Status.METHOD_NOT_ALLOWED)
                f.parentFile?.isDirectory != true -> empty(Response.Status.CONFLICT)
                f.mkdir() -> empty(Response.Status.CREATED)
                else -> empty(Response.Status.FORBIDDEN)
            }
            Method.PUT -> put(s, f)
            Method.DELETE -> when {
                !f.exists() -> notFound()
                f == root.canonicalFile -> empty(Response.Status.FORBIDDEN)
                f.deleteRecursively() -> empty(Response.Status.NO_CONTENT)
                else -> empty(Response.Status.FORBIDDEN)
            }
            Method.MOVE, Method.COPY -> moveOrCopy(s, f, method == Method.MOVE)
            Method.LOCK -> lock(s, f)
            Method.UNLOCK -> empty(Response.Status.NO_CONTENT)
            else -> empty(Response.Status.METHOD_NOT_ALLOWED)
        }
    }

    private fun put(s: IHTTPSession, f: File): Response {
        if (f.isDirectory) return empty(Response.Status.METHOD_NOT_ALLOWED)
        if (f.parentFile?.isDirectory != true) return empty(Response.Status.CONFLICT)
        val existed = f.exists()
        body(s).use { input -> f.outputStream().use { input.copyTo(it, 256 * 1024) } }
        return empty(if (existed) Response.Status.NO_CONTENT else Response.Status.CREATED)
    }

    private fun moveOrCopy(s: IHTTPSession, f: File, move: Boolean): Response {
        if (!f.exists()) return notFound()
        val destHeader = s.headers["destination"] ?: return empty(Response.Status.BAD_REQUEST)
        val destPath = URI(destHeader.replace(" ", "%20")).path ?: return empty(Response.Status.BAD_REQUEST)
        if (!destPath.startsWith("/dav")) return empty(Response.Status.BAD_REQUEST)
        val dest = resolve(destPath.removePrefix("/dav"))
        val overwrite = s.headers["overwrite"]?.uppercase() != "F"
        val existed = dest.exists()
        if (existed) {
            if (!overwrite) return empty(Response.Status.PRECONDITION_FAILED)
            dest.deleteRecursively()
        }
        if (dest.parentFile?.isDirectory != true) return empty(Response.Status.CONFLICT)
        val ok = if (move) f.renameTo(dest) || (f.copyRecursively(dest) && f.deleteRecursively())
        else f.copyRecursively(dest)
        if (!ok) return empty(Response.Status.FORBIDDEN)
        return empty(if (existed) Response.Status.NO_CONTENT else Response.Status.CREATED)
    }

    private fun lock(s: IHTTPSession, f: File): Response {
        drain(s)
        val token = "opaquelocktoken:" + UUID.randomUUID()
        val xmlBody = "<?xml version=\"1.0\" encoding=\"utf-8\"?><D:prop xmlns:D=\"DAV:\"><D:lockdiscovery><D:activelock>" +
            "<D:locktype><D:write/></D:locktype><D:lockscope><D:exclusive/></D:lockscope><D:depth>0</D:depth>" +
            "<D:timeout>Second-3600</D:timeout><D:locktoken><D:href>$token</D:href></D:locktoken>" +
            "<D:lockroot><D:href>${href(f)}</D:href></D:lockroot></D:activelock></D:lockdiscovery></D:prop>"
        return newFixedLengthResponse(Response.Status.OK, "application/xml; charset=utf-8", xmlBody).apply {
            addHeader("Lock-Token", "<$token>")
        }
    }

    private fun propfind(s: IHTTPSession, f: File): Response {
        drain(s)
        if (!f.exists()) return notFound()
        val depth = s.headers["depth"] ?: "1"
        val sb = StringBuilder("<?xml version=\"1.0\" encoding=\"utf-8\"?><D:multistatus xmlns:D=\"DAV:\">")
        appendProps(sb, f)
        if (f.isDirectory && depth != "0") {
            f.listFiles()?.forEach { appendProps(sb, it) }
        }
        sb.append("</D:multistatus>")
        return xml(MultiStatus, sb.toString())
    }

    private fun href(f: File): String {
        val rel = relative(f)
        return "/dav" + encodePath(rel) + if (f.isDirectory && !rel.endsWith("/")) "/" else ""
    }

    private fun appendProps(sb: StringBuilder, f: File) {
        val name = if (f.canonicalFile == root.canonicalFile) "Celular" else f.name
        sb.append("<D:response><D:href>").append(href(f)).append("</D:href><D:propstat><D:prop>")
        sb.append("<D:displayname>").append(esc(name)).append("</D:displayname>")
        sb.append("<D:getlastmodified>").append(httpDate(f.lastModified())).append("</D:getlastmodified>")
        sb.append("<D:creationdate>").append(isoDate(f.lastModified())).append("</D:creationdate>")
        if (f.isDirectory) {
            sb.append("<D:resourcetype><D:collection/></D:resourcetype>")
        } else {
            sb.append("<D:resourcetype/>")
            sb.append("<D:getcontentlength>").append(f.length()).append("</D:getcontentlength>")
            sb.append("<D:getcontenttype>").append(getMimeTypeForFile(f.name) ?: "application/octet-stream").append("</D:getcontenttype>")
        }
        sb.append("</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>")
    }

    // ------------------------------------------------------------------ utilidades

    /** Corpo da requisição, com suporte a Content-Length e Transfer-Encoding: chunked. */
    private fun body(s: IHTTPSession): InputStream {
        val input = s.inputStream
        if (s.headers["transfer-encoding"]?.contains("chunked", true) == true) return ChunkedInputStream(input)
        val len = s.headers["content-length"]?.toLongOrNull() ?: 0L
        return LimitedInputStream(input, len)
    }

    private fun drain(s: IHTTPSession) {
        runCatching { body(s).use { val buf = ByteArray(8192); while (it.read(buf) >= 0) { /* descarta */ } } }
    }

    private fun empty(status: Response.IStatus) = newFixedLengthResponse(status, MIME_PLAINTEXT, "")
    private fun notFound() = empty(Response.Status.NOT_FOUND)
    private fun xml(status: Response.IStatus, body: String) =
        newFixedLengthResponse(status, "application/xml; charset=utf-8", body)

    private class LimitedInputStream(input: InputStream, private var remaining: Long) : FilterInputStream(input) {
        override fun read(): Int {
            if (remaining <= 0) return -1
            val r = super.read()
            if (r >= 0) remaining--
            return r
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (remaining <= 0) return -1
            val n = super.read(b, off, minOf(len.toLong(), remaining).toInt())
            if (n > 0) remaining -= n
            return n
        }

        override fun close() {} // não fecha o socket
    }

    private class ChunkedInputStream(private val input: InputStream) : InputStream() {
        private var left = 0L
        private var done = false

        private fun readLine(): String {
            val sb = StringBuilder()
            while (true) {
                val c = input.read()
                if (c < 0) throw IOException("Fim inesperado")
                if (c == '\n'.code) break
                if (c != '\r'.code) sb.append(c.toChar())
            }
            return sb.toString()
        }

        private fun next(): Boolean {
            if (done) return false
            if (left == 0L) {
                var line = readLine()
                if (line.isEmpty()) line = readLine()
                left = line.substringBefore(';').trim().toLong(16)
                if (left == 0L) {
                    while (readLine().isNotEmpty()) { /* trailers */ }
                    done = true
                    return false
                }
            }
            return true
        }

        override fun read(): Int {
            if (!next()) return -1
            val r = input.read()
            if (r >= 0) left--
            return r
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (!next()) return -1
            val n = input.read(b, off, minOf(len.toLong(), left).toInt())
            if (n > 0) left -= n
            return n
        }

        override fun close() {}
    }

    companion object {
        fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

        private fun jsString(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("<", "\\u003c") + "\""

        fun httpDate(t: Long): String = SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("GMT") }.format(Date(t))

        fun isoDate(t: Long): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(t))

        fun human(b: Long): String {
            if (b < 1024) return "$b B"
            val units = arrayOf("KB", "MB", "GB", "TB")
            var v = b / 1024.0
            var i = 0
            while (v >= 1024 && i < units.size - 1) { v /= 1024; i++ }
            return String.format(Locale.getDefault(), "%.1f %s", v, units[i])
        }

        /** Endereços IPv4 da rede local (Wi-Fi, hotspot, cabo). */
        fun localAddresses(): List<String> = runCatching {
            NetworkInterface.getNetworkInterfaces().toList()
                .filter { it.isUp && !it.isLoopback }
                .flatMap { it.inetAddresses.toList() }
                .filterIsInstance<Inet4Address>()
                .filter { it.isSiteLocalAddress }
                .map { it.hostAddress!! }
        }.getOrDefault(emptyList())
    }
}
