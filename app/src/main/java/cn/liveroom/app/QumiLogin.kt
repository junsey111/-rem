package cn.liveroom.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal val QumiPurple = Color(0xFF7044D8)
private val QumiMuted = LiveStyle.muted

@Composable
internal fun QumiLoginFrame(
    registering: Boolean,
    codeLogin: Boolean,
    account: String,
    username: String,
    password: String,
    email: String,
    emailCode: String,
    codeBusy: Boolean,
    codeCooldown: Int,
    error: String?,
    busy: Boolean,
    onAccount: (String) -> Unit,
    onUsername: (String) -> Unit,
    onPassword: (String) -> Unit,
    onEmail: (String) -> Unit,
    onEmailCode: (String) -> Unit,
    onToggleLoginMode: () -> Unit,
    onSendCode: () -> Unit,
    onSubmit: () -> Unit,
    onToggleRegister: () -> Unit,
) {
    var agreed by remember { mutableStateOf(false) }
    var showTerms by remember { mutableStateOf(false) }
    var showPrivacy by remember { mutableStateOf(false) }
    var showAgreementReminder by remember { mutableStateOf(false) }
    val enabled = !busy && when {
        registering -> username.isNotBlank() && password.isNotBlank() && email.contains('@') && emailCode.length == 6
        codeLogin -> email.contains('@') && emailCode.length == 6
        else -> account.isNotBlank() && password.isNotBlank()
    }

    BoxWithConstraints(Modifier.fillMaxSize().background(LiveStyle.stage)) {
        val pageHeight = maxHeight
        Image(
            painterResource(R.drawable.qumi_login_background),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(
                    0f to Color(0xFF170B2C).copy(alpha = .62f),
                    .38f to Color(0xFF170B2C).copy(alpha = .40f),
                    1f to LiveStyle.stage.copy(alpha = .95f),
                ),
            ),
        )
        Box(
            Modifier.fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 12.dp),
            contentAlignment = Alignment.TopCenter,
        ) {
            // 宽屏下居中限制表单最大宽度，保持呼吸感
            Column(Modifier.widthIn(max = 460.dp).fillMaxWidth()) {
                Spacer(Modifier.height(pageHeight * if (registering) .05f else .09f))
                Text("现场", color = Color.White, fontSize = 38.sp, fontWeight = FontWeight.Bold)
                Text("遇见此刻", color = Color.White.copy(alpha = .85f), fontSize = 16.sp)
                Spacer(Modifier.height(pageHeight * if (registering) .06f else .14f))
                Text(
                    if (registering) "创建账号" else "欢迎回来",
                    color = Color.White,
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(20.dp))

                if (!registering) {
                    Row(
                        Modifier.fillMaxWidth().height(48.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(LiveStyle.stageSurface.copy(alpha = .78f))
                            .border(1.dp, LiveStyle.glassBorder, RoundedCornerShape(14.dp))
                            .padding(4.dp),
                    ) {
                        listOf(false to "账号密码", true to "邮箱验证码").forEach { (mode, title) ->
                            val active = codeLogin == mode
                            Box(
                                Modifier.weight(1f).fillMaxHeight()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) LiveStyle.accentGradientBrush else Brush.horizontalGradient(listOf(Color.Transparent, Color.Transparent)))
                                    .qumiPressClickable(enabled = !active) { onToggleLoginMode() },
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    title,
                                    color = if (active) Color.White else Color.White.copy(alpha = .74f),
                                    fontSize = 14.sp,
                                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }

                if (registering) {
                    QumiInputPill("用户名", username, "输入用户名", onUsername)
                    Spacer(Modifier.height(14.dp))
                    QumiInputPill(
                        "邮箱",
                        email,
                        "输入邮箱地址",
                        onEmail,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                } else if (codeLogin) {
                    QumiInputPill(
                        "邮箱",
                        email,
                        "输入已绑定的邮箱",
                        onEmail,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                } else {
                    QumiInputPill(
                        label = "账号",
                        value = account,
                        placeholder = "输入用户名",
                        onValueChange = onAccount,
                    )
                }
                Spacer(Modifier.height(14.dp))
                if (codeLogin || registering) {
                    Row(
                        Modifier.fillMaxWidth().height(60.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(LiveStyle.stageSurface.copy(alpha = .82f))
                            .border(1.dp, LiveStyle.glassBorder, RoundedCornerShape(14.dp))
                            .padding(start = 16.dp, end = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("验证码", color = Color.White.copy(alpha = .72f), fontSize = 14.sp, modifier = Modifier.width(68.dp))
                        BasicTextField(
                            emailCode,
                            onEmailCode,
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            textStyle = TextStyle(color = Color.White, fontSize = 17.sp),
                            cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
                            modifier = Modifier.weight(1f),
                            decorationBox = { inner ->
                                Box(contentAlignment = Alignment.CenterStart) {
                                    if (emailCode.isEmpty()) Text("6位数字", color = Color.White.copy(alpha = .5f), fontSize = 15.sp)
                                    inner()
                                }
                            },
                        )
                        TextButton(onClick = onSendCode, enabled = !codeBusy && codeCooldown == 0 && email.contains('@')) {
                            Text(
                                if (codeBusy) "发送中" else if (codeCooldown > 0) "${codeCooldown}s" else "获取验证码",
                                color = if (codeBusy || codeCooldown > 0) Color.White.copy(alpha = .5f) else Color(0xFFD5BEFF),
                                fontSize = 13.sp,
                                maxLines = 1,
                            )
                        }
                    }
                }
                if (registering) Spacer(Modifier.height(14.dp))
                if (registering || !codeLogin) {
                    QumiInputPill(
                        label = "密码",
                        value = password,
                        placeholder = "输入密码",
                        onValueChange = onPassword,
                        isPassword = true,
                    )
                }

                if (error != null) {
                    Text(
                        error,
                        color = Color(0xFFFFC5CB),
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        modifier = Modifier.padding(top = 10.dp),
                    )
                }

                Button(
                    onClick = { if (agreed) onSubmit() else showAgreementReminder = true },
                    enabled = enabled,
                    modifier = Modifier.fillMaxWidth().padding(top = 22.dp).height(54.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = QumiPurple,
                        disabledContainerColor = QumiPurple.copy(alpha = .4f),
                    ),
                ) {
                    if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.dp)
                    else Text(
                        if (registering) "注册并登录" else "登录",
                        color = Color.White,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                TextButton(
                    onClick = onToggleRegister,
                    modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp),
                    colors = ButtonDefaults.textButtonColors(contentColor = Color.White),
                ) {
                    Text(if (registering) "已有账号？登录" else "创建新账号", fontSize = 14.sp)
                }

                Spacer(Modifier.height(22.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 18.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        Modifier.size(20.dp).clip(RoundedCornerShape(5.dp))
                            .background(if (agreed) QumiPurple else Color.Transparent)
                            .border(1.dp, if (agreed) QumiPurple else Color.White.copy(alpha = .4f), RoundedCornerShape(5.dp))
                            .qumiPressClickable { agreed = !agreed },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (agreed) Text("✓", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(9.dp))
                    Text("已阅读并同意", color = Color.White.copy(alpha = .68f), fontSize = 13.sp)
                    Text(
                        "《用户协议》",
                        color = Color(0xFFD8C4FF),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.clickable { showTerms = true }.padding(horizontal = 2.dp, vertical = 2.dp),
                    )
                    Text("和", color = Color.White.copy(alpha = .68f), fontSize = 13.sp)
                    Text(
                        "《隐私协议》",
                        color = Color(0xFFD8C4FF),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.clickable { showPrivacy = true }.padding(horizontal = 2.dp, vertical = 2.dp),
                    )
                }
            }
        }
    }

    if (showAgreementReminder) {
        QumiDialog(
            title = "请先同意协议",
            message = "请先阅读并勾选页面底部的用户协议和隐私协议，再继续${if (registering) "注册" else "登录"}。",
            confirmLabel = "查看用户协议",
            dismissLabel = "知道了",
            onDismiss = { showAgreementReminder = false },
            onConfirm = { showAgreementReminder = false; showTerms = true },
        )
    }

    if (showTerms || showPrivacy) {
        val activeDocument = if (showTerms) QumiLegalAgreements.userAgreement else QumiLegalAgreements.privacyPolicy
        QumiLegalAgreementDialog(
            document = activeDocument,
            onDismiss = { showTerms = false; showPrivacy = false },
            onAgree = { agreed = true; showTerms = false; showPrivacy = false },
        )
    }
}

/** 磨砂深紫玻璃输入框，支持聚焦高亮与密码明暗文切换。 */
@Composable
private fun QumiInputPill(
    label: String,
    value: String,
    placeholder: String,
    onValueChange: (String) -> Unit,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    isPassword: Boolean = false,
) {
    var focused by remember { mutableStateOf(false) }
    var hidden by remember { mutableStateOf(true) }
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier.fillMaxWidth().height(60.dp)
            .clip(shape)
            .background(LiveStyle.stageSurface.copy(alpha = if (focused) .94f else .80f))
            .border(1.dp, Color.White.copy(alpha = if (focused) .36f else .14f), shape)
            .padding(start = 16.dp, end = if (isPassword) 6.dp else 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = Color.White.copy(alpha = .72f), fontSize = 14.sp, modifier = Modifier.width(68.dp))
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            keyboardOptions = if (isPassword) KeyboardOptions(keyboardType = KeyboardType.Password) else keyboardOptions,
            visualTransformation = if (isPassword && hidden) PasswordVisualTransformation() else VisualTransformation.None,
            textStyle = TextStyle(color = Color.White, fontSize = 17.sp),
            cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
            modifier = Modifier.weight(1f).onFocusChanged { focused = it.isFocused },
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) Text(placeholder, color = Color.White.copy(alpha = .5f), fontSize = 16.sp, maxLines = 1)
                    inner()
                }
            },
        )
        if (isPassword) {
            IconButton(onClick = { hidden = !hidden }) {
                Icon(
                    imageVector = if (hidden) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
                    contentDescription = if (hidden) "显示密码" else "隐藏密码",
                    tint = Color.White.copy(alpha = .72f),
                    modifier = Modifier.size(20.dp),
                )
            }
        }
    }
}
