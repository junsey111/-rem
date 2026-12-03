package cn.liveroom.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

private val giftAccent = Color(0xFFAB8AF6)
private val giftMuted = Color(0xFF9795A6)
private val giftGold = Color(0xFFF1CF84)

internal enum class GiftPickerAppearance { Live, DirectMessage }

/** 演示环境默认礼物列表（按金币从低到高排列：星舰火箭最贵 5999，私人飞机其次 3999）。 */
internal val demoGiftCatalog = listOf(
    Gift("ROSE", "玫瑰", 1, 0, category = "recommend"),
    Gift("PANDA", "爱心熊猫", 33, 0, category = "recommend"),
    Gift("HEART", "爱心泡泡", 52, 0, category = "heart"),
    Gift("FIREWORK", "星光烟火", 399, 0, category = "party"),
    Gift("BOUQUET", "桃花运", 520, 0, category = "heart"),
    Gift("CAKE", "生日派对", 888, 0, category = "party"),
    Gift("RING", "爱心钻戒", 1314, 0, category = "party"),
    Gift("CROWN", "璀璨皇冠", 1888, 0, category = "recommend"),
    Gift("CASTLE", "梦幻城堡", 1999, 0, category = "premium"),
    Gift("GEM", "海洋之心", 2599, 0, category = "premium"),
    Gift("AIRPLANE", "私人飞机", 3999, 0, category = "premium"),
    Gift("ROCKET", "星舰火箭", 5999, 0, category = "premium"),
)

/** 演示房间合并服务端与内置旗舰礼物：若线上目录暂未录入飞机/火箭，自动补齐并保证火箭最贵、飞机其次。 */
internal fun mergeDemoGiftCatalog(remoteGifts: List<Gift>): List<Gift> {
    if (remoteGifts.isEmpty()) return demoGiftCatalog
    val hasAirplane = remoteGifts.any { it.id.equals("AIRPLANE", ignoreCase = true) }
    val hasRocket = remoteGifts.any { it.id.equals("ROCKET", ignoreCase = true) }
    if (hasAirplane && hasRocket) return remoteGifts.sortedBy { it.coinPrice }
    val baseMax = remoteGifts
        .filterNot { it.id.equals("AIRPLANE", ignoreCase = true) || it.id.equals("ROCKET", ignoreCase = true) }
        .maxOfOrNull { it.coinPrice } ?: 1999
    val airplaneGift = remoteGifts.firstOrNull { it.id.equals("AIRPLANE", ignoreCase = true) }
        ?: Gift("AIRPLANE", "Airplane", maxOf(3999, baseMax + 1000), 0, category = "premium")
    val rocketPrice = maxOf(5999, airplaneGift.coinPrice + 2000)
    val extras = buildList {
        if (!hasAirplane) add(airplaneGift)
        if (!hasRocket) add(Gift("ROCKET", "Rocket", rocketPrice, 0, category = "premium"))
    }
    return (remoteGifts + extras).sortedBy { it.coinPrice }
}

