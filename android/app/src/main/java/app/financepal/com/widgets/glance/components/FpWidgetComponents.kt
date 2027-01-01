package app.financepal.com.widgets.glance.components

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.currentState
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ColumnScope
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.ContentScale
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.MainActivity
import app.financepal.com.R
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.PendingWidgetActionPayload
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import app.financepal.com.widgets.worker.WidgetCloudSyncWorker
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.FpWidgetTheme
import app.financepal.com.widgets.ui.WidgetQuickCaptureActivity
import java.time.Instant
import java.util.UUID

val KEY_WIDGET_ID = ActionParameters.Key<Int>("fp_widget_id")
val KEY_FAMILY = ActionParameters.Key<String>("fp_family")
val KEY_GOAL_ID = ActionParameters.Key<String>("fp_goal_id")
val KEY_AMOUNT_CENTS = ActionParameters.Key<Long>("fp_amount_cents")
val KEY_FIXED_ID = ActionParameters.Key<String>("fp_fixed_id")
val KEY_DUE_ISO = ActionParameters.Key<String>("fp_due_iso")
val KEY_ACCOUNT_ID = ActionParameters.Key<String>("fp_account_id")
val KEY_PRESET_CONCEPT = ActionParameters.Key<String>("fp_preset_concept")
val KEY_PRESET_CATEGORY = ActionParameters.Key<String>("fp_preset_category")
val KEY_PRESET_TYPE = ActionParameters.Key<String>("fp_preset_type")
val KEY_TRANSFER_TO_ACCOUNT_ID = ActionParameters.Key<String>("fp_transfer_to_account_id")

fun openAppAction(route: String, query: String? = null): Action {
    val uriStr = buildString {
        append("app.financepal.com://widget/open?route=").append(Uri.encode(route))
        if (!query.isNullOrBlank()) append("&").append(query)
    }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uriStr)).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    return actionStartActivity(intent)
}

fun openMainAppAction(context: Context): Action {
    val intent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    return actionStartActivity(intent)
}

fun openQuickCaptureAction(
    context: Context,
    mode: String = "expense",
    goalId: String? = null,
    accountId: String? = null,
    toAccountId: String? = null,
    category: String? = null,
    concept: String? = null,
    amountCents: Long? = null,
): Action {
    val intent = Intent(context, WidgetQuickCaptureActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra(WidgetQuickCaptureActivity.EXTRA_MODE, mode)
        if (!goalId.isNullOrBlank()) putExtra(WidgetQuickCaptureActivity.EXTRA_GOAL_ID, goalId)
        if (!accountId.isNullOrBlank()) putExtra(WidgetQuickCaptureActivity.EXTRA_ACCOUNT_ID, accountId)
        if (!toAccountId.isNullOrBlank()) putExtra(WidgetQuickCaptureActivity.EXTRA_TO_ACCOUNT_ID, toAccountId)
        if (!category.isNullOrBlank()) putExtra(WidgetQuickCaptureActivity.EXTRA_CATEGORY, category)
        if (!concept.isNullOrBlank()) putExtra(WidgetQuickCaptureActivity.EXTRA_CONCEPT, concept)
        if (amountCents != null && amountCents > 0L) {
            putExtra(WidgetQuickCaptureActivity.EXTRA_AMOUNT_CENTS, amountCents)
        }
    }
    return actionStartActivity(intent)
}

abstract class FpBaseWidgetReceiver : GlanceAppWidgetReceiver() {
    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        WidgetRegistry.install()
        val family = WidgetRegistry.detectFamilyForWidgetId(context, appWidgetId) ?: return
        val wDp = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 184).coerceAtLeast(56)
        val hDp = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 125).coerceAtLeast(56)
        val current = WidgetEncryptedStore.getConfig(context, appWidgetId, family)
        if (current.widthDp != wDp || current.heightDp != hDp) {
            WidgetEncryptedStore.saveConfig(context, current.copy(widthDp = wDp, heightDp = hDp))
        }
        WidgetUpdateDispatcher.refreshSingleHandler?.invoke(context, appWidgetId, family)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        super.onDeleted(context, appWidgetIds)
        for (id in appWidgetIds) {
            WidgetEncryptedStore.removeConfig(context, id)
        }
    }
}

class FpPrivacyToggleAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        val manager = GlanceAppWidgetManager(context)
        WidgetRegistry.install()
        val appWidgetId = parameters[KEY_WIDGET_ID] ?: manager.getAppWidgetId(glanceId)
        val family = parameters[KEY_FAMILY] ?: "liquidity_pulse"
        WidgetEncryptedStore.togglePrivacyMask(context, appWidgetId, family)
        WidgetUpdateDispatcher.refreshSingleHandler?.invoke(context, appWidgetId, family)
        WidgetUpdateDispatcher.notifyConfigChanged(appWidgetId)
    }
}

class FpQuickGoalContributeAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        val goalId = parameters[KEY_GOAL_ID] ?: return
        val amountCents = parameters[KEY_AMOUNT_CENTS] ?: return
        if (amountCents <= 0L) return
        WidgetRegistry.install()
        val action = PendingWidgetAction(
            actionId = UUID.randomUUID().toString(),
            createdAt = Instant.now().toString(),
            kind = "contribute_goal",
            payload = PendingWidgetActionPayload(goalId = goalId, amountCents = amountCents),
        )
        WidgetEncryptedStore.enqueueAction(context, action)
        WidgetCloudSyncWorker.enqueue(context)
        WidgetUpdateDispatcher.refreshAllHandler?.invoke(context)
        WidgetUpdateDispatcher.notifyActionQueued(WidgetEncryptedStore.loadPendingActions(context).size)
    }
}

class FpMarkFixedPaidAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        val fixedId = parameters[KEY_FIXED_ID] ?: return
        val dueISO = parameters[KEY_DUE_ISO] ?: return
        WidgetRegistry.install()
        val action = PendingWidgetAction(
            actionId = UUID.randomUUID().toString(),
            createdAt = Instant.now().toString(),
            kind = "record_fixed_item",
            payload = PendingWidgetActionPayload(fixedId = fixedId, dueISO = dueISO),
        )
        WidgetEncryptedStore.enqueueAction(context, action)
        WidgetCloudSyncWorker.enqueue(context)
        WidgetUpdateDispatcher.refreshAllHandler?.invoke(context)
        WidgetUpdateDispatcher.notifyActionQueued(WidgetEncryptedStore.loadPendingActions(context).size)
    }
}

class FpCreditYieldAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        val accountId = parameters[KEY_ACCOUNT_ID] ?: return
        val amountCents = parameters[KEY_AMOUNT_CENTS] ?: return
        if (amountCents <= 0L) return
        WidgetRegistry.install()
        val action = PendingWidgetAction(
            actionId = UUID.randomUUID().toString(),
            createdAt = Instant.now().toString(),
            kind = "credit_investment_yield",
            payload = PendingWidgetActionPayload(accountId = accountId, amountCents = amountCents),
        )
        WidgetEncryptedStore.enqueueAction(context, action)
        WidgetCloudSyncWorker.enqueue(context)
        WidgetUpdateDispatcher.refreshAllHandler?.invoke(context)
        WidgetUpdateDispatcher.notifyActionQueued(WidgetEncryptedStore.loadPendingActions(context).size)
    }
}

class FpQuickPresetAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        val amountCents = parameters[KEY_AMOUNT_CENTS] ?: return
        val concept = parameters[KEY_PRESET_CONCEPT] ?: "Movimiento rápido"
        val category = parameters[KEY_PRESET_CATEGORY] ?: "Otros"
        val type = parameters[KEY_PRESET_TYPE] ?: "expense"
        val accountId = parameters[KEY_ACCOUNT_ID]
        val transferToAccountId = parameters[KEY_TRANSFER_TO_ACCOUNT_ID]
        WidgetRegistry.install()
        val action = PendingWidgetAction(
            actionId = UUID.randomUUID().toString(),
            createdAt = Instant.now().toString(),
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = type,
                amountCents = amountCents,
                concept = concept,
                category = category,
                accountId = accountId,
                transferToAccountId = transferToAccountId,
            ),
        )
        WidgetEncryptedStore.enqueueAction(context, action)
        WidgetCloudSyncWorker.enqueue(context)
        WidgetUpdateDispatcher.refreshAllHandler?.invoke(context)
        WidgetUpdateDispatcher.notifyActionQueued(WidgetEncryptedStore.loadPendingActions(context).size)
    }
}

@Composable
fun FpWidgetSurface(
    palette: FpWidgetPalette,
    padding: Dp = 14.dp,
    verticalAlignment: Alignment.Vertical = Alignment.CenterVertically,
    backgroundColor: Color = palette.surface,
    onClick: Action? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val baseMod = GlanceModifier
        .fillMaxSize()
        .cornerRadius(24.dp)
        .background(
            imageProvider = ImageProvider(R.drawable.fp_glance_surface_r24),
            contentScale = ContentScale.FillBounds,
            colorFilter = ColorFilter.tint(ColorProvider(backgroundColor)),
        )
        .padding(padding)
    val finalMod = if (onClick != null) baseMod.clickable(onClick) else baseMod
    Column(modifier = finalMod, verticalAlignment = verticalAlignment, content = content)
}

