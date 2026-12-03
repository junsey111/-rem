package cn.liveroom.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** 修改密码独立全屏页面：统一顶栏、响应式卡片表单、密码明暗文切换与提交校验。 */
@Composable
fun PasswordScreen(token: String, onBack: () -> Unit, onChanged: () -> Unit) {
    val api = remember { LivePlatformApi() }
    val scope = rememberCoroutineScope()
    val metrics = rememberQumiLayoutMetrics()
    var old by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var repeated by remember { mutableStateOf("") }
    var showOld by remember { mutableStateOf(false) }
    var showPassword by remember { mutableStateOf(false) }
    var showRepeated by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var uncertain by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // 提交过程中禁止返回，避免结果未知
    BackHandler(enabled = !busy) { onBack() }
    Column(Modifier.fillMaxSize().background(LiveStyle.canvas).navigationBarsPadding()) {
        // 统一顶部标题栏（当前页面位于 Scaffold 内，顶部安全区已由外层处理）
        QumiScreenHeader("修改密码", onBack = { if (!busy) onBack() })
        Column(
            Modifier.weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = metrics.horizontalMargin, vertical = 16.dp),
        ) {
            QumiResponsiveContainer(metrics.formMaxWidth) {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    // 安全提示横幅
                    Surface(
                        color = LiveStyle.accentSoft,
                        shape = RoundedCornerShape(LiveStyle.radiusCard),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "为了保障账号安全，密码修改成功后当前登录态将失效，需要重新登录。",
                            color = LiveStyle.accent,
                            fontSize = 13.sp,
                            lineHeight = 19.sp,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                        )
                    }
                    // 表单卡片容器
                    Column(
                        Modifier.fillMaxWidth().qumiCard(LiveStyle.radiusLarge).padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        PasswordInputField(
                            value = old,
                            onValueChange = { old = it.take(1024); error = null },
                            label = "原密码",
                            visible = showOld,
                            onToggleVisible = { showOld = !showOld },
                            enabled = !busy && !uncertain,
                        )
                        PasswordInputField(
                            value = password,
                            onValueChange = { password = it.take(1024); error = null },
                            label = "新密码",
                            visible = showPassword,
                            onToggleVisible = { showPassword = !showPassword },
                            enabled = !busy && !uncertain,
                        )
                        PasswordInputField(
                            value = repeated,
                            onValueChange = { repeated = it.take(1024); error = null },
                            label = "确认新密码",
                            visible = showRepeated,
                            onToggleVisible = { showRepeated = !showRepeated },
                            enabled = !busy && !uncertain,
                        )
                        if (repeated.isNotEmpty() && repeated != password) {
                            Text("两次输入的新密码不一致", color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
                        }
                        error?.let {
                            Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp, lineHeight = 18.sp)
                        }
                    }
                    if (uncertain) {
                        OutlinedButton(
                            onClick = onChanged,
                            shape = RoundedCornerShape(LiveStyle.radiusCard),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("返回登录并核实", fontWeight = FontWeight.Medium)
                        }
                    } else {
                        Button(
                            onClick = {
                                busy = true
                                error = null
                                scope.launch {
                                    try {
                                        api.changePassword(token, old, password)
                                        old = ""; password = ""; repeated = ""
                                        onChanged()
                                    } catch (e: CancellationException) {
                                        throw e
                                    } catch (e: PlatformHttpException) {
                                        if (e.statusCode == 400) error = e.message
                                        else {
                                            uncertain = true
                                            error = "结果未确认。请返回登录，先用新密码核实；若不成功再用原密码。"
                                        }
                                    } catch (_: Exception) {
                                        uncertain = true
                                        error = "连接中断，修改结果未确认。请返回登录，先用新密码核实；若不成功再用原密码。"
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            enabled = !busy && old.isNotEmpty() && password.isNotEmpty() && password == repeated,
                            shape = RoundedCornerShape(LiveStyle.radiusCard),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = LiveStyle.accent,
                                contentColor = Color.White,
                            ),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text(
                                if (busy) "正在修改…" else "确认修改并重新登录",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }
    }
}

/** 带明暗文切换图标的统一密码输入框。 */
@Composable
private fun PasswordInputField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    visible: Boolean,
    onToggleVisible: () -> Unit,
    enabled: Boolean,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        enabled = enabled,
        singleLine = true,
        shape = RoundedCornerShape(LiveStyle.radiusCard),
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        trailingIcon = {
            IconButton(onClick = onToggleVisible, enabled = enabled) {
                Icon(
                    imageVector = if (visible) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                    contentDescription = if (visible) "隐藏密码" else "显示密码",
                    tint = LiveStyle.muted,
                )
            }
        },
        modifier = Modifier.fillMaxWidth(),
    )
}
