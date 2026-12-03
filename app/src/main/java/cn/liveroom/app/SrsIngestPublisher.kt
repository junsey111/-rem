package cn.liveroom.app

import android.content.Context
import android.view.ViewGroup
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.video.CameraHelper
import com.pedro.library.rtmp.RtmpCamera2
import com.pedro.library.util.BitrateAdapter
import com.pedro.library.view.OpenGlView
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** RTMP 推流编码参数：1 秒关键帧间隔配合 2 秒 HLS 切片，避免 GOP 拉长导致观众断流卡顿。 */
internal const val SRS_PUBLISH_WIDTH = 1280
internal const val SRS_PUBLISH_HEIGHT = 720
internal const val SRS_PUBLISH_FPS = 25
internal const val SRS_PUBLISH_BITRATE = 1_200_000
internal const val SRS_PUBLISH_MIN_BITRATE = 350_000
internal const val SRS_PUBLISH_MAX_BITRATE = 1_500_000
internal const val SRS_PUBLISH_IFRAME_INTERVAL = 1
internal const val SRS_PUBLISH_AUDIO_BITRATE = 96 * 1024
internal const val SRS_PUBLISH_AUDIO_SAMPLE_RATE = 44_100

/**
 * Publishes the host camera and microphone to SRS over RTMP.
 * Owns the camera until [stop]. LiveKit must not enable its camera while this is running.
 */
class SrsIngestPublisher(context: Context, private var beautySettings: CameraBeautySettings = CameraBeautySettings()) {
    private val appContext = context.applicationContext
    private var connectResult: CancellableContinuation<Unit>? = null
    private var preview: OpenGlView? = null
    private var started = false
    private var stopped = false
    private var filterAttached = false
    private val beautyTracker = BeautyFaceTracker(appContext, beautySettings)

    internal val beautyTrackingError: String? get() = beautyTracker.trackingError

    var onDropped: ((String) -> Unit)? = null

    private val bitrateAdapter: BitrateAdapter = BitrateAdapter { bitrate ->
        // 弱网自动降码率、网络恢复后回升，避免 RTMP 发送队列积压导致观众端长卡顿
        if (!stopped) {
            runCatching {
                camera.setVideoBitrateOnFly(bitrate.coerceIn(SRS_PUBLISH_MIN_BITRATE, SRS_PUBLISH_MAX_BITRATE))
            }
        }
    }.apply { setMaxBitrate(SRS_PUBLISH_MAX_BITRATE) }

    private val checker: ConnectChecker = object : ConnectChecker {
        override fun onConnectionStarted(url: String) = Unit
        override fun onConnectionSuccess() {
            bitrateAdapter.reset()
            takeConnect()?.let { pending -> if (pending.isActive) pending.resume(Unit) }
        }
        override fun onConnectionFailed(reason: String) {
            val message = reason.ifBlank { "SRS 推流失败" }
            val pending = takeConnect()
            if (pending != null && pending.isActive) {
                pending.resumeWithException(IllegalStateException(message))
                return
            }
            // 已开播后若发生瞬时断链，自动尝试重连最多 5 次，全部失败再通知断流
            if (!stopped && runCatching { camera.streamClient.reTry(2_000L, message) }.getOrDefault(false)) {
                return
            }
            onDropped?.invoke(message)
        }
        override fun onNewBitrate(bitrate: Long) {
            if (!stopped) {
                runCatching {
                    bitrateAdapter.adaptBitrate(bitrate, camera.streamClient.hasCongestion())
                }
            }
        }
        override fun onDisconnect() = Unit
        override fun onAuthError() {
            // 鉴权失败直接终止，不触发重连循环
            camera.streamClient.setReTries(0)
            onConnectionFailed("SRS 拒绝了推流")
        }
        override fun onAuthSuccess() = Unit
    }

    private val camera: RtmpCamera2 = RtmpCamera2(appContext, checker)