@Composable
fun FpPrivacyIconButton(
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    size: Dp = 30.dp,
) {
    val iconRes = if (config.isMasked) R.drawable.ic_fp_eye_off else R.drawable.ic_fp_eye
    val desc = if (config.isMasked) "Mostrar saldos" else "Ocultar saldos"
    Box(
        modifier = GlanceModifier
            .size(size)
            .cornerRadius(10.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_icon_r10),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(palette.surfaceSubtle)),
            )
            .clickable(
                actionRunCallback<FpPrivacyToggleAction>(
                    actionParametersOf(
                        KEY_WIDGET_ID to config.appWidgetId,
                        KEY_FAMILY to config.family,
                    ),
                ),
            ),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            provider = ImageProvider(iconRes),
            contentDescription = desc,
            colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
            modifier = GlanceModifier.size(15.dp),
        )
    }
}

@Composable
fun FpPrivacyToggleChip(
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
) {
    FpPrivacyIconButton(config = config, palette = palette)
}

@Composable
fun FpCompactIconButton(
    iconRes: Int,
    contentDescription: String,
    fg: Color,
    bg: Color,
    action: Action,
    size: Dp = 32.dp,
) {
    Box(
        modifier = GlanceModifier
            .size(size)
            .cornerRadius(10.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_icon_r10),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(bg)),
            )
            .clickable(action),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            provider = ImageProvider(iconRes),
            contentDescription = contentDescription,
            colorFilter = ColorFilter.tint(ColorProvider(fg)),
            modifier = GlanceModifier.size(16.dp),
        )
    }
}

