package expo.modules.workalarmfullscreen

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JavaScript から使う窓口。
 * ・schedule / cancel：全画面アラームの予約と取り消し
 * ・stopRinging：鳴り続けている全画面アラームの通知を消す
 * ・releaseLockScreen：ロック画面の上に出している状態をやめ、ロック解除を求める
 * ・canUseFullScreenIntent / openFullScreenIntentSettings：Android 14以降の全画面表示の許可
 */
class WorkAlarmFullScreenModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context is not available")

  override fun definition() = ModuleDefinition {
    Name("WorkAlarmFullScreen")

    Function("canUseFullScreenIntent") {
      AlarmNotifier.canUseFullScreenIntent(context)
    }

    Function("canScheduleExactAlarms") {
      AlarmScheduler.canScheduleExact(context)
    }

    Function("openFullScreenIntentSettings") {
      val intent = if (Build.VERSION.SDK_INT >= 34) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + context.packageName))
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName))
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("schedule") { id: String, triggerAtMs: Double, title: String, body: String, deepLink: String ->
      AlarmScheduler.schedule(context, AlarmEntry(id, triggerAtMs.toLong(), title, body, deepLink))
    }

    Function("cancel") { id: String ->
      AlarmScheduler.cancel(context, id)
    }

    Function("stopRinging") {
      AlarmNotifier.cancelAll(context)
    }

    Function("releaseLockScreen") {
      // Expo の Function では、途中で return@Function すると戻り値の型が合わずコンパイルできないため、
      // アクティビティが無いときは何もしない形にする
      appContext.currentActivity?.let { activity ->
        activity.runOnUiThread {
          activity.intent?.removeExtra(AlarmScheduler.EXTRA_FROM_ALARM)
          setLockScreenFlags(activity, false)
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val keyguard = activity.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            if (keyguard.isKeyguardLocked) keyguard.requestDismissKeyguard(activity, null)
          }
        }
      }
      Unit
    }

    // 全画面インテントでアプリが開いたときに、ロック画面の上に表示して画面を点ける
    OnActivityEntersForeground {
      appContext.currentActivity?.let { activity -> applyIfFromAlarm(activity, activity.intent) }
    }

    OnNewIntent { intent ->
      appContext.currentActivity?.let { activity -> applyIfFromAlarm(activity, intent) }
    }
  }

  private fun applyIfFromAlarm(activity: Activity, intent: Intent?) {
    if (intent?.getBooleanExtra(AlarmScheduler.EXTRA_FROM_ALARM, false) != true) return
    activity.runOnUiThread { setLockScreenFlags(activity, true) }
  }

  private fun setLockScreenFlags(activity: Activity, enabled: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      activity.setShowWhenLocked(enabled)
      activity.setTurnScreenOn(enabled)
    } else {
      @Suppress("DEPRECATION")
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (enabled) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
    }
  }
}
