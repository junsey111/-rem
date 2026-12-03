package cn.liveroom.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
internal fun QumiAboutScreen(onBack: () -> Unit) {
    val metrics = rememberQumiLayoutMetrics()
    var document by rememberSaveable { mutableStateOf<String?>(null) }
    BackHandler(document != null) { document = null }
    Column(Modifier.fillMaxSize().background(LiveStyle.canvas)) {
        QumiScreenHeader(
            title = document ?: "关于我们",
            onBack = { if (document != null) document = null else onBack() },
        )
        Box(
            Modifier.weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = metrics.horizontalMargin, vertical = 16.dp),
        ) {
            QumiResponsiveContainer(metrics.feedMaxWidth) {
                if (document != null) {
                    val legalDoc = QumiLegalAgreements.findByTitleOrKey(document!!)
                    Column(
                        Modifier.fillMaxWidth().qumiCard(LiveStyle.radiusLarge).padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        if (legalDoc != null) {
                            Text(legalDoc.title, color = LiveStyle.ink, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${legalDoc.version} · 更新及生效日期：${legalDoc.updatedAt} · 共 ${legalDoc.totalCharacters} 字",
                                color = LiveStyle.muted,
                                fontSize = 12.sp,
                            )
                            QumiLegalRedlineBanner(text = legalDoc.summaryBanner, darkTheme = false)
                            legalDoc.sections.forEach { section ->
                                QumiLegalSectionCard(section = section, darkTheme = false)
                            }
                        } else {
                            Text(document!!, color = LiveStyle.ink, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                            Text("正式内容尚未发布", color = LiveStyle.inkSecondary, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                            Text(
                                "平台运营方尚未提供此文档的正式版本，当前页面不构成协议正文。",
                                color = LiveStyle.muted,
                                fontSize = 14.sp,
                                lineHeight = 22.sp,
                            )
                        }
                    }
                } else {
                    Column(
                        Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Spacer(Modifier.height(16.dp))
                        Image(
                            painterResource(R.drawable.qumi_about_logo),
                            "应用图标",
                            Modifier.size(76.dp).clip(RoundedCornerShape(18.dp)),
                            contentScale = ContentScale.Fit,
                        )
                        Spacer(Modifier.height(10.dp))
                        Text("现场", color = LiveStyle.ink, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(22.dp))
                        Column(Modifier.fillMaxWidth().qumiCard(LiveStyle.radiusLarge)) {
                            listOf("用户协议", "隐私协议", "平台行为规范", "直播开通服务协议", "直播管理规则").forEachIndexed { index, title ->
                                Row(
                                    Modifier.fillMaxWidth().height(58.dp)
                                        .qumiPressClickable { document = title }
                                        .padding(horizontal = 16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(title, Modifier.weight(1f), color = LiveStyle.ink, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                                    Icon(Icons.Rounded.ChevronRight, null, tint = LiveStyle.muted, modifier = Modifier.size(20.dp))
                                }
                                if (index < 4) HorizontalDivider(Modifier.padding(horizontal = 16.dp), thickness = .6.dp, color = LiveStyle.line)
                            }
                        }
                        Spacer(Modifier.height(24.dp))
                    }
                }
            }
        }
    }
}