/** 根据礼物 ID 与名称匹配高精本地 3D 礼物素材；未命中时回落至捧花图标。 */
internal fun giftArt(gift: Gift): Int {
    val id = gift.id.trim().lowercase()
    val name = gift.name.trim().lowercase()
    val key = "$id $name"
    return when {
        id == "coffee" -> R.drawable.gift_coffee
        id == "cloud" -> R.drawable.gift_cloud
        id == "donut" -> R.drawable.gift_doughnut
        id == "perfume" -> R.drawable.gift_perfume
        id == "drum" -> R.drawable.gift_drum
        id == "lion" -> R.drawable.gift_lion
        id == "gg" || name == "gg" || key.split(' ', '-', '_').any { it == "gg" } -> R.drawable.gift_gg
        "rose" in key || "玫瑰" in key -> R.drawable.gift_rose
        "panda" in key || "熊猫" in key -> R.drawable.gift_panda
        "rocket" in key || "火箭" in key -> R.drawable.gift_rocket
        "ring" in key || "钻戒" in key -> R.drawable.gift_ring
        "heart" in key || "爱心" in key -> R.drawable.gift_sparkling_heart
        "crown" in key || "皇冠" in key -> R.drawable.gift_crown
        "castle" in key || "城堡" in key -> R.drawable.gift_castle
        "gem" in key || "钻石" in key || "海洋" in key -> R.drawable.gift_gem_stone
        "firework" in key || "烟火" in key -> R.drawable.gift_fireworks
        "cake" in key || "生日" in key -> R.drawable.gift_birthday_cake
        "airplane" in key || "告白" in key || "飞机" in key -> R.drawable.gift_airplane
        "bouquet" in key || "桃花" in key -> R.drawable.gift_bouquet
        "donut" in key -> R.drawable.gift_doughnut
        "coffee" in key -> R.drawable.gift_coffee
        "cloud" in key -> R.drawable.gift_cloud
        "perfume" in key -> R.drawable.gift_perfume
        "drum" in key -> R.drawable.gift_drum
        "lion" in key -> R.drawable.gift_lion
        else -> R.drawable.gift_bouquet
    }
}

@Composable
@Suppress("ProduceStateDoesNotAssignValue") // The producer explicitly assigns value; Compose lint misses the Kotlin setter.
internal fun GiftArtwork(gift: Gift, modifier: Modifier = Modifier, contentDescription: String? = null) {
    val bitmap by produceState<Bitmap?>(null, gift.iconUrl) {
        value = withContext(Dispatchers.IO) {
            runCatching {
                val raw = gift.iconUrl.trim()
                val address = if (raw.matches(Regex("^/gift-icons/[A-Za-z0-9_-]{1,32}(\\?v=[0-9]+)?$"))) {
                    BuildConfig.BILLD_API_URL.trimEnd('/') + raw
                } else {
                    val uri = URI(raw)
                    if (raw.length > 512 || uri.scheme !in setOf("https", "http") || uri.host.isNullOrBlank() || uri.userInfo != null) return@runCatching null
                    raw
                }
                val connection = URL(address).openConnection() as HttpURLConnection
                try {
                    connection.connectTimeout = 5_000
                    connection.readTimeout = 5_000
                    connection.instanceFollowRedirects = false
                    if (connection.responseCode != 200 || connection.contentLengthLong > 2 * 1024 * 1024) return@runCatching null
                    val bytes = connection.inputStream.use { it.readBytesLimited(2 * 1024 * 1024 + 1) }
                    if (bytes.size > 2 * 1024 * 1024) return@runCatching null
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                    if (bounds.outWidth !in 1..4096 || bounds.outHeight !in 1..4096) return@runCatching null
                    val sample = maxOf(1, maxOf(bounds.outWidth, bounds.outHeight) / 512)
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size,
                        BitmapFactory.Options().apply { inSampleSize = sample })
                } finally { connection.disconnect() }
            }.getOrNull()
        }
    }
    if (bitmap != null) Image(bitmap!!.asImageBitmap(), contentDescription, modifier, contentScale = ContentScale.Fit)
    else Image(painterResource(giftArt(gift)), contentDescription, modifier, contentScale = ContentScale.Fit)
}

