package cn.liveroom.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** 验证未预设服务端演示账号时，本地演示资料与头像回退逻辑不会拦截真实用户。 */
class DemoProfilesTest {
    @Test
    fun offlineDemoPrefixResolvesHostWithoutHijackingRealUsers() {
        assertEquals("小橙", demoProfileByIdentifier("demo_651287")?.name)
        assertEquals("阿宁", demoProfileByIdentifier("9", cachedPublicId = 648036L)?.name)
        assertNull(demoProfileByIdentifier("9", cachedPublicId = 0L))
        assertNull(demoProfileByIdentifier("demo_999999"))
    }

    @Test
    fun demoMediaPathFallsBackToBundledPoster() {
        assertEquals(R.drawable.qumi_demo_live_51287, demoFallbackPoster("/demo-media/51287.jpg"))
        assertEquals(R.drawable.qumi_mine_avatar, demoFallbackPoster("/uploads/real-user.jpg"))
        assertEquals(R.drawable.qumi_mine_avatar, demoFallbackPoster(null))
    }
}
