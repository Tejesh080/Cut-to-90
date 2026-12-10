package com.calsandreps.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Home screen widget: calories left, protein and water for today. It only shows lines the app sent
 * (WidgetPlugin). When the date has moved on and the app has not been opened, it shows the empty day the
 * app sent with them. Tapping it opens the app.
 */
public class TodayWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static void refreshAll(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        int[] ids = m.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(context));
    }

    static RemoteViews views(Context context) {
        SharedPreferences p = context.getSharedPreferences(WidgetPlugin.PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean fresh = today.equals(p.getString("date", ""));
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        String kcal = p.getString(fresh ? "kcal" : "emptyKcal", "");
        if (kcal.isEmpty()) {
            v.setTextViewText(R.id.w_kcal, context.getString(R.string.widget_open));
            v.setTextViewText(R.id.w_protein, "");
            v.setTextViewText(R.id.w_water, "");
            v.setProgressBar(R.id.w_bar, 100, 0, false);
        } else {
            v.setTextViewText(R.id.w_kcal, kcal);
            v.setTextViewText(R.id.w_protein, p.getString(fresh ? "protein" : "emptyProtein", ""));
            v.setTextViewText(R.id.w_water, p.getString(fresh ? "water" : "emptyWater", ""));
            v.setProgressBar(R.id.w_bar, 100, fresh ? p.getInt("pct", 0) : 0, false);
        }
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        return v;
    }
}