@Composable
internal fun QumiGiftPicker(
    gifts: List<Gift>,
    selectedId: String?,
    balance: Long?,
    busy: Boolean,
    demo: Boolean,
    appearance: GiftPickerAppearance = GiftPickerAppearance.Live,
    onSelect: (String) -> Unit,
    onSend: () -> Unit,
    onDismiss: () -> Unit,
) {
    val directMessage = appearance == GiftPickerAppearance.DirectMessage
    val textColor = if (directMessage) Color(0xFF42384F) else Color(0xFFF7F6FC)
    val mutedColor = if (directMessage) Color(0xFF91809F) else giftMuted
    val highlightColor = if (directMessage) Color(0xFF7044D8) else giftGold
    val accentColor = if (directMessage) Color(0xFF7044D8) else giftAccent
    val dividerColor = if (directMessage) Color(0xFFE9E1F1) else Color.White.copy(alpha = .08f)
    val backgroundColors = if (directMessage) listOf(Color(0xFFFCFAFF), Color(0xFFF5F0FC))
        else listOf(Color(0xFF22232F), Color(0xFF171820))
    val selected = gifts.firstOrNull { it.id == selectedId }
    val enough = demo || (balance != null && selected != null && balance >= selected.coinPrice)
    var category by remember(gifts) { mutableIntStateOf(0) }
    val categories = listOf("全部", "推荐", "心意", "派对", "典藏")
    val categoryKeys = listOf("all", "recommend", "heart", "party", "premium")
    val metrics = rememberQumiLayoutMetrics()
    val visibleGifts = if (category == 0) gifts else gifts.filter { it.category == categoryKeys[category] }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp))
        .background(Brush.verticalGradient(backgroundColors))
        .then(if (!directMessage) Modifier.navigationBarsPadding() else Modifier)) {
        QumiResponsiveContainer(metrics.feedMaxWidth) {
        Column(Modifier.fillMaxWidth()) {
        if (!directMessage) Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, top = 7.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Text("礼物", color = textColor, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.weight(1f))
            if (demo) Text("演示房间", color = mutedColor, fontSize = 11.sp)
            IconButton(onClick = onDismiss, enabled = !busy) {
                Icon(Icons.Rounded.Close, contentDescription = "关闭礼物",
                    tint = Color(0xFFB8B6C5))
            }
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
            .padding(start = 10.dp, end = 10.dp, bottom = 4.dp),
            verticalAlignment = Alignment.CenterVertically) {
            categories.forEachIndexed { index, label ->
                Column(Modifier.qumiPressClickable { category = index }.padding(horizontal = 13.dp, vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(label, color = if (category == index) highlightColor else mutedColor,
                        fontSize = if (directMessage) 12.sp else 14.sp, fontWeight = if (category == index) FontWeight.Bold else FontWeight.Medium)
                    Spacer(Modifier.height(5.dp))
                    Box(Modifier.size(width = 24.dp, height = 2.dp)
                        .background(if (category == index) highlightColor else Color.Transparent))
                }
            }
        }
        HorizontalDivider(color = dividerColor)
        if (visibleGifts.isEmpty()) Box(Modifier.fillMaxWidth().height(if (directMessage) 158.dp else 256.dp), contentAlignment = Alignment.Center) {
            Text("暂无可赠送的礼物", color = mutedColor)
        } else LazyVerticalGrid(
            columns = GridCells.Fixed(if (directMessage) 4 else if (metrics.isTablet) 6 else 4),
            modifier = Modifier.fillMaxWidth().height(if (directMessage) 158.dp else 256.dp),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = if (directMessage) 4.dp else 10.dp),
            horizontalArrangement = Arrangement.spacedBy(5.dp),
            verticalArrangement = Arrangement.spacedBy(if (directMessage) 4.dp else 6.dp),
        ) {
            items(visibleGifts, key = { it.id }) { gift ->
                GiftGridTile(
                    gift = gift,
                    selected = gift.id == selectedId,
                    directMessage = directMessage,
                    busy = busy,
                    textColor = textColor,
                    highlightColor = highlightColor,
                    mutedColor = mutedColor,
                    onSelect = { onSelect(gift.id) },
                )
            }
        }
        HorizontalDivider(color = dividerColor)
        Row(Modifier.fillMaxWidth().padding(horizontal = 17.dp, vertical = if (directMessage) 4.dp else 12.dp),
            verticalAlignment = Alignment.CenterVertically) {
            GiftCoinEmblem(modifier = Modifier.size(if (directMessage) 16.dp else 20.dp))
            Spacer(Modifier.width(5.dp))
            Text(if (demo) "不扣金币" else "${balance ?: "--"} 金币",
                color = textColor, fontSize = if (directMessage) 12.sp else 15.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.weight(1f))
            val buttonLabel = when {
                busy -> "赠送中"
                selected == null -> "选择礼物"
                !enough -> "余额不足"
                demo -> "演示赠送"
                else -> "赠送 ${selected.coinPrice} 金币"
            }
            val buttonEnabled = selected != null && enough && !busy
            val buttonBrush = when {
                buttonEnabled && directMessage -> Brush.horizontalGradient(listOf(Color(0xFF8358EA), Color(0xFF6638D2)))
                buttonEnabled -> Brush.horizontalGradient(listOf(Color(0xFFB394FA), Color(0xFF7D55E8)))
                directMessage -> Brush.horizontalGradient(listOf(Color(0xFFE5DDEF), Color(0xFFE5DDEF)))
                else -> Brush.horizontalGradient(listOf(Color(0xFF4A4855), Color(0xFF42404D)))
            }
            Text(
                buttonLabel,
                Modifier.clip(CircleShape)
                    .background(buttonBrush)
                    .then(
                        if (buttonEnabled && !directMessage) Modifier.border(0.8.dp, Color.White.copy(alpha = 0.25f), CircleShape)
                        else Modifier,
                    )
                    .qumiPressClickable(enabled = selected != null && !busy, onClick = onSend)
                    .padding(horizontal = 18.dp, vertical = if (directMessage) 5.dp else 9.dp),
                color = if (directMessage && !buttonEnabled) Color(0xFF9786AB) else Color.White,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
        }
        }
    }
}