    suspend fun start(url: String) = withContext(Dispatchers.Main.immediate) {
        check(!started && !stopped) { "推流已经结束" }
        started = true
        camera.streamClient.setReTries(5)
        camera.streamClient.setSocketTimeout(8_000L)
        val rotation = CameraHelper.getCameraOrientation(appContext)
        val videoReady = camera.prepareVideo(
            SRS_PUBLISH_WIDTH,
            SRS_PUBLISH_HEIGHT,
            SRS_PUBLISH_FPS,
            SRS_PUBLISH_BITRATE,
            SRS_PUBLISH_IFRAME_INTERVAL,
            rotation,
        ) || camera.prepareVideo(
            640,
            480,
            SRS_PUBLISH_FPS,
            900 * 1024,
            SRS_PUBLISH_IFRAME_INTERVAL,
            rotation,
        )
        val audioReady = camera.prepareAudio(SRS_PUBLISH_AUDIO_BITRATE, SRS_PUBLISH_AUDIO_SAMPLE_RATE, true)
            || camera.prepareAudio()
        if (!videoReady || !audioReady) {
            throw IllegalStateException("无法准备摄像头或麦克风")
        }
        preview?.let { camera.replaceView(it) }
        applyBeautyFilters(force = true)
        runCatching { camera.startPreview(CameraHelper.Facing.FRONT) }
        suspendCancellableCoroutine { continuation ->
            synchronized(this@SrsIngestPublisher) { connectResult = continuation }
            try {
                camera.startStream(url)
            } catch (error: Throwable) {
                val pending = takeConnect()
                if (pending != null && pending.isActive) pending.resumeWithException(error)
            }
        }
    }

    fun updateBeauty(settings: CameraBeautySettings) {
        if (stopped || beautySettings == settings) return
        val hadEffects = beautySettings.hasEffects
        beautySettings = settings
        beautyTracker.settings = settings
        // 仅在美颜开关状态跨过“有/无效果”边界时重挂 GL 滤镜，关闭美颜时零额外 FBO 开销
        if (started && hadEffects != settings.hasEffects) {
            runCatching { applyBeautyFilters(force = true) }
        }
    }

    private fun applyBeautyFilters(force: Boolean = false) {
        val wantFilter = beautySettings.hasEffects
        if (!force && wantFilter == filterAttached) return
        val gl = camera.glInterface
        gl.clearFilters()
        if (wantFilter) {
            gl.setFilter(BeautyFilterRenderer(beautyTracker))
        }
        filterAttached = wantFilter
    }

    /** Camera-only preview. This never opens an audio source, a stream, or a room. */
    fun startLocalPreview(view: OpenGlView) {
        check(!stopped) { "预览已关闭" }
        if (started) return
        preview = view
        camera.replaceView(view)
        check(camera.prepareVideo(1280, 720, 30, 1800 * 1024, 90)) { "摄像头暂时无法预览，请退出后重试" }
        started = true
        applyBeautyFilters(force = true)
        camera.startPreview(CameraHelper.Facing.FRONT)
    }

    fun flipCamera() { if (started && !stopped) camera.switchCamera() }

    fun attachPreview(view: OpenGlView) {
        if (preview === view) return
        preview = view
        if (stopped) return
        runCatching { camera.replaceView(view); if (started) applyBeautyFilters(force = true) }
    }

    fun detachPreview(view: OpenGlView) {
        if (preview !== view) return
        preview = null
        if (!started || stopped) return
        runCatching { camera.replaceView(appContext); applyBeautyFilters(force = true) }
    }

    fun stop() {
        if (stopped) return
        stopped = true
        takeConnect()?.let { pending -> if (pending.isActive) pending.cancel() }
        runCatching { if (camera.isStreaming) camera.stopStream() }
        runCatching { camera.stopPreview() }
        runCatching { camera.stopCamera() }
        beautyTracker.close()
    }

    @Synchronized
    private fun takeConnect(): CancellableContinuation<Unit>? {
        val pending = connectResult
        connectResult = null
        return pending
    }
}

@Composable
internal fun SrsHostPreview(publisher: SrsIngestPublisher, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { viewContext ->
            OpenGlView(viewContext).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                keepScreenOn = true
            }
        },
        update = { view -> publisher.attachPreview(view) },
        onRelease = { view -> publisher.detachPreview(view) },
        modifier = modifier,
    )
}
