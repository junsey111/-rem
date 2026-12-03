plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

fun buildConfigString(value: String) = "\"${value.replace("\\", "\\\\").replace("\"", "\\\"")}\""

android {
    namespace = "cn.liveroom.app"
    compileSdk = 35

    val backendHost = providers.gradleProperty("backendHost").orNull
    val defaultPublicHost = "xianchang.online"
    // 默认走 http://xianchang.online；服务端启用 443 SSL 后可传 -PpublicScheme=https 或修改此处默认值切换 HTTPS
    val publicScheme = providers.gradleProperty("publicScheme").orElse("http").get()
    val publicWsScheme = if (publicScheme == "https") "wss" else "ws"
    val effectiveHost = backendHost ?: defaultPublicHost
    val billdPort = providers.gradleProperty("billdPort").orElse("4300").get()
    val srsApiPort = providers.gradleProperty("srsApiPort").orElse("1985").get()
    val srsPlaybackPort = providers.gradleProperty("srsPlaybackPort").orElse("8088").get()
    val srsRtmpPort = providers.gradleProperty("srsRtmpPort").orElse("1935").get()
    val livekitPort = providers.gradleProperty("livekitPort").orElse("7880").get()
    val openImApiPort = providers.gradleProperty("openImApiPort").orElse("10002").get()
    val openImWsPort = providers.gradleProperty("openImWsPort").orElse("10001").get()
    val updateHost = providers.gradleProperty("updateHost").orElse(effectiveHost).get()
    val updatePort = providers.gradleProperty("updatePort").orNull

    // 默认接入新域名 xianchang.online；API 使用 /backend 前缀以避开新服 Nginx 对 /live/* 的媒体网关劫持
    val billdApiUrl = providers.gradleProperty("billdApiUrl").orElse(
        if (backendHost != null) "http://$backendHost:$billdPort" else "$publicScheme://$defaultPublicHost/backend"
    ).get()
    val srsUrl = providers.gradleProperty("srsUrl").orElse(
        if (backendHost != null) "http://$backendHost:$srsApiPort" else "$publicScheme://$defaultPublicHost"
    ).get()
    val srsPlaybackUrl = providers.gradleProperty("srsPlaybackUrl").orElse(
        if (backendHost != null) "http://$backendHost:$srsPlaybackPort" else "$publicScheme://$defaultPublicHost"
    ).get()
    val srsRtmpUrl = providers.gradleProperty("srsRtmpUrl").orElse(
        if (backendHost != null) "rtmp://$backendHost:$srsRtmpPort" else "rtmp://$defaultPublicHost:$srsRtmpPort"
    ).get()
    val livekitUrl = providers.gradleProperty("livekitUrl").orElse(
        if (backendHost != null) "ws://$backendHost:$livekitPort" else "$publicWsScheme://$defaultPublicHost/livekit"
    ).get()
    val openImApiUrl = providers.gradleProperty("openImApiUrl").orElse(
        if (backendHost != null) "http://$backendHost:$openImApiPort" else "$publicScheme://$defaultPublicHost/im-api"
    ).get()
    val openImWsUrl = providers.gradleProperty("openImWsUrl").orElse(
        if (backendHost != null) "ws://$backendHost:$openImWsPort" else "$publicWsScheme://$defaultPublicHost/im-ws"
    ).get()
    // 新服未开放 4310 端口，默认从站点根路径 /version.json 拉取更新清单；传入 backendHost 或 updatePort 时保持端口拼接兼容
    val appUpdateUrl = providers.gradleProperty("appUpdateUrl").orElse(
        when {
            updatePort != null -> "http://$updateHost:$updatePort/version.json"
            backendHost != null -> "http://$updateHost:4310/version.json"
            else -> "$publicScheme://$updateHost/version.json"
        }
    ).get()

    // 默认版本号高于旧线上版本 2026111503，避免覆盖安装冲突或启动后被旧版更新包回退
    val appVersionCode = providers.gradleProperty("appVersionCode").orElse("2026112401").get().toInt()
    val appVersionName = providers.gradleProperty("appVersionName").orElse("0.1.0-xianchang-20261124").get()
    val previewQumiLogin = providers.gradleProperty("previewQumiLogin").orElse("false").get().toBoolean()
    val firebaseApiKey = providers.gradleProperty("firebaseApiKey").orElse("").get()
    val firebaseAppId = providers.gradleProperty("firebaseAppId").orElse("").get()
    val firebaseProjectId = providers.gradleProperty("firebaseProjectId").orElse("").get()
    val firebaseSenderId = providers.gradleProperty("firebaseSenderId").orElse("").get()

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    defaultConfig {
        applicationId = "cn.liveroom.app"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName
        testInstrumentationRunner = providers.gradleProperty("deviceCheckRunner").orElse("cn.liveroom.app.BeautyDeviceCheck").get()
        buildConfigField("String", "SRS_URL", buildConfigString(srsUrl))
        buildConfigField("String", "BILLD_API_URL", buildConfigString(billdApiUrl))
        buildConfigField("String", "SRS_PLAYBACK_URL", buildConfigString(srsPlaybackUrl))
        buildConfigField("String", "SRS_RTMP_URL", buildConfigString(srsRtmpUrl))
        // 直播连麦/PK 与 1v1 私信通话共用的 LiveKit 信令入口；1v1 通话凭证仍由主站下发，客户端不内置密钥。
        buildConfigField("String", "LIVEKIT_URL", buildConfigString(livekitUrl))
        buildConfigField("String", "OPENIM_API_URL", buildConfigString(openImApiUrl))
        buildConfigField("String", "OPENIM_WS_URL", buildConfigString(openImWsUrl))
        buildConfigField("String", "APP_UPDATE_URL", buildConfigString(appUpdateUrl))
        buildConfigField("boolean", "PREVIEW_QUMI_LOGIN", previewQumiLogin.toString())
        buildConfigField("String", "FIREBASE_API_KEY", buildConfigString(firebaseApiKey))
        buildConfigField("String", "FIREBASE_APP_ID", buildConfigString(firebaseAppId))
        buildConfigField("String", "FIREBASE_PROJECT_ID", buildConfigString(firebaseProjectId))
        buildConfigField("String", "FIREBASE_SENDER_ID", buildConfigString(firebaseSenderId))
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_1_8) } }

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("io.livekit:livekit-android:2.29.2")
    implementation("com.github.pedroSG94.RootEncoder:library:2.6.7")
    // Apache-2.0. Models are bundled for offline, on-device face/body tracking.
    implementation("com.google.mediapipe:tasks-vision:0.10.35")
    implementation("jp.co.cyberagent.android:gpuimage:2.1.0")
    implementation("io.socket:socket.io-client:2.1.0")
    // YYEVA-Android 1.1.73, Apache-2.0. TextureView player is EvaAnimViewV3.
    implementation("com.github.yylive.YYEVA-Android:yyeva:1.1.73")
    implementation("androidx.media3:media3-exoplayer:1.5.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.5.1")
    implementation("androidx.media3:media3-ui:1.5.1")
    implementation("com.google.zxing:core:3.5.4")
    if (file("libs/open_im_sdk.aar").exists()) {
        implementation(files("libs/open_im_sdk.aar"))
    }
    debugImplementation("androidx.compose.ui:ui-tooling")
}
