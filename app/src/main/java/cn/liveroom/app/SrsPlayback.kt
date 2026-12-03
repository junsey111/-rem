package cn.liveroom.app

import android.view.ViewGroup
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** 直播 HLS 缓冲与低卡顿参数：起播与二次缓冲阈值远低于服务端切片窗口，避免与短窗口死锁。 */
internal const val SRS_LIVE_MIN_BUFFER_MS = 4_000
internal const val SRS_LIVE_MAX_BUFFER_MS = 12_000
internal const val SRS_LIVE_PLAYBACK_BUFFER_MS = 1_000
internal const val SRS_LIVE_REBUFFER_MS = 1_500
internal const val SRS_LIVE_TARGET_OFFSET_MS = 3_000L
internal const val SRS_LIVE_MIN_OFFSET_MS = 1_500L
internal const val SRS_LIVE_MAX_OFFSET_MS = 6_000L

/**
 * SRS docker image `ossrs/srs:6` with `conf/docker.conf` serves HLS at
 * `http://<playback-host>:<playback-port>/<app>/<stream>.m3u8`.
 * Billd `/live/list` has no play URL; the stream name is the live session / room id.
 * App name `live` matches the SRS examples and the pinned Billd demo paths (`/live/<stream>.flv`).
 * @媒体连麦 must publish the ordinary broadcast to this same app and stream.
 */
internal const val SRS_HLS_APP = "live"

internal fun srsPlaybackUrl(playbackBase: String, roomId: String): String? {
    val base = playbackBase.trim().trimEnd('/')
    val scheme = base.substringBefore("://", missingDelimiterValue = "")
    if (scheme != "http" && scheme != "https") return null
    val authority = base.substringAfter("://", "")
    if (authority.isBlank() || authority.startsWith("/")) return null
    if (!Regex("[1-9][0-9]{0,15}").matches(roomId)) return null
    return "$base/$SRS_HLS_APP/$roomId.m3u8"
}

/** Ordinary viewers use SRS. Host publish, an active PK, and an accepted co-host seat stay on LiveKit. */
internal fun viewerUsesSrsPlayback(isHost: Boolean, matchId: Long?, cohostMode: String?): Boolean =
    !isHost && matchId == null && cohostMode == null

/**
 * Who owns the camera for this room.
 * [HOST_RTMP] connects LiveKit but does not publish the camera; RTMP does.
 * [HOST_LIVEKIT] is PK or a co-host seat: RTMP has stopped, then LiveKit publishes.
 */
internal enum class LiveMediaRoute {
    IDLE, PENDING, VIEWER_HLS, VIEWER_PK, VIEWER_COHOST, VIEWER_VOICE,
    HOST_RTMP, HOST_LIVEKIT, HOST_VOICE,
}

internal fun liveMediaRoute(
    hasRoom: Boolean,
    isHost: Boolean,
    matchId: Long?,
    viewerCohostKnown: Boolean,
    viewerCohostMode: String?,
    hostCohostSeat: Boolean,
    roomType: String = "SINGLE",
): LiveMediaRoute = when {
    !hasRoom -> LiveMediaRoute.IDLE
    isHost && roomType == "VOICE" -> LiveMediaRoute.HOST_VOICE
    isHost && roomType != "MULTI" && hostPublishesOrdinarySrs(true, matchId, hostCohostSeat) -> LiveMediaRoute.HOST_RTMP
    isHost -> LiveMediaRoute.HOST_LIVEKIT
    matchId != null -> LiveMediaRoute.VIEWER_PK
    !viewerCohostKnown -> LiveMediaRoute.PENDING
    viewerCohostMode != null -> LiveMediaRoute.VIEWER_COHOST
    roomType == "VOICE" -> LiveMediaRoute.VIEWER_VOICE
    roomType == "MULTI" || hostCohostSeat -> LiveMediaRoute.VIEWER_COHOST
    else -> LiveMediaRoute.VIEWER_HLS
}

internal fun liveKitPublishesHostCamera(route: LiveMediaRoute): Boolean = route == LiveMediaRoute.HOST_LIVEKIT

/** 判断直播播放错误是否应自动重连恢复；401/403 属于鉴权或试看结束，严禁自动重试。 */
internal fun shouldAutoRecoverSrsError(errorCode: Int, httpStatusCode: Int?): Boolean {
    if (httpStatusCode == 401 || httpStatusCode == 403) return false
    return when (errorCode) {
        PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW,
        PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
        PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
        PlaybackException.ERROR_CODE_IO_UNSPECIFIED,
        PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS,
        PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND,
        PlaybackException.ERROR_CODE_PARSING_CONTAINER_MALFORMED,
        PlaybackException.ERROR_CODE_PARSING_MANIFEST_MALFORMED -> true
        else -> false
    }
}

/** 根据连续重连次数计算平滑退避时长（毫秒），避免掉出切片窗口后长时间黑屏。 */
internal fun srsRecoveryDelayMs(errorCode: Int, attempt: Int): Long {
    if (errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) return 0L
    return when (attempt.coerceAtLeast(1)) {
        1 -> 800L
        2 -> 1_500L
        else -> 2_500L
    }
}

