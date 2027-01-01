package app.financepal.com.widgets.bridge

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.WidgetCloudAuth
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.gson.Gson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Decoupled registry so Fase 4 compiles cleanly before Fase 5 registers all 8 Glance receivers.
 */
object WidgetUpdateDispatcher {
    var refreshAllHandler: ((Context) -> Int)? = null
    var refreshSingleHandler: ((Context, Int, String) -> Unit)? = null
    var receiverClassResolver: ((String) -> Class<*>?)? = null
    var activeWidgetListingHandler: ((Context) -> List<WidgetInstanceConfig>)? = null

    @Volatile
    private var activePlugin: FinanceWidgetsPlugin? = null

    fun attachPlugin(plugin: FinanceWidgetsPlugin?) {
        activePlugin = plugin
    }

    fun notifyActionQueued(count: Int) {
        activePlugin?.emitActionQueued(count)
    }

    fun notifyConfigChanged(appWidgetId: Int) {
        activePlugin?.emitConfigChanged(appWidgetId)
    }
}

@CapacitorPlugin(name = "FinanceWidgets")
class FinanceWidgetsPlugin : Plugin() {
    private val gson = Gson()
    private val ioScope = CoroutineScope(Dispatchers.IO)

    override fun load() {
        super.load()
        WidgetUpdateDispatcher.attachPlugin(this)
        WidgetRegistry.syncSystemWidgetPreviews(context)
    }

    override fun handleOnDestroy() {
        WidgetUpdateDispatcher.attachPlugin(null)
        super.handleOnDestroy()
    }

    fun emitActionQueued(count: Int) {
        notifyListeners("widgetActionQueued", JSObject().put("count", count))
    }

    fun emitConfigChanged(appWidgetId: Int) {
        notifyListeners("widgetConfigChanged", JSObject().put("appWidgetId", appWidgetId))
    }

    @PluginMethod
    fun syncSnapshot(call: PluginCall) {
        val snapObj = call.getObject("snapshot")
        if (snapObj == null) {
            call.reject("Missing snapshot payload")
            return
        }
        ioScope.launch {
            try {
                val snapshot = gson.fromJson(snapObj.toString(), WidgetDomainSnapshot::class.java)
                WidgetEncryptedStore.saveSnapshot(context, snapshot)
                val updatedCount = WidgetUpdateDispatcher.refreshAllHandler?.invoke(context) ?: 0
                call.resolve(JSObject().put("updatedCount", updatedCount))
            } catch (err: Exception) {
                call.reject("Failed to sync widget snapshot: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun clearSnapshot(call: PluginCall) {
        ioScope.launch {
            WidgetEncryptedStore.clearAllFinancialData(context)
            WidgetUpdateDispatcher.refreshAllHandler?.invoke(context)
            call.resolve()
        }
    }

    @PluginMethod
    fun syncCloudAuth(call: PluginCall) {
        val authObj = call.getObject("auth")
        ioScope.launch {
            if (authObj == null) {
                WidgetEncryptedStore.clearCloudAuth(context)
                call.resolve()
                return@launch
            }
            try {
                val auth = gson.fromJson(authObj.toString(), WidgetCloudAuth::class.java)
                WidgetEncryptedStore.saveCloudAuth(context, auth)
                call.resolve()
            } catch (err: Exception) {
                call.reject("Failed to persist cloud auth: ${err.message}")
            }
        }
    }

    @PluginMethod
    fun listActiveWidgets(call: PluginCall) {
        ioScope.launch {
            val manager = AppWidgetManager.getInstance(context)
            val pinSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported
            val list = WidgetUpdateDispatcher.activeWidgetListingHandler?.invoke(context)
                ?: WidgetEncryptedStore.loadAllConfigs(context).values.toList()
            val arr = JSArray()
            for (cfg in list) {
                arr.put(JSObject(gson.toJson(cfg)))
            }
            call.resolve(
                JSObject()
                    .put("widgets", arr)
                    .put("pinSupported", pinSupported),
            )
        }
    }

    @PluginMethod
    fun updateWidgetConfig(call: PluginCall) {
        val cfgObj = call.getObject("config")
        if (cfgObj == null) {
            call.reject("Missing config payload")
            return
        }
        ioScope.launch {
            val cfg = gson.fromJson(cfgObj.toString(), WidgetInstanceConfig::class.java)
            WidgetEncryptedStore.saveConfig(context, cfg)
            WidgetUpdateDispatcher.refreshSingleHandler?.invoke(context, cfg.appWidgetId, cfg.family)
            call.resolve()
        }
    }

    @PluginMethod
    fun requestPinWidget(call: PluginCall) {
        val family = call.getString("family") ?: "liquidity_pulse"
        val presetObj = call.getObject("presetConfig")
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.resolve(JSObject().put("requested", false))
            return
        }
        val manager = AppWidgetManager.getInstance(context)
        val receiverClass = WidgetUpdateDispatcher.receiverClassResolver?.invoke(family)
        if (!manager.isRequestPinAppWidgetSupported || receiverClass == null) {
            call.resolve(JSObject().put("requested", false))
            return
        }
        if (presetObj != null) {
            val preset = gson.fromJson(presetObj.toString(), WidgetInstanceConfig::class.java)
                .copy(appWidgetId = -1, family = family)
            WidgetEncryptedStore.savePendingPinPreset(context, preset)
        }
        val requested = manager.requestPinAppWidget(ComponentName(context, receiverClass), null, null)
        call.resolve(JSObject().put("requested", requested))
    }

    @PluginMethod
    fun consumePendingActions(call: PluginCall) {
        ioScope.launch {
            val actions = WidgetEncryptedStore.loadPendingActions(context)
            val arr = JSArray()
            for (act in actions) {
                arr.put(JSObject(gson.toJson(act)))
            }
            call.resolve(JSObject().put("actions", arr))
        }
    }

    @PluginMethod
    fun acknowledgeActions(call: PluginCall) {
        val idsArray = call.getArray("actionIds")
        val ids = mutableSetOf<String>()
        if (idsArray != null) {
            for (i in 0 until idsArray.length()) {
                val item = idsArray.optString(i)
                if (!item.isNullOrBlank()) ids.add(item)
            }
        }
        ioScope.launch {
            WidgetEncryptedStore.acknowledgeActions(context, ids)
            call.resolve()
        }
    }
}
