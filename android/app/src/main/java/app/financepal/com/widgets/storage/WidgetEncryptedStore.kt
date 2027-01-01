package app.financepal.com.widgets.storage

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import androidx.work.WorkManager
import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.WidgetCloudAuth
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.io.File
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-backed encrypted storage (AndroidKeyStore AES-256-GCM) for Finance Pal widgets.
 * Zero financial data is ever written to disk in plaintext.
 */
object WidgetEncryptedStore {
    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    private const val KEY_ALIAS = "fp_widgets_aes256_key_v1"
    private const val CIPHER_TRANSFORM = "AES/GCM/NoPadding"
    private const val GCM_IV_LENGTH = 12
    private const val GCM_TAG_BITS = 128

    private const val FILE_SNAPSHOT = "widget_snapshot.enc"
    private const val FILE_CONFIGS = "widget_configs.enc"
    private const val FILE_QUEUE = "widget_pending_queue.enc"
    private const val FILE_PENDING_PIN_CONFIG = "widget_pending_pin.enc"
    private const val FILE_CLOUD_AUTH = "widget_cloud_auth.enc"
    const val CLOUD_SYNC_WORK_NAME = "fp_widget_cloud_sync"

    private val gson = Gson()
    private val lock = Any()

    @Volatile
    private var cachedSnapshot: WidgetDomainSnapshot? = null

    @Volatile
    private var snapshotLoaded = false

