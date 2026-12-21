package com.drizzie.files.util

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.storage.StorageManager
import android.provider.Settings
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object Format {
    fun size(b: Long): String {
        if (b < 1024) return "$b B"
        val units = arrayOf("KB", "MB", "GB", "TB")
        var v = b / 1024.0
        var i = 0
        while (v >= 1024 && i < units.size - 1) { v /= 1024; i++ }
        return String.format(Locale.getDefault(), "%.1f %s", v, units[i])
    }

    private val dateFmt = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault())
    fun date(t: Long): String = if (t <= 0) "" else dateFmt.format(Date(t))
}

fun mimeOf(name: String): String {
    val ext = name.substringAfterLast('.', "").lowercase()
    return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
}

/** Abre um arquivo local com o app padrão do sistema. */
fun openWithSystem(ctx: Context, file: File) {
    val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".files", file)
    val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, mimeOf(file.name))
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    try {
        ctx.startActivity(Intent.createChooser(intent, "Abrir com").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(ctx, "Nenhum app para abrir este arquivo", Toast.LENGTH_SHORT).show()
    }
}

/** Compartilha arquivos locais com outros apps. */
fun shareFiles(ctx: Context, files: List<File>) {
    val uris = ArrayList(files.map { FileProvider.getUriForFile(ctx, ctx.packageName + ".files", it) })
    val intent = if (uris.size == 1) {
        Intent(Intent.ACTION_SEND).apply {
            type = mimeOf(files[0].name)
            putExtra(Intent.EXTRA_STREAM, uris[0])
        }
    } else {
        Intent(Intent.ACTION_SEND_MULTIPLE).apply {
            type = "*/*"
            putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
        }
    }
    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    ctx.startActivity(Intent.createChooser(intent, "Compartilhar").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

object StoragePermission {
    fun granted(ctx: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
        else ctx.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED

    /** Intent da tela "Acesso a todos os arquivos" (Android 11+). */
    fun manageIntent(ctx: Context): Intent =
        Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + ctx.packageName))
}

data class StorageVolumeInfo(val label: String, val path: String, val removable: Boolean)

/** Armazenamento interno + cartões SD + pendrives (USB OTG). */
fun storageVolumes(ctx: Context): List<StorageVolumeInfo> {
    val result = ArrayList<StorageVolumeInfo>()
    val sm = ctx.getSystemService(StorageManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        for (v in sm.storageVolumes) {
            val dir = v.directory ?: continue
            result.add(StorageVolumeInfo(v.getDescription(ctx), dir.absolutePath, v.isRemovable))
        }
    } else {
        result.add(StorageVolumeInfo("Armazenamento interno", Environment.getExternalStorageDirectory().absolutePath, false))
        // Descobre cartões SD a partir das pastas privadas do app: /storage/XXXX-XXXX/Android/data/...
        ctx.getExternalFilesDirs(null).drop(1).filterNotNull().forEach { f ->
            val root = f.absolutePath.substringBefore("/Android/")
            result.add(StorageVolumeInfo("Cartão SD", root, true))
        }
    }
    if (result.isEmpty()) {
        result.add(StorageVolumeInfo("Armazenamento interno", Environment.getExternalStorageDirectory().absolutePath, false))
    }
    return result
}