internal fun srsPlaybackStatus(errorCode: Int?, playbackState: Int): String = when {
    errorCode == PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS ||
        errorCode == PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND ->
        "直播间暂无画面，请确认主播已开播后重试"
    errorCode != null -> "直播画面暂时无法播放，请退出后重试"
    playbackState == Player.STATE_READY -> "已加入直播间"
    playbackState == Player.STATE_ENDED -> "直播已结束或暂无画面"
    playbackState == Player.STATE_BUFFERING -> "正在缓冲直播画面"
    else -> "正在连接直播"
}

@Composable
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal fun SrsPlaybackView(url: String, token: String, onStatus: (String) -> Unit, modifier: Modifier = Modifier) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    val onStatusState by rememberUpdatedState(onStatus)
    val player = remember(url, token) {
        val http = DefaultHttpDataSource.Factory()
            .setDefaultRequestProperties(mapOf("Authorization" to "Bearer $token"))
            .setAllowCrossProtocolRedirects(false)
            .setConnectTimeoutMs(8_000)
            .setReadTimeoutMs(10_000)
        val hlsSourceFactory = HlsMediaSource.Factory(http)
            .setAllowChunklessPreparation(true)
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                SRS_LIVE_MIN_BUFFER_MS,
                SRS_LIVE_MAX_BUFFER_MS,
                SRS_LIVE_PLAYBACK_BUFFER_MS,
                SRS_LIVE_REBUFFER_MS,
            )
            .setPrioritizeTimeOverSizeThresholds(true)
            .build()
        val liveMediaItem = MediaItem.Builder()
            .setUri(url)
            .setLiveConfiguration(
                MediaItem.LiveConfiguration.Builder()
                    .setTargetOffsetMs(SRS_LIVE_TARGET_OFFSET_MS)
                    .setMinOffsetMs(SRS_LIVE_MIN_OFFSET_MS)
                    .setMaxOffsetMs(SRS_LIVE_MAX_OFFSET_MS)
                    .setMinPlaybackSpeed(0.97f)
                    .setMaxPlaybackSpeed(1.04f)
                    .build(),
            )
            .build()
        ExoPlayer.Builder(context.applicationContext)
            .setMediaSourceFactory(hlsSourceFactory)
            .setLoadControl(loadControl)
            .build()
            .apply {
                setMediaItem(liveMediaItem)
                playWhenReady = true
                prepare()
            }
    }
    DisposableEffect(player) {
        var retryJob: Job? = null
        var bufferingWatchdog: Job? = null
        var recoveryAttempts = 0

        fun recoverLiveEdge(delayMs: Long) {
            retryJob?.cancel()
            retryJob = scope.launch {
                if (delayMs > 0L) delay(delayMs)
                player.seekToDefaultPosition()
                player.prepare()
                player.playWhenReady = true
            }
        }

        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (player.playerError != null) return
                if (playbackState == Player.STATE_READY) {
                    recoveryAttempts = 0
                    retryJob?.cancel()
                    bufferingWatchdog?.cancel()
                } else if (playbackState == Player.STATE_BUFFERING) {
                    // 若在缓冲态卡死超过 8 秒，主动跳回直播最新边缘，避免死等过期分片
                    bufferingWatchdog?.cancel()
                    bufferingWatchdog = scope.launch {
                        delay(8_000L)
                        if (player.playbackState == Player.STATE_BUFFERING && player.playerError == null) {
                            onStatusState("网络波动，正在恢复直播画面")
                            recoverLiveEdge(0L)
                        }
                    }
                } else {
                    bufferingWatchdog?.cancel()
                }
                onStatusState(srsPlaybackStatus(null, playbackState))
            }

            override fun onPlayerError(error: PlaybackException) {
                bufferingWatchdog?.cancel()
                val httpStatus = (error.cause as? HttpDataSource.InvalidResponseCodeException)?.responseCode
                if (shouldAutoRecoverSrsError(error.errorCode, httpStatus) && recoveryAttempts < 8) {
                    recoveryAttempts++
                    val waitMs = srsRecoveryDelayMs(error.errorCode, recoveryAttempts)
                    onStatusState(if (httpStatus == 404) "正在等待主播画面…" else "网络波动，正在恢复直播画面")
                    recoverLiveEdge(waitMs)
                    return
                }
                onStatusState(srsPlaybackStatus(error.errorCode, player.playbackState))
            }
        }
        player.addListener(listener)
        onStatusState(srsPlaybackStatus(player.playerError?.errorCode, player.playbackState))
        onDispose {
            retryJob?.cancel()
            bufferingWatchdog?.cancel()
            player.removeListener(listener)
            player.release()
        }
    }
    AndroidView(
        factory = { viewContext ->
            PlayerView(viewContext).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                useController = false
                resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                setShutterBackgroundColor(android.graphics.Color.BLACK)
                this.player = player
                keepScreenOn = true
            }
        },
        update = { view -> if (view.player !== player) view.player = player },
        onRelease = { view -> view.player = null },
        modifier = modifier,
    )
}
