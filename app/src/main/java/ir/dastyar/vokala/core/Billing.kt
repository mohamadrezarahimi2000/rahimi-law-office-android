package ir.dastyar.vokala.core

import androidx.activity.ComponentActivity
import ir.cafebazaar.poolakey.Connection
import ir.cafebazaar.poolakey.Payment
import ir.cafebazaar.poolakey.config.PaymentConfiguration
import ir.cafebazaar.poolakey.config.SecurityCheck
import ir.cafebazaar.poolakey.request.PurchaseRequest
import ir.dastyar.vokala.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.util.UUID

enum class Plan(val label: String, val price: String, val sku: () -> String, val subscription: Boolean) {
    MONTHLY("اشتراک یک‌ماهه", "۸۰٬۰۰۰ تومان", { BuildConfig.SKU_MONTHLY }, true),
    QUARTERLY("اشتراک سه‌ماهه", "۱۵۰٬۰۰۰ تومان", { BuildConfig.SKU_QUARTERLY }, true),
    LIFETIME("اشتراک دائمی", "۴۰۰٬۰۰۰ تومان", { BuildConfig.SKU_LIFETIME }, false),
}

sealed interface SubState {
    data object Unknown : SubState
    data object Checking : SubState
    data class Active(val label: String) : SubState
    data object None : SubState
    data class Error(val msg: String) : SubState
    data object NotConfigured : SubState
}

/**
 * وضعیت اشتراک «هیچ‌وقت» به‌صورت پرچم محلی ذخیره نمی‌شود؛ در هر اجرا از کافه‌بازار پرسیده می‌شود
 * و نتیجه‌ی خرید با کلید عمومی RSA (SecurityCheck.Enable) راستی‌آزمایی می‌شود. پیام موفقیت فقط پس از تأیید همین پرسش نمایش داده می‌شود.
 */
class Billing(private val activity: ComponentActivity) {
    private val _state = MutableStateFlow<SubState>(SubState.Unknown)
    val state: StateFlow<SubState> = _state
    private var connection: Connection? = null
    private var payment: Payment? = null

    val configured: Boolean
        get() = BuildConfig.BAZAAR_RSA_KEY.isNotBlank() &&
            Plan.entries.all { it.sku().isNotBlank() }

    private fun newPayment(): Payment =
        Payment(activity, PaymentConfiguration(localSecurityCheck = SecurityCheck.Enable(BuildConfig.BAZAAR_RSA_KEY)))

    private fun connect(onReady: (Payment) -> Unit) {
        if (!configured) { _state.value = SubState.NotConfigured; return }
        val p = newPayment()
        payment = p
        connection?.disconnect()
        connection = p.connect {
            connectionSucceed { onReady(p) }
            connectionFailed { _state.value = SubState.Error("اتصال به کافه‌بازار برقرار نشد. برنامه‌ی بازار و اینترنت را بررسی کنید.") }
            disconnected { }
        }
    }

    /** بازیابی و بررسی اشتراک‌های خریداری‌شده از حساب بازار */
    fun refresh() {
        _state.value = SubState.Checking
        connect { p ->
            val subIds = setOf(Plan.MONTHLY.sku(), Plan.QUARTERLY.sku())
            p.getSubscribedProducts {
                querySucceed { subs ->
                    val active = subs.firstOrNull { it.productId in subIds }
                    if (active != null) {
                        _state.value = SubState.Active(Plan.entries.first { it.sku() == active.productId }.label)
                    } else {
                        p.getPurchasedProducts {
                            querySucceed { list ->
                                _state.value = if (list.any { it.productId == Plan.LIFETIME.sku() })
                                    SubState.Active(Plan.LIFETIME.label) else SubState.None
                            }
                            queryFailed { _state.value = SubState.Error("بازیابی خریدها ناموفق بود: ${it.message ?: ""}") }
                        }
                    }
                }
                queryFailed { _state.value = SubState.Error("بازیابی اشتراک ناموفق بود: ${it.message ?: ""}") }
            }
        }
    }

    fun buy(plan: Plan, onMessage: (String) -> Unit) {
        connect { p ->
            val req = PurchaseRequest(productId = plan.sku(), payload = UUID.randomUUID().toString())
            val cb: ir.cafebazaar.poolakey.callback.PurchaseCallback.() -> Unit = {
                purchaseFlowBegan { }
                failedToBeginFlow { onMessage("شروع پرداخت ناموفق بود: ${it.message ?: ""}") }
                purchaseCanceled { onMessage("پرداخت توسط کاربر لغو شد.") }
                purchaseFailed { onMessage("پرداخت ناموفق بود: ${it.message ?: ""}") }
                // خروجی خرید مستقیماً باور نمی‌شود؛ وضعیت از نو و با راستی‌آزمایی امضا پرسیده می‌شود.
                purchaseSucceed { refresh() }
            }
            if (plan.subscription) p.subscribeProduct(activity.activityResultRegistry, req, cb)
            else p.purchaseProduct(activity.activityResultRegistry, req, cb)
        }
    }

    fun close() { connection?.disconnect(); connection = null }
}