@Composable
fun FpIconActionTile(
    label: String,
    subtitle: String? = null,
    iconRes: Int,
    fg: Color,
    bg: Color,
    action: Action,
    horizontal: Boolean = false,
    compact: Boolean = false,
    modifier: GlanceModifier = GlanceModifier,
) {
    val radius = if (compact) 10.dp else 14.dp
    val bgRes = if (compact) R.drawable.fp_glance_icon_r10 else R.drawable.fp_glance_tile_r14
    val tileMod = modifier
        .cornerRadius(radius)
        .background(
            imageProvider = ImageProvider(bgRes),
            contentScale = ContentScale.FillBounds,
            colorFilter = ColorFilter.tint(ColorProvider(bg)),
        )
        .clickable(action)
        .padding(
            horizontal = if (compact) 4.dp else 10.dp,
            vertical = if (compact) 5.dp else 8.dp,
        )
    val labelSize = if (compact) 9.sp else 11.sp
    val subtitleSize = if (compact) 8.sp else 9.sp
    val iconSize = if (compact) 14.dp else 16.dp

    if (horizontal) {
        Row(
            modifier = tileMod,
            verticalAlignment = Alignment.CenterVertically,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Image(
                provider = ImageProvider(iconRes),
                contentDescription = null,
                colorFilter = ColorFilter.tint(ColorProvider(fg)),
                modifier = GlanceModifier.size(iconSize - 1.dp),
            )
            Spacer(GlanceModifier.width(if (compact) 4.dp else 6.dp))
            Column {
                Text(
                    text = label,
                    style = TextStyle(color = ColorProvider(fg), fontSize = labelSize, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        text = subtitle,
                        style = TextStyle(color = ColorProvider(fg), fontSize = subtitleSize, fontWeight = FontWeight.Medium),
                        maxLines = 1,
                    )
                }
            }
        }
    } else {
        Column(
            modifier = tileMod,
            verticalAlignment = Alignment.CenterVertically,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Image(
                provider = ImageProvider(iconRes),
                contentDescription = null,
                colorFilter = ColorFilter.tint(ColorProvider(fg)),
                modifier = GlanceModifier.size(iconSize),
            )
            Spacer(GlanceModifier.height(if (compact) 2.dp else 3.dp))
            Text(
                text = label,
                style = TextStyle(color = ColorProvider(fg), fontSize = labelSize, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    style = TextStyle(color = ColorProvider(fg), fontSize = subtitleSize, fontWeight = FontWeight.Medium),
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
fun FpStatusPill(
    text: String,
    palette: FpWidgetPalette,
    tone: String = "ok",
) {
    val (fg, bg) = FpWidgetTheme.statusColors(palette, tone)
    Box(
        modifier = GlanceModifier
            .cornerRadius(999.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_pill_full),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(bg)),
            )
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) {
        Text(
            text = text,
            style = TextStyle(color = ColorProvider(fg), fontSize = 10.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
    }
}

@Composable
fun FpActionButton(
    text: String,
    palette: FpWidgetPalette,
    action: Action,
    filled: Boolean = true,
    modifier: GlanceModifier = GlanceModifier,
    bgColor: Color? = null,
    fgColor: Color? = null,
    iconRes: Int? = null,
) {
    val bg = bgColor ?: if (filled) palette.primary else palette.surfaceSubtle
    val fg = fgColor ?: if (filled) palette.onPrimary else palette.onSurface
    Box(
        modifier = modifier
            .cornerRadius(12.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_btn_r12),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(bg)),
            )
            .clickable(action)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (iconRes != null) {
                Image(
                    provider = ImageProvider(iconRes),
                    contentDescription = null,
                    colorFilter = ColorFilter.tint(ColorProvider(fg)),
                    modifier = GlanceModifier.size(14.dp),
                )
                Spacer(GlanceModifier.width(5.dp))
            }
            Text(
                text = text,
                style = TextStyle(color = ColorProvider(fg), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
    }
}

@Composable
fun FpFluidProgressBar(
    pct: Double,
    palette: FpWidgetPalette,
    tone: String = "ok",
    height: Dp = 6.dp,
) {
    val (fg, _) = FpWidgetTheme.statusColors(palette, tone)
    val clamped = (pct.coerceIn(0.0, 100.0) / 100.0).toFloat()
    LinearProgressIndicator(
        progress = clamped,
        modifier = GlanceModifier
            .fillMaxWidth()
            .height(height),
        color = ColorProvider(fg),
        backgroundColor = ColorProvider(palette.surfaceSubtle),
    )
}

@Composable
fun FpProgressBar(
    pct: Double,
    @Suppress("UNUSED_PARAMETER") barWidthDp: Dp,
    palette: FpWidgetPalette,
    tone: String = "ok",
    height: Dp = 6.dp,
) {
    FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = height)
}

@Composable
fun FpHorizontalDivider(palette: FpWidgetPalette) {
    Box(
        modifier = GlanceModifier
            .fillMaxWidth()
            .height(1.dp)
            .background(palette.hairline),
    ) {}
}

@Composable
fun FpFluidVerticalDivider(palette: FpWidgetPalette, height: Dp = 120.dp) {
    Box(
        modifier = GlanceModifier
            .width(1.dp)
            .height(height)
            .background(palette.hairline),
    ) {}
}

@Composable
fun FpEmptyState(
    context: Context,
    title: String,
    subtitle: String,
    palette: FpWidgetPalette,
) {
    FpWidgetSurface(palette = palette, onClick = openMainAppAction(context)) {
        Text(
            text = title,
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold),
        )
        Spacer(GlanceModifier.height(4.dp))
        Text(
            text = subtitle,
            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 11.sp),
            maxLines = 2,
        )
    }
}

@Composable
fun FpVerticalDivider(palette: FpWidgetPalette, height: Dp = 120.dp) {
    Box(
        modifier = GlanceModifier
            .width(1.dp)
            .height(height)
            .background(palette.hairline),
    ) {}
}

@Composable
fun loadWidgetContextData(
    context: Context,
    appWidgetId: Int,
    family: String,
): Triple<WidgetDomainSnapshot?, WidgetInstanceConfig, FpWidgetPalette> {
    // Reading this Glance preference key subscribes the composition to refreshes triggered by
    // WidgetRegistry.refreshSingleHandler / refreshAllHandler (sync, config edits, 1-tap actions).
    val prefs = currentState<Preferences>()
    val _nonce = prefs[WidgetRegistry.KEY_REFRESH_NONCE] ?: 0L
    val snapshot = WidgetEncryptedStore.loadSnapshot(context)
    val config = WidgetEncryptedStore.getConfig(context, appWidgetId, family)
    val palette = FpWidgetTheme.resolvePalette(
        context = context,
        config = config,
        appTheme = snapshot?.appTheme ?: "system",
        appAccent = snapshot?.appAccent ?: "emerald",
    )
    return Triple(snapshot, config, palette)
}

@Composable
fun FpHeaderRow(
    title: String,
    palette: FpWidgetPalette,
    trailing: @Composable (() -> Unit)? = null,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = title,
            style = TextStyle(
                color = ColorProvider(palette.onSurfaceMuted),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
            ),
            maxLines = 1,
            modifier = GlanceModifier.defaultWeight(),
        )
        if (trailing != null) {
            Spacer(GlanceModifier.width(6.dp))
            trailing()
        }
    }
}
