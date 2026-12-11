package expo.modules.workalarmfullscreen

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONObject

/** 予約1件。id は JavaScript 側で決める（例："fs:1765432100000:0"）。 */
data class AlarmEntry(
  val id: String,
  val triggerAtMs: Long,
  val title: String,
  val body: String,
  val deepLink: String
)

/**
 * AlarmManager での予約・取り消しと、その記録（再起動後にやり直すため SharedPreferences に保存）。
 */
object AlarmScheduler {
  const val ACTION_FIRE = "expo.modules.workalarmfullscreen.FIRE"
  const val EXTRA_ID = "workAlarmId"
  const val EXTRA_FROM_ALARM = "workAlarmFullScreen"
  private const val PREFS = "work_alarm_fullscreen"

  fun requestCode(id: String): Int = id.hashCode()

  fun canScheduleExact(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return alarmManager.canScheduleExactAlarms()
  }

  fun schedule(context: Context, entry: AlarmEntry) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val operation = firePendingIntent(context, entry.id, PendingIntent.FLAG_UPDATE_CURRENT)
      ?: return
    var scheduled = false
    if (canScheduleExact(context)) {
      try {
        // 時計アプリと同じ「アラーム」としての予約。省電力中でも時刻どおりに鳴る
        val show = PendingIntent.getActivity(
          context,
          requestCode(entry.id),
          launchIntent(context, entry.deepLink),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.setAlarmClock(AlarmManager.AlarmClockInfo(entry.triggerAtMs, show), operation)
        scheduled = true
      } catch (e: SecurityException) {
        scheduled = false
      }
    }
    if (!scheduled) {
      // 正確なアラームの権限が無いときは、多少ずれてもよい予約にする
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, entry.triggerAtMs, operation)
    }
    save(context, entry)
  }

  fun cancel(context: Context, id: String) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val operation = firePendingIntent(context, id, PendingIntent.FLAG_NO_CREATE)
    if (operation != null) {
      alarmManager.cancel(operation)
      operation.cancel()
    }
    remove(context, id)
  }

  /** 再起動のあとなどに、保存してある予約をやり直す（過ぎたものは捨てる）。 */
  fun rescheduleAll(context: Context) {
    val now = System.currentTimeMillis()
    for (entry in loadAll(context)) {
      if (entry.triggerAtMs < now - 60_000L) {
        remove(context, entry.id)
      } else {
        schedule(context, entry)
      }
    }
  }

  fun load(context: Context, id: String): AlarmEntry? {
    val raw = prefs(context).getString(id, null) ?: return null
    return decode(id, raw)
  }

  fun remove(context: Context, id: String) {
    prefs(context).edit().remove(id).apply()
  }

  /** 鳴ったときに開く画面。deepLink（例：nekonote3://work）で作業タブを開く。 */
  fun launchIntent(context: Context, deepLink: String): Intent {
    val viewIntent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).setPackage(context.packageName)
    val intent = if (viewIntent.resolveActivity(context.packageManager) != null) {
      viewIntent
    } else {
      context.packageManager.getLaunchIntentForPackage(context.packageName) ?: viewIntent
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    intent.putExtra(EXTRA_FROM_ALARM, true)
    return intent
  }

  private fun firePendingIntent(context: Context, id: String, flag: Int): PendingIntent? {
    val intent = Intent(context, WorkAlarmReceiver::class.java)
      .setAction(ACTION_FIRE)
      .setData(Uri.parse("workalarm://fire/" + Uri.encode(id)))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(context, requestCode(id), intent, flag or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun save(context: Context, entry: AlarmEntry) {
    val json = JSONObject()
      .put("triggerAtMs", entry.triggerAtMs)
      .put("title", entry.title)
      .put("body", entry.body)
      .put("deepLink", entry.deepLink)
    prefs(context).edit().putString(entry.id, json.toString()).apply()
  }

  private fun loadAll(context: Context): List<AlarmEntry> {
    return prefs(context).all.mapNotNull { (id, value) ->
      if (value is String) decode(id, value) else null
    }
  }

  private fun decode(id: String, raw: String): AlarmEntry? {
    return try {
      val json = JSONObject(raw)
      AlarmEntry(
        id = id,
        triggerAtMs = json.getLong("triggerAtMs"),
        title = json.optString("title"),
        body = json.optString("body"),
        deepLink = json.optString("deepLink")
      )
    } catch (e: Exception) {
      null
    }
  }
}
