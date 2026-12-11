package expo.modules.workalarmfullscreen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build

/**
 * 全画面インテント付きの通知を出す。
 * 画面が消えている・ロック中なら、アプリの作業タブがロック画面の上に開く。
 * 使用中（ロック解除して操作中）の場合、Androidの仕様で全画面にはならず、上部のポップアップになる。
 * 音は端末のアラーム音で、通知を消す（アプリで止める）まで鳴り続ける（FLAG_INSISTENT）。
 */
object AlarmNotifier {
  const val CHANNEL_ID = "work-alarm-fullscreen"
  const val TAG = "work-alarm-fullscreen"

  fun show(context: Context, entry: AlarmEntry) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    ensureChannel(context, manager)

    val contentIntent = PendingIntent.getActivity(
      context,
      AlarmScheduler.requestCode(entry.id),
      AlarmScheduler.launchIntent(context, entry.deepLink),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL_ID)
    } else {
      legacyBuilder(context)
    }

    builder
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(entry.title)
      .setContentText(entry.body)
      .setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setContentIntent(contentIntent)
      .setFullScreenIntent(contentIntent, true)
      .setOngoing(true)
      .setAutoCancel(false)

    val notification = builder.build()
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    manager.notify(TAG, AlarmScheduler.requestCode(entry.id), notification)
  }

  /** 出ている全画面アラームの通知をすべて消す（鳴り続けている音も止まる）。 */
  fun cancelAll(context: Context) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    for (status in manager.activeNotifications) {
      if (status.tag == TAG) manager.cancel(TAG, status.id)
    }
  }

  fun canUseFullScreenIntent(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 34) return true
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return manager.canUseFullScreenIntent()
  }

  /** Android 7以前用（通知チャンネルが無いので、通知そのものに音と振動を付ける）。 */
  @Suppress("DEPRECATION")
  private fun legacyBuilder(context: Context): Notification.Builder =
    Notification.Builder(context)
      .setPriority(Notification.PRIORITY_MAX)
      .setSound(alarmSound())
      .setVibrate(longArrayOf(0, 800, 400, 800))

  private fun alarmSound() =
    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

  private fun ensureChannel(context: Context, manager: NotificationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "作業アラーム（全画面）", NotificationManager.IMPORTANCE_HIGH)
    channel.description = "作業アラームが鳴ったときに、画面を切り替えて知らせます"
    channel.setSound(
      alarmSound(),
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    )
    channel.enableVibration(true)
    channel.vibrationPattern = longArrayOf(0, 800, 400, 800)
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager.createNotificationChannel(channel)
  }
}
