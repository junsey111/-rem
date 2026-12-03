package cn.liveroom.app

import androidx.media3.common.PlaybackException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SrsPlaybackTest {
    @Test fun playlistUsesPlaybackOriginAppLiveAndSessionId() {
        assertEquals(
            "http://10.0.2.2:8088/live/11.m3u8",
            srsPlaybackUrl("http://10.0.2.2:8088/", "11"),
        )
        assertEquals(
            "https://media.example:18088/live/9001.m3u8",
            srsPlaybackUrl("https://media.example:18088", "9001"),
        )
        assertEquals(
            "http://101.36.111.139/live/9001.m3u8",
            srsPlaybackUrl("http://101.36.111.139", "9001"),
        )
    }

    @Test fun missingOrNonHttpOriginDoesNotInventAUrl() {
        assertNull(srsPlaybackUrl("", "11"))
        assertNull(srsPlaybackUrl("   ", "11"))
        assertNull(srsPlaybackUrl("rtmp://10.0.2.2/live", "11"))
        assertNull(srsPlaybackUrl("http://", "11"))
    }

    @Test fun roomIdMustMatchDirectoryIdentity() {
        assertNull(srsPlaybackUrl("http://10.0.2.2:8088", "0"))
        assertNull(srsPlaybackUrl("http://10.0.2.2:8088", "../11"))
        assertNull(srsPlaybackUrl("http://10.0.2.2:8088", "11.m3u8"))
        assertNull(srsPlaybackUrl("http://10.0.2.2:8088", ""))
    }

    @Test fun ordinaryViewerUsesSrsAndInteractivePathsStayOnLiveKit() {
        assertEquals(true, viewerUsesSrsPlayback(isHost = false, matchId = null, cohostMode = null))
        assertEquals(false, viewerUsesSrsPlayback(isHost = true, matchId = null, cohostMode = null))
        assertEquals(false, viewerUsesSrsPlayback(isHost = false, matchId = 8L, cohostMode = null))
        assertEquals(false, viewerUsesSrsPlayback(isHost = false, matchId = null, cohostMode = "VIDEO"))
        assertEquals(false, viewerUsesSrsPlayback(isHost = false, matchId = null, cohostMode = "AUDIO"))
    }

    @Test fun ordinaryHostDoesNotLiveKitPublishTheCamera() {
        val ordinary = liveMediaRoute(true, isHost = true, matchId = null, viewerCohostKnown = false, viewerCohostMode = null, hostCohostSeat = false)
        assertEquals(LiveMediaRoute.HOST_RTMP, ordinary)
        assertEquals(false, liveKitPublishesHostCamera(ordinary))
        assertEquals(LiveMediaRoute.HOST_LIVEKIT, liveMediaRoute(true, true, 8L, false, null, false))
        assertEquals(true, liveKitPublishesHostCamera(LiveMediaRoute.HOST_LIVEKIT))
        assertEquals(LiveMediaRoute.HOST_LIVEKIT, liveMediaRoute(true, true, null, false, null, hostCohostSeat = true))
        assertEquals(LiveMediaRoute.VIEWER_HLS, liveMediaRoute(true, false, null, viewerCohostKnown = true, viewerCohostMode = null, hostCohostSeat = false))
        assertEquals(LiveMediaRoute.VIEWER_PK, liveMediaRoute(true, false, 8L, true, "VIDEO", false))
        assertEquals(LiveMediaRoute.VIEWER_COHOST, liveMediaRoute(true, false, null, true, "AUDIO", false))
        assertEquals(LiveMediaRoute.PENDING, liveMediaRoute(true, false, null, viewerCohostKnown = false, viewerCohostMode = null, hostCohostSeat = false))
    }

    @Test fun liveHlsBufferAndRecoveryPreventDeadlockWhileRespectingAuthStops() {
        // 起播与二次缓冲必须明显小于 6 秒旧窗口，避免网络波动后缓冲死锁
        assertTrue(SRS_LIVE_PLAYBACK_BUFFER_MS in 500..1_500)
        assertTrue(SRS_LIVE_REBUFFER_MS in 1_000..2_000)
        assertTrue(SRS_LIVE_MIN_BUFFER_MS >= SRS_LIVE_REBUFFER_MS)
        assertTrue(SRS_LIVE_MAX_BUFFER_MS >= SRS_LIVE_MIN_BUFFER_MS)
        assertEquals(1, SRS_PUBLISH_IFRAME_INTERVAL)

        // 掉出直播窗口或瞬时网络/404 应自动重连，401/403 鉴权与试看限制绝不自动重试
        assertTrue(shouldAutoRecoverSrsError(PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW, null))
        assertEquals(0L, srsRecoveryDelayMs(PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW, 1))
        assertTrue(shouldAutoRecoverSrsError(PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS, 404))
        assertTrue(shouldAutoRecoverSrsError(PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT, null))
        assertFalse(shouldAutoRecoverSrsError(PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS, 401))
        assertFalse(shouldAutoRecoverSrsError(PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS, 403))
    }
}
