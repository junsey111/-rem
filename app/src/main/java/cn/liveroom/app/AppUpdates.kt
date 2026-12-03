package cn.liveroom.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * 应用内版本更新数据模型
 * @property versionCode 新版本内部版本号（需大于本地 versionCode 才会触发升级）
 * @property versionName 新版本展示名称（如 "1.0.2"）
 * @property apkUrl 新版 APK 下载直链
 * @property sha256 APK 文件的 SHA-256 校验值（可选，提供时严格校验完整性）
 * @property releaseNotes 本次更新说明文案
 * @property forceUpdate 是否为强制更新（强制更新时不可跳过弹窗）
 */
internal data class AppUpdate(
    val versionCode: Int,
    val versionName: String,
    val apkUrl: String,
    val sha256: String,
    val releaseNotes: String = "",
    val forceUpdate: Boolean = false,
)

/**
 * 解析服务端返回的 version.json 内容并比对本地版本号
 */
internal fun parseAppUpdate(jsonText: String, sourceUrl: String, installedVersionCode: Long): AppUpdate? {
    val document = JSONObject(jsonText)
    val code = document.optInt("versionCode")
    val name = document.optString("versionName").trim()
    val relativeApk = document.optString("apkUrl").trim()
    val digest = document.optString("sha256").trim().lowercase()
    val notes = document.optString("releaseNotes")
        .ifBlank { document.optString("changelog") }
        .ifBlank { document.optString("description") }
        .trim()
    val force = document.optBoolean("forceUpdate", document.optBoolean("force", false))

    // 版本号未高于本机已安装版本，或关键字段缺失时不触发更新
    if (code <= installedVersionCode || name.isBlank() || relativeApk.isBlank()) {
        return null
    }
    // 如果服务端配置了 sha256，则格式必须为 64 位十六进制字符串
    if (digest.isNotEmpty() && !digest.matches(Regex("[0-9a-f]{64}"))) {
        return null
    }
    val source = URL(sourceUrl)
    val apk = URL(source, relativeApk)
    if (apk.protocol != "http" && apk.protocol != "https") {
        return null
    }
    return AppUpdate(
        versionCode = code,
        versionName = name,
        apkUrl = apk.toString(),
        sha256 = digest,
        releaseNotes = notes,
        forceUpdate = force,
    )
}

/**
 * 请求远程版本配置接口，检查是否有可用的新版本
 */
internal suspend fun availableAppUpdate(context: Context): AppUpdate? = withContext(Dispatchers.IO) {
    val source = URL(BuildConfig.APP_UPDATE_URL)
    val connection = source.openConnection() as HttpURLConnection
    try {
        connection.connectTimeout = 5000
        connection.readTimeout = 5000
        if (connection.responseCode != 200) return@withContext null
        val body = connection.inputStream.bufferedReader().use { it.readText() }
        val installed = PackageInfoCompat.getLongVersionCode(
            context.packageManager.getPackageInfo(context.packageName, 0)
        )
        parseAppUpdate(body, source.toString(), installed)
    } finally {
        connection.disconnect()
    }
}

/**
 * 下载新版 APK 安装包到应用缓存目录，并实时回调下载进度（0..100）
 */
internal suspend fun downloadAppUpdate(
    context: Context,
    update: AppUpdate,
    onProgress: (Int?) -> Unit = {},
): File = withContext(Dispatchers.IO) {
    val folder = File(context.cacheDir, "updates").apply { mkdirs() }
    val apk = File(folder, "app-${update.versionCode}.apk")
    // 若本地已下载过该版本且哈希校验一致，直接复用避免重复消耗流量
    if (apk.isFile && update.sha256.isNotEmpty() && sha256(apk) == update.sha256) {
        onProgress(100)
        return@withContext apk
    }
    val partial = File(folder, "app-${update.versionCode}.partial")
    val connection = URL(update.apkUrl).openConnection() as HttpURLConnection
    try {
        connection.instanceFollowRedirects = true
        connection.connectTimeout = 10000
        connection.readTimeout = 30000
        check(connection.responseCode == 200) { "新版安装包暂时无法下载（HTTP ${connection.responseCode}）" }
        val contentLength = connection.contentLengthLong
        check(contentLength <= 300_000_000L) { "安装包大小异常" }
        onProgress(if (contentLength > 0L) 0 else null)

        connection.inputStream.use { input ->
            partial.outputStream().use { output ->
                val buffer = ByteArray(8192)
                var total = 0L
                var lastReportedPercent = -1
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    check(total <= 300_000_000L) { "安装包超过大小限制" }
                    output.write(buffer, 0, count)
                    if (contentLength > 0L) {
                        val percent = ((total * 100L) / contentLength).toInt().coerceIn(0, 100)
                        if (percent != lastReportedPercent) {
                            lastReportedPercent = percent
                            onProgress(percent)
                        }
                    }
                }
                check(total > 0L) { "下载的安装包为空" }
            }
        }
        if (update.sha256.isNotEmpty()) {
            check(sha256(partial) == update.sha256) { "安装包完整性校验失败，请重试" }
        }
        if (apk.exists()) apk.delete()
        check(partial.renameTo(apk)) { "安装包保存失败" }
        onProgress(100)
        apk
    } finally {
        connection.disconnect()
        partial.delete()
    }
}

/**
 * 调起系统安装器执行覆盖安装
 * 若尚未授予“安装未知应用”权限，则引导跳往系统授权页并返回 false
 */
internal fun installAppUpdate(context: Context, apk: File): Boolean {
    if (!context.packageManager.canRequestPackageInstalls()) {
        context.startActivity(
            Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        return false
    }
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.updates", apk)
    context.startActivity(
        Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    )
    return true
}

/**
 * 计算文件的 SHA-256 摘要
 */
internal fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(8192)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            digest.update(buffer, 0, count)
        }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
}

