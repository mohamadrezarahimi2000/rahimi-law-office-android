package expo.modules.devicesecurity

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import android.util.Base64
import java.security.MessageDigest

class DeviceSecurityModule : Module() {
  companion object {
    private const val KEY_ALIAS = "rahimi_vakiltime_device_signing_v1"
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
  }

  override fun definition() = ModuleDefinition {
    Name("DeviceSecurity")

    AsyncFunction("createKeyPair") { challenge: String? ->
      val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
      if (!store.containsAlias(KEY_ALIAS)) {
        val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, ANDROID_KEYSTORE)
        val challengeBytes = challenge?.takeIf { it.isNotBlank() }?.toByteArray(Charsets.UTF_8)
        val base = KeyGenParameterSpec.Builder(
          KEY_ALIAS,
          KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
        )
          .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
          .setDigests(KeyProperties.DIGEST_SHA256)
          .setUserAuthenticationRequired(false)

        if (challengeBytes != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          base.setAttestationChallenge(challengeBytes)
        }

        var generated = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          try {
            generator.initialize(base.setIsStrongBoxBacked(true).build())
            generator.generateKeyPair()
            generated = true
          } catch (_: Exception) {
            // StrongBox is optional; retry using the ordinary Android Keystore.
          }
        }
        if (!generated) {
          try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) base.setIsStrongBoxBacked(false)
            generator.initialize(base.build())
            generator.generateKeyPair()
            generated = true
          } catch (attestationError: Exception) {
            if (challengeBytes == null) throw attestationError
            val fallback = KeyGenParameterSpec.Builder(
              KEY_ALIAS,
              KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
            )
              .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
              .setDigests(KeyProperties.DIGEST_SHA256)
              .setUserAuthenticationRequired(false)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) fallback.setIsStrongBoxBacked(false)
            generator.initialize(fallback.build())
            generator.generateKeyPair()
          }
        }
      }

      // Reload after key generation: some Android Keystore providers retain a
      // stale KeyStore view until it is loaded again.
      store.load(null)
      val privateKey = store.getKey(KEY_ALIAS, null) as? java.security.PrivateKey
        ?: throw IllegalStateException("Device signing key is unavailable.")
      val certificate = store.getCertificate(KEY_ALIAS)
        ?: throw IllegalStateException("Device signing certificate is unavailable.")
      val publicKey = certificate.publicKey
      // Hardware-backed metadata is informational only. Some OEM Keystore
      // providers cannot expose KeyInfo even though signing itself works.
      val hardwareBacked = runCatching {
        KeyFactory.getInstance(privateKey.algorithm, ANDROID_KEYSTORE)
          .getKeySpec(privateKey, KeyInfo::class.java).isInsideSecureHardware
      }.getOrDefault(false)
      val publicKeyBase64 = Base64.encodeToString(publicKey.encoded, Base64.NO_WRAP)
      val pemBody = publicKeyBase64.chunked(64).joinToString("\n")
      val deviceId = MessageDigest.getInstance("SHA-256").digest(publicKey.encoded)
        .joinToString("") { "%02x".format(it) }
      val chain = (store.getCertificateChain(KEY_ALIAS) ?: emptyArray()).map {
        Base64.encodeToString(it.encoded, Base64.NO_WRAP)
      }
      mapOf(
        "publicKeyPem" to "-----BEGIN PUBLIC KEY-----\n" + pemBody + "\n-----END PUBLIC KEY-----",
        "publicKeyBase64" to publicKeyBase64,
        "deviceId" to deviceId,
        "hardwareBacked" to hardwareBacked,
        "attestationChain" to chain,
        "keyAlias" to KEY_ALIAS
      )
    }

    AsyncFunction("sign") { payload: String ->
      require(payload.isNotBlank()) { "Payload cannot be empty." }
      val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
      val privateKey = store.getKey(KEY_ALIAS, null) as? java.security.PrivateKey
        ?: throw IllegalStateException("Device key has not been created.")
      val signer = Signature.getInstance("SHA256withECDSA")
      signer.initSign(privateKey)
      signer.update(payload.toByteArray(Charsets.UTF_8))
      Base64.encodeToString(signer.sign(), Base64.NO_WRAP)
    }

    AsyncFunction("getKeyStatus") {
      val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
      if (!store.containsAlias(KEY_ALIAS)) {
        mapOf("registered" to false, "hardwareBacked" to false, "strongBoxBacked" to false)
      } else {
        store.load(null)
        val privateKey = store.getKey(KEY_ALIAS, null) as? java.security.PrivateKey
          ?: throw IllegalStateException("Device signing key is unavailable.")
        val publicKey = store.getCertificate(KEY_ALIAS)?.publicKey
          ?: throw IllegalStateException("Device signing certificate is unavailable.")
        val hardwareBacked = runCatching {
          KeyFactory.getInstance(privateKey.algorithm, ANDROID_KEYSTORE)
            .getKeySpec(privateKey, KeyInfo::class.java).isInsideSecureHardware
        }.getOrDefault(false)
        val deviceId = MessageDigest.getInstance("SHA-256").digest(publicKey.encoded)
          .joinToString("") { "%02x".format(it) }
        mapOf(
          "registered" to true,
          "deviceId" to deviceId,
          "hardwareBacked" to hardwareBacked,
        )
      }
    }

    AsyncFunction("deleteKey") {
      val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
      if (store.containsAlias(KEY_ALIAS)) store.deleteEntry(KEY_ALIAS)
      true
    }
  }
}
