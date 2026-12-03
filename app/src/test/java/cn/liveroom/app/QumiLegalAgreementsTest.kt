package cn.liveroom.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 校验登录页《现场用户服务协议》与《现场隐私保护政策》完整正文长度、章节结构与中华人民共和国法律合规红线覆盖情况。
 */
class QumiLegalAgreementsTest {

    @Test
    fun userAgreementIsComprehensiveAndEmphasizesPrcLaws() {
        val doc = QumiLegalAgreements.userAgreement
        val fullText = buildString {
            appendLine(doc.summaryBanner)
            doc.sections.forEach { sec ->
                appendLine(sec.title)
                sec.paragraphs.forEach(::appendLine)
            }
        }
        assertTrue("用户协议应包含不少于12章完整条款", doc.sections.size >= 12)
        assertTrue("用户协议正文应足够详尽（实际 ${doc.totalCharacters} 字）", doc.totalCharacters >= 6000)
        assertTrue("应有至少3章显著标红的合规红线章节", doc.sections.count { it.alertRedline } >= 3)
        listOf(
            "中华人民共和国",
            "宪法",
            "刑法",
            "严禁",
            "不许违法",
            "电信网络诈骗",
            "赌博",
            "洗钱",
            "公安机关",
            "未成年人",
            "后台实名",
        ).forEach { keyword ->
            assertTrue("用户协议缺少关键合规条款：$keyword", fullText.contains(keyword))
        }
    }

    @Test
    fun privacyPolicyIsComprehensiveAndDisclosesPermissionsAndLawEnforcementCooperation() {
        val doc = QumiLegalAgreements.privacyPolicy
        val fullText = buildString {
            appendLine(doc.summaryBanner)
            doc.sections.forEach { sec ->
                appendLine(sec.title)
                sec.paragraphs.forEach(::appendLine)
            }
        }
        assertTrue("隐私协议应包含不少于9个核心部分", doc.sections.size >= 9)
        assertTrue("隐私协议正文应足够详尽（实际 ${doc.totalCharacters} 字）", doc.totalCharacters >= 5000)
        assertTrue("隐私协议应包含违法与依法配合调证标红部分", doc.sections.any { it.alertRedline })
        listOf(
            "中华人民共和国个人信息保护法",
            "CAMERA",
            "RECORD_AUDIO",
            "POST_NOTIFICATIONS",
            "REQUEST_INSTALL_PACKAGES",
            "境内",
            "公安机关",
            "违法犯罪",
            "注销账号",
        ).forEach { keyword ->
            assertTrue("隐私协议缺少关键合规披露：$keyword", fullText.contains(keyword))
        }
    }

    @Test
    fun agreementLookupHandlesLoginAndAboutTitles() {
        assertEquals(QumiLegalAgreements.userAgreement, QumiLegalAgreements.findByTitleOrKey("用户协议"))
        assertEquals(QumiLegalAgreements.privacyPolicy, QumiLegalAgreements.findByTitleOrKey("隐私协议"))
        assertNotNull(QumiLegalAgreements.findByTitleOrKey(QumiLegalAgreements.KEY_TERMS))
        assertNotNull(QumiLegalAgreements.findByTitleOrKey(QumiLegalAgreements.KEY_PRIVACY))
        assertNull(QumiLegalAgreements.findByTitleOrKey("平台行为规范"))
    }
}
