package cn.liveroom.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GiftEffectTest {
    private val request = "11111111-1111-4111-8111-111111111111"
    private val md5 = "0123456789abcdef0123456789abcdef"

    private fun yyeva(
        url: String = "https://cdn.example/castle.mp4",
        mode: String = "2",
        checksum: String = md5,
        type: String = EFFECT_YYEVA,
    ) = giftFromCatalogFields("CASTLE", "Castle", 999, 999, type, url, mode, checksum, "https://cdn.example/castle.png")

    @Test fun catalogFieldsKeepLowercaseContractAndDefaultToNone() {
        val bare = giftFromCatalogFields("ROSE", "Rose", 1, 1)
        assertEquals(EFFECT_NONE, bare.effectType)
        assertEquals("", bare.effectUrl)
        assertEquals("", bare.effectVideoMode)
        assertEquals("", bare.effectMd5)
        assertEquals("", bare.iconUrl)

        val gift = yyeva()
        assertEquals(EFFECT_YYEVA, gift.effectType)
        assertEquals("2", gift.effectVideoMode)
        assertEquals(md5, gift.effectMd5)
        assertEquals(EFFECT_NONE, giftFromCatalogFields("X", "X", 1, 1, "YYEVA").effectType)
        assertEquals(EFFECT_NONE, giftFromCatalogFields("X", "X", 1, 1, "vap").effectType)
        assertEquals(EFFECT_SVGA, giftFromCatalogFields("X", "X", 1, 1, "svga").effectType)
        assertEquals(EFFECT_LOTTIE, giftFromCatalogFields("X", "X", 1, 1, "lottie").effectType)
    }

    @Test fun onlyAcceptedOrBroadcastYyevaMp4EntersTheFullscreenQueue() {
        val gift = yyeva()
        assertTrue(admitFullscreen(gift, request, GiftEffectTrigger.OUTBOX_SAVED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(gift, request, GiftEffectTrigger.REJECTED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(gift, request, GiftEffectTrigger.UNCONFIRMED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(yyeva(type = EFFECT_LOTTIE), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(yyeva(type = EFFECT_SVGA), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(yyeva(type = EFFECT_NONE, url = ""), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(yyeva(url = ""), request, GiftEffectTrigger.ROOM_BROADCAST) is FullscreenAdmit.Skip)
        assertTrue(admitFullscreen(yyeva(url = "https://cdn.example/castle.json"), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Broken)
        assertTrue(admitFullscreen(yyeva(mode = "sideways"), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Broken)
        assertTrue(admitFullscreen(yyeva(checksum = "not-a-checksum"), request, GiftEffectTrigger.ACCEPTED) is FullscreenAdmit.Broken)

        val ready = admitFullscreen(gift, request, GiftEffectTrigger.ACCEPTED) as FullscreenAdmit.Ready
        assertEquals(request, ready.play.requestId)
        assertEquals(2, ready.play.videoMode)
        assertEquals(md5, ready.play.md5)
        assertNull(parseEffectVideoMode(""))
        assertEquals(1, parseEffectVideoMode("1"))
    }

    @Test fun fullscreenQueueIsSerialAndDoesNotReplayARequest() {
        val queue = GiftEffectQueue()
        val first = play(request)
        val second = play("22222222-2222-4222-8222-222222222222")
        assertEquals(GiftEffectOffer.STARTED, queue.offer(first))
        assertEquals(GiftEffectOffer.QUEUED, queue.offer(second))
        assertEquals(GiftEffectOffer.IGNORED, queue.offer(first))
        assertEquals(second, queue.finish(first.requestId))
        assertNull(queue.finish(first.requestId))
        assertNull(queue.finish(second.requestId))
        queue.clearActive()
        assertEquals(GiftEffectOffer.IGNORED, queue.offer(second))
    }

    @Test fun effectFileMustBeAnMp4AndMatchMd5WhenProvided() {
        val good = File.createTempFile("gift-effect", ".mp4")
        val bad = File.createTempFile("gift-effect", ".txt")
        try {
            good.writeBytes(byteArrayOf(0, 0, 0, 0x18, 'f'.code.toByte(), 't'.code.toByte(), 'y'.code.toByte(), 'p'.code.toByte(), 0, 0, 0, 0))
            bad.writeBytes("not a video".toByteArray())
            assertTrue(giftEffectFileUsable(good, ""))
            assertFalse(giftEffectFileUsable(bad, ""))
            assertFalse(giftEffectFileUsable(good, md5))
            assertTrue(looksLikeMp4(good.readBytes().copyOf(12)))
        } finally {
            good.delete()
            bad.delete()
        }
    }

    @Test fun catalogGiftArtworkMapsEachKnownIdWithoutEmojiFallbackCollision() {
        val expected = mapOf(
            "COFFEE" to R.drawable.gift_coffee,
            "CLOUD" to R.drawable.gift_cloud,
            "DONUT" to R.drawable.gift_doughnut,
            "PERFUME" to R.drawable.gift_perfume,
            "DRUM" to R.drawable.gift_drum,
            "LION" to R.drawable.gift_lion,
            "GG" to R.drawable.gift_gg,
            "ROSE" to R.drawable.gift_rose,
            "PANDA" to R.drawable.gift_panda,
            "ROCKET" to R.drawable.gift_rocket,
            "RING" to R.drawable.gift_ring,
            "HEART" to R.drawable.gift_sparkling_heart,
            "CROWN" to R.drawable.gift_crown,
            "CASTLE" to R.drawable.gift_castle,
            "GEM" to R.drawable.gift_gem_stone,
            "FIREWORK" to R.drawable.gift_fireworks,
            "CAKE" to R.drawable.gift_birthday_cake,
            "AIRPLANE" to R.drawable.gift_airplane,
            "BOUQUET" to R.drawable.gift_bouquet,
        )
        expected.forEach { (id, drawable) ->
            assertEquals("礼物 ID=$id 应映射到指定高精素材", drawable, giftArt(giftFromCatalogFields(id, id, 10, 10)))
        }
        // 包含 gg 子串但不等于 GG 的礼物不应误判为 GG 奖杯
        assertEquals(R.drawable.gift_bouquet, giftArt(giftFromCatalogFields("EGG", "金蛋", 10, 10)))
        assertEquals(R.drawable.gift_airplane, giftArt(giftFromCatalogFields("CUSTOM_JET", "私人飞机", 3999, 3999)))
        assertEquals(expected.size, expected.values.toSet().size)
    }

    @Test fun rocketIsMostExpensiveAndAirplaneIsSecondAcrossDemoAndMergedCatalogs() {
        val sortedDemo = demoGiftCatalog.sortedByDescending { it.coinPrice }
        assertEquals("ROCKET", sortedDemo[0].id)
        assertEquals("AIRPLANE", sortedDemo[1].id)
        assertTrue(sortedDemo[0].coinPrice > sortedDemo[1].coinPrice)

        // 模拟服务端当前仅返回到 LION(1999) 的情况：演示目录补齐飞机与火箭，且保持火箭最贵、飞机其次
        val serverPartial = listOf(
            giftFromCatalogFields("ROSE", "Rose", 1, 1, category = "recommend"),
            giftFromCatalogFields("LION", "Lion", 1999, 1999, category = "premium"),
        )
        val merged = mergeDemoGiftCatalog(serverPartial).sortedByDescending { it.coinPrice }
        assertEquals(4, merged.size)
        assertEquals("ROCKET", merged[0].id)
        assertEquals("AIRPLANE", merged[1].id)
        assertTrue(merged[0].coinPrice > merged[1].coinPrice)
        assertTrue(merged[1].coinPrice > 1999)

        // 服务端已包含飞机与火箭时直接沿用服务端配置，不重复追加
        val serverFull = serverPartial + listOf(
            giftFromCatalogFields("AIRPLANE", "Airplane", 3999, 3999, category = "premium"),
            giftFromCatalogFields("ROCKET", "Rocket", 5999, 5999, category = "premium"),
        )
        val mergedFull = mergeDemoGiftCatalog(serverFull)
        assertEquals(4, mergedFull.size)
        assertEquals("ROCKET", mergedFull.last().id)
        assertEquals("AIRPLANE", mergedFull[mergedFull.size - 2].id)
    }

    @Test fun catalogAndNamedGiftsResolveDistinctDouyinChoreographies() {
        // 1. 演示礼物目录全部 12 项应各自拥有独立的抖音风动效编排，避免千篇一律
        val demoChoreos = demoGiftCatalog.map { it.id to resolveGiftChoreography(it).choreography }
        assertEquals(demoGiftCatalog.size, demoChoreos.map { it.second }.toSet().size)

        // 2. 服务端 /revenue/gifts 目录全部 12 项同样应各自拥有独立编排
        val serverGifts = listOf(
            giftFromCatalogFields("ROSE", "红玫瑰", 1, 1),
            giftFromCatalogFields("HEART", "心动比心", 10, 10),
            giftFromCatalogFields("GG", "GG 应援", 10, 10),
            giftFromCatalogFields("DONUT", "甜蜜甜甜圈", 30, 30),
            giftFromCatalogFields("COFFEE", "醇香咖啡", 50, 50),
            giftFromCatalogFields("CLOUD", "七彩祥云", 99, 99),
            giftFromCatalogFields("PERFUME", "梦幻香水", 199, 199),
            giftFromCatalogFields("RING", "永恒钻戒", 520, 520),
            giftFromCatalogFields("FIREWORK", "漫天烟花", 888, 888),
            giftFromCatalogFields("DRUM", "胜利战鼓", 999, 999),
            giftFromCatalogFields("CASTLE", "梦幻城堡", 2888, 2888),
            giftFromCatalogFields("LION", "王者金狮", 5200, 5200),
        )
        assertEquals(serverGifts.size, serverGifts.map { resolveGiftChoreography(it).choreography }.toSet().size)

        // 3. 中文名称关键词准确路由（含容易与“爱心”冲突的爱心火箭/钻戒/熊猫）
        val expectedByChineseName = mapOf(
            "玫瑰" to GiftChoreography.ROSE_PETAL_STORM,
            "鲜花" to GiftChoreography.ROSE_PETAL_STORM,
            "爱心泡泡" to GiftChoreography.HEART_BUBBLE_POP,
            "爱心熊猫" to GiftChoreography.PANDA_BOUNCE,
            "爱心火箭" to GiftChoreography.ROCKET_LAUNCH,
            "爱心钻戒" to GiftChoreography.DIAMOND_PROPOSAL,
            "璀璨皇冠" to GiftChoreography.ROYAL_CROWN,
            "梦幻城堡" to GiftChoreography.DREAM_CASTLE,
            "海洋之心" to GiftChoreography.OCEAN_HEART,
            "星光烟火" to GiftChoreography.GALA_FIREWORKS,
            "烟花" to GiftChoreography.GALA_FIREWORKS,
            "生日派对" to GiftChoreography.BIRTHDAY_PARTY,
            "浪漫告白" to GiftChoreography.LOVE_JET,
            "桃花运" to GiftChoreography.PEACH_BLOSSOM_WHIRL,
            "星星" to GiftChoreography.CYBER_GG_NEON,
            "王者雄狮" to GiftChoreography.GOLDEN_LION_ROAR,
            "胜利战鼓" to GiftChoreography.BATTLE_DRUM_BEAT,
            "星梦香水" to GiftChoreography.PERFUME_MIST,
            "醇香咖啡" to GiftChoreography.AROMA_COFFEE,
            "彩虹甜甜圈" to GiftChoreography.SWEET_DONUT,
            "七彩祥云" to GiftChoreography.RAINBOW_CLOUD,
        )
        expectedByChineseName.forEach { (name, expectedChoreo) ->
            val gift = giftFromCatalogFields("CUSTOM_$name", name, 99, 99)
            assertEquals("礼物名称“$name”应匹配专属编排", expectedChoreo, resolveGiftChoreography(gift).choreography)
        }

        // 4. 不同编排在舞台轨迹与主题粒子形态上确实产生差异化表现（火箭由底部发射台点火升空，战鼓锚定中央震动）
        val rocketPadPose = computeStageArtworkPose(resolveGiftChoreography(giftFromCatalogFields("ROCKET", "爱心火箭", 520, 520)), 0.15f, 0.5f, 1f, 1f)
        val rocketFlyPose = computeStageArtworkPose(resolveGiftChoreography(giftFromCatalogFields("ROCKET", "爱心火箭", 520, 520)), 0.68f, 2.5f, 1f, 1f)
        val drumPose = computeStageArtworkPose(resolveGiftChoreography(giftFromCatalogFields("DRUM", "胜利战鼓", 999, 999)), 0.68f, 2.5f, 1f, 1f)
        assertFalse(rocketFlyPose.showPedestal)
        assertTrue(drumPose.showPedestal)
        assertTrue(rocketPadPose.offsetYDp > 100f)
        assertTrue(rocketFlyPose.offsetYDp < -150f)
        assertTrue(rocketFlyPose.offsetYDp < drumPose.offsetYDp)

        val roseParticles = buildThemedGiftParticles(7, resolveGiftChoreography(giftFromCatalogFields("ROSE", "玫瑰", 1, 1)))
        val pandaParticles = buildThemedGiftParticles(7, resolveGiftChoreography(giftFromCatalogFields("PANDA", "爱心熊猫", 99, 99)))
        assertTrue(roseParticles.any { it.kind == GiftParticleKind.ROSE_PETAL })
        assertTrue(pandaParticles.any { it.kind == GiftParticleKind.BAMBOO_LEAF })
    }

    @Test fun everyGiftChoreographyMapsToBundledYyevaAsset() {
        val specs = GiftChoreography.entries.map { bundledYyevaAssetSpec(it) }
        assertEquals(19, specs.size)
        assertEquals(specs.size, specs.map { it.first }.toSet().size)
        assertTrue(specs.all { (name, duration) -> name.endsWith(".mp4") && duration in 3000..4500 })
    }

    private fun play(id: String) = (admitFullscreen(yyeva(checksum = ""), id, GiftEffectTrigger.ACCEPTED) as FullscreenAdmit.Ready).play
}
