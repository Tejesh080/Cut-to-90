package com.calsandreps.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives today's lines from the app (src/widget.ts) and redraws the home screen widget. */
@CapacitorPlugin(name = "TodayWidget")
public class WidgetPlugin extends Plugin {

    static final String PREFS = "today_widget";
    static final String[] KEYS = { "date", "kcal", "protein", "water", "emptyKcal", "emptyProtein", "emptyWater" };

    @PluginMethod
    public void update(PluginCall call) {
        JSObject d = call.getData();
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        for (String k : KEYS) e.putString(k, d.getString(k, ""));
        e.putInt("pct", d.getInteger("pct", 0));
        e.apply();
        TodayWidget.refreshAll(c);
        call.resolve();
    }
}
