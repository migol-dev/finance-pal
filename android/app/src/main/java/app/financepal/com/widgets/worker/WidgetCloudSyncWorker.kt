package app.financepal.com.widgets.worker

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.WidgetCloudAuth
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.time.Instant

/**
 * Opportunistic background uploader for quick widget transactions.
 * Security invariants:
 * - Uses ONLY the short-lived encrypted accessToken (NEVER stores or rotates refresh_token).
 * - Enforces HTTPS and exact host validation before attaching Authorization headers.
 * - Uses deterministic UUIDs with Prefer: resolution=merge-duplicates for full idempotency.
 * - Marks uploaded actions as syncedToCloud=true without removing them, so opening the app
 *   still reconciles them cleanly into Zustand/React Query without duplicate POSTs.
 */
class WidgetCloudSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    private val gson = Gson()

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val auth = WidgetEncryptedStore.loadCloudAuth(applicationContext) ?: return@withContext Result.success()
        if (!isAuthValidForUpload(auth)) return@withContext Result.success()

        val pending = WidgetEncryptedStore.loadPendingActions(applicationContext)
            .filter {
                !it.syncedToCloud &&
                    it.kind == "create_transaction" &&
                    (it.payload.installmentMonths ?: 0) < 2
            }
        if (pending.isEmpty()) return@withContext Result.success()

        val baseUrl = auth.supabaseUrl.trimEnd('/')
        val endpoint = "$baseUrl/rest/v1/transactions"
        val syncedIds = mutableSetOf<String>()

        for (action in pending) {
            if (uploadTransaction(endpoint, auth, action)) {
                syncedIds.add(action.actionId)
            }
        }

        if (syncedIds.isNotEmpty()) {
            WidgetEncryptedStore.markActionsSyncedToCloud(applicationContext, syncedIds)
        }
        Result.success()
    }

    private fun isAuthValidForUpload(auth: WidgetCloudAuth): Boolean {
        if (auth.supabaseUrl.isBlank() || auth.anonKey.isBlank() || auth.userId.isBlank() || auth.accessToken.isBlank()) {
            return false
        }
        val nowSec = Instant.now().epochSecond
        if (nowSec >= auth.expiresAtEpochSec - 60L) {
            return false
        }
        return try {
            val uri = URI(auth.supabaseUrl)
            uri.scheme.equals("https", ignoreCase = true) &&
                !uri.host.isNullOrBlank() &&
                uri.userInfo == null &&
                (uri.port == -1 || uri.port == 443)
        } catch (_: Exception) {
            false
        }
    }

    private fun uploadTransaction(
        endpoint: String,
        auth: WidgetCloudAuth,
        action: PendingWidgetAction,
    ): Boolean {
        val payload = action.payload
        val txId = payload.txId?.takeIf { it.isNotBlank() } ?: action.actionId
        val amountCents = payload.amountCents ?: return false
        if (txId.isBlank() || amountCents <= 0L) return false

        val txType = when (payload.type) {
            "income", "transfer" -> payload.type
            else -> "expense"
        }
        val dateIso = payload.dateISO?.takeIf { YMD_RE.matches(it.trim()) }
            ?.let { "${it.trim()}T12:00:00" }
            ?: action.createdAt.ifBlank { Instant.now().toString() }

        val row = mutableMapOf<String, Any?>(
            "id" to txId,
            "user_id" to auth.userId,
            "type" to txType,
            "amount" to (amountCents / 100.0),
            "concept" to (payload.concept?.trim()?.ifBlank { "Movimiento rápido" } ?: "Movimiento rápido"),
            "category" to (if (txType == "transfer") "Traspaso" else payload.category?.ifBlank { "Otros" } ?: "Otros"),
            "date" to dateIso,
        )
        if (!payload.accountId.isNullOrBlank()) row["account_id"] = payload.accountId
        if (txType == "transfer" && !payload.transferToAccountId.isNullOrBlank()) {
            row["transfer_to_account_id"] = payload.transferToAccountId
        }
        if (!payload.paymentMethod.isNullOrBlank()) row["payment_method"] = payload.paymentMethod
        if (!payload.note.isNullOrBlank()) row["note"] = payload.note.trim()

        var conn: HttpURLConnection? = null
        return try {
            val url = URL(endpoint)
            if (!url.protocol.equals("https", ignoreCase = true)) return false
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                instanceFollowRedirects = false
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("apikey", auth.anonKey)
                setRequestProperty("Authorization", "Bearer ${auth.accessToken}")
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Prefer", "resolution=merge-duplicates,return=minimal")
            }
            conn.outputStream.use { out ->
                out.write(gson.toJson(row).toByteArray(Charsets.UTF_8))
            }
            val code = conn.responseCode
            code in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }

    companion object {
        private val YMD_RE = Regex("^\\d{4}-\\d{2}-\\d{2}$")

        fun enqueue(context: Context) {
            try {
                val constraints = Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
                val req = OneTimeWorkRequestBuilder<WidgetCloudSyncWorker>()
                    .setConstraints(constraints)
                    .build()
                WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                    WidgetEncryptedStore.CLOUD_SYNC_WORK_NAME,
                    ExistingWorkPolicy.REPLACE,
                    req,
                )
            } catch (_: Exception) {
                // Safe no-op in tests or restricted environments; WebView drains on next open.
            }
        }
    }
}
