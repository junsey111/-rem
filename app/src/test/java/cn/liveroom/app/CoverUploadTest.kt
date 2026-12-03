package cn.liveroom.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Test

class CoverUploadTest {
    @Test
    fun parsesValidCoverUploadJson() {
        val raw = """{"code":200,"data":{"cover_path":"/live/covers/12","bytes":45210}}"""
        assertEquals("/live/covers/12", LivePlatformApi.parseCoverUploadResponse(200, raw))
    }

    @Test
    fun mapsNginxHtml413WithoutThrowingJsonException() {
        val html = "<html>\r\n<head><title>413 Request Entity Too Large</title></head><body>nginx</body></html>"
        val ex = assertThrows(PlatformHttpException::class.java) {
            LivePlatformApi.parseCoverUploadResponse(413, html)
        }
        assertEquals(413, ex.statusCode)
        assertFalse(ex.message.orEmpty().contains("JSONObject"))
        assertEquals("文件体积超过服务器限制，请换一个小一点的文件重试", ex.message)
    }

    @Test
    fun mapsNginxHtml502And404ToReadableErrors() {
        val html502 = "<html><head><title>502 Bad Gateway</title></head></html>"
        val ex502 = assertThrows(PlatformHttpException::class.java) {
            LivePlatformApi.parseCoverUploadResponse(502, html502)
        }
        assertEquals(502, ex502.statusCode)
        assertEquals("服务器暂时不可用（HTTP 502），请稍后重试", ex502.message)

        val html404 = "<html><head><title>404 Not Found</title></head></html>"
        val ex404 = assertThrows(PlatformHttpException::class.java) {
            LivePlatformApi.parseCoverUploadResponse(404, html404)
        }
        assertEquals(404, ex404.statusCode)
        assertEquals("上传接口不存在，请确认服务端已更新", ex404.message)
    }

    @Test
    fun preservesServerJsonErrorMessage() {
        val json = """{"code":400,"errorCode":400,"message":"图片无效，仅支持静态 JPEG、PNG、WebP"}"""
        val ex = assertThrows(PlatformHttpException::class.java) {
            LivePlatformApi.parseCoverUploadResponse(400, json)
        }
        assertEquals(400, ex.statusCode)
        assertEquals("图片无效，仅支持静态 JPEG、PNG、WebP", ex.message)
    }

    @Test
    fun rejectsHtmlOn200StatusCleanly() {
        val html200 = "<html><body>Portal Login</body></html>"
        val ex = assertThrows(IllegalStateException::class.java) {
            LivePlatformApi.parseCoverUploadResponse(200, html200)
        }
        assertFalse(ex.message.orEmpty().contains("JSONObject"))
        assertEquals("封面上传服务返回了非 JSON 页面，请检查服务地址或代理设置", ex.message)
    }
}