/** 礼物档位视觉规范：用于展台微标签与聚光色调（不使用 raw emoji 字符）。 */
private data class GiftTierSpec(
    val badgeText: String?,
    val auraColor: Color,
    val badgeBg: Color,
    val badgeTextColor: Color,
)

private fun resolveGiftTier(gift: Gift, directMessage: Boolean): GiftTierSpec = when {
    gift.coinPrice >= 3000 || gift.category == "premium" -> GiftTierSpec(
        badgeText = "传说",
        auraColor = Color(0xFFFFD36B),
        badgeBg = Color(0xFFF3C35A),
        badgeTextColor = Color(0xFF281A04),
    )
    gift.coinPrice >= 1000 -> GiftTierSpec(
        badgeText = "臻藏",
        auraColor = Color(0xFFB388FF),
        badgeBg = Color(0xFF8A5FF5),
        badgeTextColor = Color.White,
    )
    gift.coinPrice >= 200 -> GiftTierSpec(
        badgeText = "华礼",
        auraColor = Color(0xFF4BE3C7),
        badgeBg = Color(0xFF25BDA4),
        badgeTextColor = Color(0xFF04261F),
    )
    else -> GiftTierSpec(
        badgeText = null,
        auraColor = if (directMessage) Color(0xFF9C72EA) else giftAccent,
        badgeBg = Color.Transparent,
        badgeTextColor = Color.Transparent,
    )
}

