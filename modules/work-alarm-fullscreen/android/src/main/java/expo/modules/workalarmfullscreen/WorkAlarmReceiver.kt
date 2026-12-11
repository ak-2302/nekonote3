package expo.modules.workalarmfullscreen

import android.app.ActivityManager
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager

/** 予約した時刻に呼ばれ、全画面アラームの通知を出す。 */
class WorkAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != AlarmScheduler.ACTION_FIRE) return
    val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return
    val entry = AlarmScheduler.load(context, id) ?: return
    AlarmScheduler.remove(context, id)

    // ロック解除してアプリを操作している最中なら、アプリ（JavaScript）側がアラーム画面に切り替えて
    // 音を鳴らすので、通知は出さない（音が二重にならないように）
    if (isAppInUse(context)) return
    AlarmNotifier.show(context, entry)
  }

  private fun isAppInUse(context: Context): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    val foreground = info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    return foreground && power.isInteractive && !keyguard.isKeyguardLocked
  }
}

/** 再起動・アプリの更新のあとに、予約をやり直す。 */
class WorkAlarmBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> AlarmScheduler.rescheduleAll(context)
    }
  }
}
