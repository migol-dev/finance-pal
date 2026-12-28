package app.financepal.com.widgets.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import java.util.concurrent.TimeUnit

/**
 * Daily midnight refresh worker keeping credit card countdowns, upcoming fixed bills,
 * and investment maturity labels accurate even when the user hasn't opened the app.
 */
class WidgetMidnightRefreshWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        WidgetUpdateDispatcher.refreshAllHandler?.invoke(applicationContext)
        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "fp_widget_daily_refresh"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<WidgetMidnightRefreshWorker>(12, TimeUnit.HOURS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }
    }
}