/** 单个礼物展台卡片：包含磨砂展台底衬、棚拍聚光光晕、微光底座及选中放大动画。 */
@Composable
private fun GiftGridTile(
    gift: Gift,
    selected: Boolean,
    directMessage: Boolean,
    busy: Boolean,
    textColor: Color,
    highlightColor: Color,
    mutedColor: Color,
    onSelect: () -> Unit,
) {
    val tier = resolveGiftTier(gift, directMessage)
    val shape = RoundedCornerShape(LiveStyle.radiusSmall)
    val artScale by animateFloatAsState(
        targetValue = if (selected) 1.09f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "giftTileScale",
    )
    val cardBrush = when {
        directMessage && selected -> Brush.verticalGradient(listOf(Color(0xFFF3EBFF), Color(0xFFE7DAFD)))
        directMessage -> Brush.verticalGradient(listOf(Color.White.copy(alpha = .88f), Color(0xFFF6F1FC)))
        selected -> Brush.verticalGradient(listOf(Color(0xFF413756), Color(0xFF282536)))
        else -> Brush.verticalGradient(listOf(Color(0xFF2C2D3D).copy(alpha = .80f), Color(0xFF20212E).copy(alpha = .92f)))
    }
    val borderBrush = when {
        directMessage && selected -> Brush.linearGradient(listOf(Color(0xFF9E6FF5), Color(0xFF6E43D6)))
        directMessage -> Brush.linearGradient(listOf(Color(0xFFE9E0F5), Color(0xFFDFD2EE)))
        selected -> Brush.linearGradient(listOf(Color(0xFFFFE59E), Color(0xFFD8AF59), Color(0xFFAB8AF6)))
        else -> Brush.linearGradient(listOf(Color.White.copy(alpha = .11f), Color.White.copy(alpha = .04f)))
    }
    val artSize = if (directMessage) 36.dp else 62.dp
    Box(
        Modifier.fillMaxWidth()
            .height(if (directMessage) 72.dp else 114.dp)
            .clip(shape)
            .background(cardBrush)
            .border(if (selected) 1.25.dp else 0.7.dp, borderBrush, shape)
            .qumiPressClickable(enabled = !busy, onClick = onSelect),
    ) {
        Column(
            Modifier.fillMaxSize().padding(horizontal = 3.dp, vertical = if (directMessage) 2.dp else 5.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            // 3D 礼物图徽与棚拍聚光底座
            Box(Modifier.size(width = artSize, height = artSize), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val auraAlpha = when {
                        selected && !directMessage -> 0.34f
                        selected && directMessage -> 0.24f
                        !directMessage && tier.badgeText != null -> 0.16f
                        !directMessage -> 0.09f
                        else -> 0.06f
                    }
                    drawCircle(
                        brush = Brush.radialGradient(listOf(tier.auraColor.copy(alpha = auraAlpha), Color.Transparent)),
                        radius = size.minDimension * 0.50f,
                    )
                    // 底部椭圆反光展台，强化 3D 立体落地感
                    val stageW = size.width * 0.68f
                    val stageH = size.height * 0.16f
                    drawOval(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                tier.auraColor.copy(alpha = if (selected) 0.42f else 0.16f),
                                Color.Transparent,
                            ),
                            center = Offset(size.width / 2f, size.height * 0.90f),
                            radius = stageW * 0.55f,
                        ),
                        topLeft = Offset((size.width - stageW) / 2f, size.height * 0.82f),
                        size = Size(stageW, stageH),
                    )
                }
                GiftArtwork(
                    gift,
                    modifier = Modifier.size(artSize - 2.dp).graphicsLayer {
                        scaleX = artScale
                        scaleY = artScale
                    },
                )
            }
            Text(
                gift.name,
                color = textColor,
                fontSize = if (directMessage) 10.sp else 12.sp,
                lineHeight = 14.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                "${gift.coinPrice} 金币",
                color = if (selected) highlightColor else mutedColor,
                fontSize = if (directMessage) 9.sp else 11.sp,
                lineHeight = 12.sp,
            )
        }
        // 直播面板中为高价值礼物展示纯文本极简档位徽标
        if (!directMessage && tier.badgeText != null) {
            Text(
                tier.badgeText,
                color = tier.badgeTextColor,
                fontSize = 8.sp,
                lineHeight = 10.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.TopEnd)
                    .padding(top = 4.dp, end = 4.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(tier.badgeBg.copy(alpha = 0.92f))
                    .padding(horizontal = 4.dp, vertical = 1.dp),
            )
        }
    }
}

/** 自绘立体金属光泽金币徽章，替代扁平矢量货币图标。 */
@Composable
private fun GiftCoinEmblem(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val radius = size.minDimension / 2f
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xFFFFF3BE), Color(0xFFF2C964), Color(0xFFC2871E)),
                center = Offset(size.width * 0.36f, size.height * 0.34f),
                radius = radius * 1.15f,
            ),
        )
        drawCircle(
            color = Color(0xFFFFF6D6).copy(alpha = 0.72f),
            radius = radius * 0.72f,
            style = Stroke(width = (radius * 0.14f).coerceAtLeast(1f)),
        )
        drawCircle(
            color = Color.White.copy(alpha = 0.65f),
            radius = radius * 0.16f,
            center = Offset(size.width * 0.35f, size.height * 0.32f),
        )
    }
}
