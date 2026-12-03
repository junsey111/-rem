package cn.liveroom.app

import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test

/** 验证域名切换、/backend 路径剥离及服务端地址优先覆写逻辑。 */
class EndpointRoutingTest {
    @Test fun socketIoOriginStripsBackendPathAndKeepsPort() {
        // 剥离 /backend 路径，避免被 Socket.IO 当作 namespace
        assertEquals("http://xianchang.online", resolveSocketIoOrigin("http://xianchang.online/backend"))
        assertEquals("https://xianchang.online", resolveSocketIoOrigin("https://xianchang.online/backend/"))
        assertEquals("http://10.0.2.2:4300", resolveSocketIoOrigin("http://10.0.2.2:4300/backend"))
        try {
            resolveSocketIoOrigin("ws://xianchang.online/backend")
            fail("非法 Socket.IO 协议未被拦截")
        } catch (_: IllegalArgumentException) { }
        try {
            resolveSocketIoOrigin("http:///backend")
            fail("缺少主机名的 Socket.IO 地址未被拦截")
        } catch (_: IllegalArgumentException) { }
    }

    @Test fun configuredServiceUrlOverridesLegacyServerUrl() {
        // 优先使用 APK 构建期端点，防止后端下发旧 IP 或内网地址
        assertEquals(
            "ws://xianchang.online/livekit",
            resolveConfiguredServiceUrl("ws://101.36.111.139/livekit", "ws://xianchang.online/livekit"),
        )
        assertEquals(
            "http://xianchang.online/im-api",
            resolveConfiguredServiceUrl("http://openim:10002", "http://xianchang.online/im-api"),
        )
        // 构建配置为空时回退服务端返回地址
        assertEquals(
            "ws://192.168.1.10:7880",
            resolveConfiguredServiceUrl("ws://192.168.1.10:7880", " "),
        )
    }

    @Test fun xianchangMediaUrlsMatchHttpHttpsAndRtmp() {
        // 校验新域名下的 HLS 拉流与 RTMP 推流拼接结果
        assertEquals("http://xianchang.online/live/123.m3u8", srsPlaybackUrl("http://xianchang.online", "123"))
        assertEquals("https://xianchang.online/live/123.m3u8", srsPlaybackUrl("https://xianchang.online", "123"))
        assertEquals("rtmp://xianchang.online:1935/live/123", srsIngestUrl("rtmp://xianchang.online:1935", "123"))
    }
}
