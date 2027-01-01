package app.financepal.com;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import app.financepal.com.widgets.bridge.FinanceWidgetsPlugin;
import app.financepal.com.widgets.glance.WidgetRegistry;
import app.financepal.com.widgets.worker.WidgetMidnightRefreshWorker;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        WidgetRegistry.INSTANCE.install();
        WidgetRegistry.INSTANCE.syncSystemWidgetPreviews(getApplicationContext());
        registerPlugin(FinanceWidgetsPlugin.class);
        super.onCreate(savedInstanceState);
        WidgetMidnightRefreshWorker.Companion.schedule(getApplicationContext());
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );
        getWindow().getDecorView().setFilterTouchesWhenObscured(true);
        EdgeToEdge.enable(this);
    }
}
