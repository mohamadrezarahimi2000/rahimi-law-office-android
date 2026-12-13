package expo.modules.cafebilling

import androidx.activity.ComponentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import ir.cafebazaar.poolakey.Payment
import ir.cafebazaar.poolakey.config.PaymentConfiguration
import ir.cafebazaar.poolakey.config.SecurityCheck
import ir.cafebazaar.poolakey.request.PurchaseRequest

class CafeBillingModule : Module() {
  @Volatile private var payment: Payment? = null
  @Volatile private var connected = false
  @Volatile private var disconnectAction: (() -> Unit)? = null

  override fun definition() = ModuleDefinition {
    Name("CafeBilling")

    AsyncFunction("connect") { rsaPublicKey: String?, promise: Promise ->
      try {
        val context = appContext.reactContext ?: throw IllegalStateException("Android context unavailable.")
        val security = if (rsaPublicKey.isNullOrBlank()) SecurityCheck.Disable else SecurityCheck.Enable(rsaPublicKey)
        val instance = Payment(context, PaymentConfiguration(localSecurityCheck = security))
        payment = instance
        val activeConnection = instance.connect {
          connectionSucceed {
            connected = true
            promise.resolve(true)
          }
          connectionFailed { throwable ->
            connected = false
            promise.reject("BAZAAR_CONNECT_FAILED", throwable.message ?: "Cafe Bazaar connection failed.", throwable)
          }
          disconnected {
            connected = false
          }
        }
        disconnectAction = { activeConnection.disconnect() }
      } catch (e: Exception) {
        promise.reject("BAZAAR_CONNECT_FAILED", e.message ?: "Cafe Bazaar connection failed.", e)
      }
    }

    AsyncFunction("disconnect") {
      try {
        disconnectAction?.invoke()
        disconnectAction = null
        payment = null
        connected = false
        true
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("purchaseProduct") { productId: String, payload: String, promise: Promise ->
      runPurchase(productId, payload, false, promise)
    }

    AsyncFunction("subscribeProduct") { productId: String, payload: String, promise: Promise ->
      runPurchase(productId, payload, true, promise)
    }

    AsyncFunction("consumeProduct") { purchaseToken: String, promise: Promise ->
      val billing = payment
      if (billing == null || !connected) {
        promise.reject("BAZAAR_NOT_CONNECTED", "Connect to Cafe Bazaar before consuming a purchase.", null)
      } else {
        billing.consumeProduct(purchaseToken) {
          consumeSucceed { promise.resolve(true) }
          consumeFailed { throwable -> promise.reject("BAZAAR_CONSUME_FAILED", throwable.message ?: "Purchase consumption failed.", throwable) }
        }
      }
    }

    AsyncFunction("getPurchasedProducts") { promise: Promise ->
      val billing = payment
      if (billing == null || !connected) {
        promise.reject("BAZAAR_NOT_CONNECTED", "Connect to Cafe Bazaar before querying purchases.", null)
      } else {
        billing.getPurchasedProducts {
          querySucceed { items -> promise.resolve(items.map { it.toMap() }) }
          queryFailed { throwable -> promise.reject("BAZAAR_QUERY_FAILED", throwable.message ?: "Purchase query failed.", throwable) }
        }
      }
    }

    AsyncFunction("getSubscribedProducts") { promise: Promise ->
      val billing = payment
      if (billing == null || !connected) {
        promise.reject("BAZAAR_NOT_CONNECTED", "Connect to Cafe Bazaar before querying subscriptions.", null)
      } else {
        billing.getSubscribedProducts {
          querySucceed { items -> promise.resolve(items.map { it.toMap() }) }
          queryFailed { throwable -> promise.reject("BAZAAR_QUERY_FAILED", throwable.message ?: "Purchase query failed.", throwable) }
        }
      }
    }
  }

  private fun runPurchase(productId: String, payload: String, subscription: Boolean, promise: Promise) {
    val billing = payment
    if (billing == null || !connected) {
      promise.reject("BAZAAR_NOT_CONNECTED", "Connect to Cafe Bazaar before purchasing.", null)
      return
    }
    val activity = appContext.currentActivity as? ComponentActivity
    if (activity == null) {
      promise.reject("BAZAAR_ACTIVITY_UNAVAILABLE", "Android purchase activity is unavailable.", null)
      return
    }
    val request = PurchaseRequest(productId = productId, payload = payload)
    if (subscription) {
      billing.subscribeProduct(activity.activityResultRegistry, request) {
        purchaseSucceed { info -> promise.resolve(info.toMap()) }
        purchaseCanceled {
          promise.reject(
            code = "PURCHASE_CANCELLED",
            message = "Purchase was cancelled by the user.",
            cause = null
          )
        }
        purchaseFailed { throwable -> promise.reject("PURCHASE_FAILED", throwable.message ?: "Purchase failed.", throwable) }
        failedToBeginFlow { throwable -> promise.reject("FAILED_TO_BEGIN_FLOW", throwable.message ?: "Could not start purchase.", throwable) }
      }
    } else {
      billing.purchaseProduct(activity.activityResultRegistry, request) {
        purchaseSucceed { info -> promise.resolve(info.toMap()) }
        purchaseCanceled {
          promise.reject(
            code = "PURCHASE_CANCELLED",
            message = "Purchase was cancelled by the user.",
            cause = null
          )
        }
        purchaseFailed { throwable -> promise.reject("PURCHASE_FAILED", throwable.message ?: "Purchase failed.", throwable) }
        failedToBeginFlow { throwable -> promise.reject("FAILED_TO_BEGIN_FLOW", throwable.message ?: "Could not start purchase.", throwable) }
      }
    }
  }

  private fun ir.cafebazaar.poolakey.entity.PurchaseInfo.toMap(): Map<String, Any?> = mapOf(
    "orderId" to orderId,
    "purchaseToken" to purchaseToken,
    "payload" to payload,
    "packageName" to packageName,
    "productId" to productId,
    "purchaseTime" to purchaseTime,
    "purchaseState" to purchaseState.toString(),
    "originalJson" to originalJson,
    "dataSignature" to dataSignature
  )
}
