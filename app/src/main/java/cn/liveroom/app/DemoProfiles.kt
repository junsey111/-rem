package cn.liveroom.app

import android.content.Context

/** 本地演示主播基础资料，用于在未预设服务端演示账号时支撑直播间与私信演示闭环。 */
internal data class DemoProfile(
    val publicId: Long,
    val name: String,
    val poster: Int,
    val title: String = "",
    val welcome: String = "",
)
internal val demoProfiles = listOf(
    DemoProfile(651287, "小橙", R.drawable.qumi_demo_live_51287, "晚间聊天", "晚上好，来聊聊天吧"),
    DemoProfile(648036, "阿宁", R.drawable.qumi_demo_live_48036, "心动点歌", "想听什么歌？告诉我"),
    DemoProfile(647971, "小夏", R.drawable.qumi_demo_live_47971, "一起听歌", "欢迎来到我的直播间"),
    DemoProfile(641181, "小伊", R.drawable.qumi_demo_live_41181, "舞台时刻", "今天一起分享好心情"),
)
internal fun demoLiveIndex(user: PublicUser): Int? = demoProfiles.indexOfFirst {
    it.publicId == user.publicId && user.description?.startsWith("【演示账号】") == true
}.takeIf { it >= 0 }
internal fun cacheDemoProfile(context: Context, user: PublicUser) {
    if (demoProfiles.none { it.publicId == user.publicId } || user.description?.startsWith("【演示账号】") != true) return
    context.getSharedPreferences("demo_profiles", Context.MODE_PRIVATE).edit()
        .putLong(user.id.toString(), user.publicId).apply()
}
/** 根据缓存 publicId 或离线演示标识（demo_<publicId>）解析演示主播，不影响真实用户 ID。 */
internal fun demoProfileByIdentifier(id: String, cachedPublicId: Long = 0L): DemoProfile? {
    return demoProfiles.firstOrNull { it.publicId == cachedPublicId }
        ?: id.takeIf { it.startsWith("demo_") }?.removePrefix("demo_")?.toLongOrNull()
            ?.let { fallbackId -> demoProfiles.firstOrNull { it.publicId == fallbackId } }
}

/** 服务端未挂载 /demo-media/ 静态路由时，为演示头像路径提供内置高清封面回退。 */
internal fun demoFallbackPoster(avatar: String?): Int {
    return demoProfiles.firstOrNull {
        "/demo-media/${it.publicId.toString().takeLast(5)}.jpg" == avatar
    }?.poster ?: R.drawable.qumi_mine_avatar
}

/** 根据缓存的用户 ID 或离线演示前缀标识（demo_<publicId>）查找对应演示主播。 */
internal fun demoProfileForUser(context: Context, id: String): DemoProfile? {
    val publicId = context.getSharedPreferences("demo_profiles", Context.MODE_PRIVATE).getLong(id, 0)
    return demoProfileByIdentifier(id, publicId)
}