    @Volatile
    private var cachedConfigs: Map<Int, WidgetInstanceConfig>? = null

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) return existing.secretKey

        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGen.init(spec)
        return keyGen.generateKey()
    }

    private fun writeEncrypted(context: Context, fileName: String, json: String) {
        val cipher = Cipher.getInstance(CIPHER_TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        val target = File(context.filesDir, fileName)
        val tmp = File(context.filesDir, "$fileName.tmp")
        tmp.outputStream().use { out ->
            out.write(iv)
            out.write(ciphertext)
        }
        if (!tmp.renameTo(target)) {
            target.writeBytes(iv + ciphertext)
            tmp.delete()
        }
    }

    private fun readEncrypted(context: Context, fileName: String): String? {
        val target = File(context.filesDir, fileName)
        if (!target.exists()) return null
        return try {
            val raw = target.readBytes()
            if (raw.size <= GCM_IV_LENGTH) return null
            val iv = raw.copyOfRange(0, GCM_IV_LENGTH)
            val body = raw.copyOfRange(GCM_IV_LENGTH, raw.size)
            val cipher = Cipher.getInstance(CIPHER_TRANSFORM)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(body), Charsets.UTF_8)
        } catch (err: Exception) {
            Log.e("WidgetEncryptedStore", "readEncrypted($fileName) failed", err)
            null
        }
    }

    fun saveSnapshot(context: Context, snapshot: WidgetDomainSnapshot) = synchronized(lock) {
        writeEncrypted(context, FILE_SNAPSHOT, gson.toJson(snapshot))
        cachedSnapshot = snapshot
        snapshotLoaded = true
    }

    fun loadSnapshot(context: Context): WidgetDomainSnapshot? {
        if (snapshotLoaded) return cachedSnapshot
        return synchronized(lock) {
            if (snapshotLoaded) return@synchronized cachedSnapshot
            val json = readEncrypted(context, FILE_SNAPSHOT)
            val parsed = if (json != null) {
                try {
                    gson.fromJson(json, WidgetDomainSnapshot::class.java)
                } catch (err: Exception) {
                    Log.e("WidgetEncryptedStore", "loadSnapshot Gson failed", err)
                    null
                }
            } else null
            cachedSnapshot = parsed
            snapshotLoaded = true
            parsed
        }
    }

    fun clearAllFinancialData(context: Context) = synchronized(lock) {
        File(context.filesDir, FILE_SNAPSHOT).delete()
        File(context.filesDir, FILE_QUEUE).delete()
        File(context.filesDir, FILE_PENDING_PIN_CONFIG).delete()
        File(context.filesDir, FILE_CLOUD_AUTH).delete()
        try {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(CLOUD_SYNC_WORK_NAME)
        } catch (_: Exception) {
            // Ignore in unit tests without WorkManager initialization.
        }
        cachedSnapshot = null
        snapshotLoaded = true
    }

    fun saveCloudAuth(context: Context, auth: WidgetCloudAuth) = synchronized(lock) {
        writeEncrypted(context, FILE_CLOUD_AUTH, gson.toJson(auth))
    }

    fun loadCloudAuth(context: Context): WidgetCloudAuth? = synchronized(lock) {
        val json = readEncrypted(context, FILE_CLOUD_AUTH) ?: return null
        return try {
            gson.fromJson(json, WidgetCloudAuth::class.java)
        } catch (_: Exception) {
            null
        }
    }

    fun clearCloudAuth(context: Context) = synchronized(lock) {
        File(context.filesDir, FILE_CLOUD_AUTH).delete()
        try {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(CLOUD_SYNC_WORK_NAME)
        } catch (_: Exception) {
            // Ignore in unit tests without WorkManager initialization.
        }
    }

    fun loadAllConfigs(context: Context): Map<Int, WidgetInstanceConfig> {
        cachedConfigs?.let { return it }
        return synchronized(lock) {
            cachedConfigs?.let { return@synchronized it }
            val json = readEncrypted(context, FILE_CONFIGS)
            val parsed = if (json != null) {
                try {
                    val type = object : TypeToken<Map<String, WidgetInstanceConfig>>() {}.type
                    val raw: Map<String, WidgetInstanceConfig> = gson.fromJson(json, type) ?: emptyMap()
                    raw.mapNotNull { (k, v) -> k.toIntOrNull()?.let { it to v } }.toMap()
                } catch (_: Exception) {
                    emptyMap()
                }
            } else emptyMap()
            cachedConfigs = parsed
            parsed
        }
    }

    fun getConfig(context: Context, appWidgetId: Int, defaultFamily: String): WidgetInstanceConfig {
        val existing = loadAllConfigs(context)[appWidgetId]
        if (existing != null) return existing
        return WidgetInstanceConfig(appWidgetId = appWidgetId, family = defaultFamily)
    }

    fun saveConfig(context: Context, config: WidgetInstanceConfig) = synchronized(lock) {
        val map = loadAllConfigs(context).toMutableMap()
        map[config.appWidgetId] = config
        val strMap = map.mapKeys { it.key.toString() }
        writeEncrypted(context, FILE_CONFIGS, gson.toJson(strMap))
        cachedConfigs = map.toMap()
    }

    fun removeConfig(context: Context, appWidgetId: Int) = synchronized(lock) {
        val map = loadAllConfigs(context).toMutableMap()
        map.remove(appWidgetId)
        val strMap = map.mapKeys { it.key.toString() }
        writeEncrypted(context, FILE_CONFIGS, gson.toJson(strMap))
        cachedConfigs = map.toMap()
    }

    fun togglePrivacyMask(context: Context, appWidgetId: Int, defaultFamily: String): WidgetInstanceConfig {
        val current = getConfig(context, appWidgetId, defaultFamily)
        val next = current.copy(
            isMasked = !current.isMasked,
            privacyLevel = if (!current.isMasked) "masked_toggle" else "visible",
        )
        saveConfig(context, next)
        return next
    }

    fun savePendingPinPreset(context: Context, preset: WidgetInstanceConfig) = synchronized(lock) {
        writeEncrypted(context, FILE_PENDING_PIN_CONFIG, gson.toJson(preset))
    }

    fun consumePendingPinPreset(context: Context): WidgetInstanceConfig? = synchronized(lock) {
        val json = readEncrypted(context, FILE_PENDING_PIN_CONFIG) ?: return null
        File(context.filesDir, FILE_PENDING_PIN_CONFIG).delete()
        return try {
            gson.fromJson(json, WidgetInstanceConfig::class.java)
        } catch (_: Exception) {
            null
        }
    }

    fun enqueueAction(context: Context, action: PendingWidgetAction): WidgetDomainSnapshot? = synchronized(lock) {
        val normalizedId = if (action.actionId.isBlank()) UUID.randomUUID().toString() else action.actionId
        val normalizedPayload = if (action.kind == "create_transaction" && action.payload.txId.isNullOrBlank()) {
            action.payload.copy(txId = normalizedId)
        } else {
            action.payload
        }
        val normalized = action.copy(actionId = normalizedId, payload = normalizedPayload)
        val queue = loadPendingActions(context).toMutableList()
        queue.add(normalized)
        writeEncrypted(context, FILE_QUEUE, gson.toJson(queue))

        val cur = loadSnapshot(context) ?: return null
        val patched = OptimisticSnapshotPatcher.apply(cur, normalized)
        saveSnapshot(context, patched)
        return patched
    }

    fun markActionsSyncedToCloud(context: Context, actionIds: Set<String>) = synchronized(lock) {
        if (actionIds.isEmpty()) return@synchronized
        val updated = loadPendingActions(context).map { action ->
            if (action.actionId in actionIds) action.copy(syncedToCloud = true) else action
        }
        writeEncrypted(context, FILE_QUEUE, gson.toJson(updated))
    }

    fun loadPendingActions(context: Context): List<PendingWidgetAction> = synchronized(lock) {
        val json = readEncrypted(context, FILE_QUEUE) ?: return emptyList()
        return try {
            val type = object : TypeToken<List<PendingWidgetAction>>() {}.type
            gson.fromJson(json, type) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun acknowledgeActions(context: Context, actionIds: Set<String>) = synchronized(lock) {
        val remaining = loadPendingActions(context).filterNot { it.actionId in actionIds }
        writeEncrypted(context, FILE_QUEUE, gson.toJson(remaining))
    }
}
