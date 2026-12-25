package com.ujjawalsaini.driftmusic

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager

private const val CHANNEL = "playback"
private const val ID = 1
private const val PATIENCE = 10 * 60_000L // paused this long, Android may reclaim the app

/**
 * Makes Android treat the app as the media player it is: it keeps running with the screen off,
 * and shows media controls. The page makes the sound, and its web view gives way to phone calls.
 */
class PlaybackService : Service() {
    companion object {
        /** Sends "play", "pause", "next" or "stop" to the page. */
        var site: ((String) -> Unit)? = null
        private var running: PlaybackService? = null
        private var state = "none"
        private var title = ""

        /** The page reports what it is doing. */
        fun show(context: Context, state: String, title: String) {
            this.state = state
            this.title = title
            val service = running
            when {
                state == "none" -> service?.stopSelf()
                service != null -> service.refresh()
                state == "playing" -> context.startForegroundService(Intent(context, PlaybackService::class.java))
            }
        }
    }

    private lateinit var session: MediaSession
    private lateinit var awake: PowerManager.WakeLock
    private val later = Handler(Looper.getMainLooper())
    private val rest = Runnable { stopForeground(STOP_FOREGROUND_DETACH) }

    private val unplugged = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = tell("pause")
    }

    override fun onBind(intent: Intent?) = null

    override fun onCreate() {
        super.onCreate()
        running = this
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.channel), NotificationManager.IMPORTANCE_LOW))
        session = MediaSession(this, "DriftMusic").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() = tell("play")
                override fun onPause() = tell("pause")
                override fun onSkipToNext() = tell("next")
                override fun onStop() = tell("stop")
            })
            setSessionActivity(opener())
            isActive = true
        }
        awake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "driftmusic:playback")
        registerReceiver(unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
        refresh()
        intent?.action?.let(::tell) // a button of the notification
        if (state == "none") stopSelf()
        return START_NOT_STICKY
    }

    // Swiping the app away closes the page, and with it the music.
    override fun onTaskRemoved(intent: Intent?) = stopSelf()

    override fun onDestroy() {
        running = null
        later.removeCallbacksAndMessages(null)
        unregisterReceiver(unplugged)
        if (awake.isHeld) awake.release()
        session.release()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun tell(command: String) {
        site?.invoke(command) ?: stopSelf()
    }

    private fun refresh() {
        val playing = state == "playing"
        session.setMetadata(MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, getString(R.string.app_name))
            .putBitmap(MediaMetadata.METADATA_KEY_ART, cover)
            .build())
        // Endless, so without a position or length.
        session.setPlaybackState(PlaybackState.Builder()
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (playing) 1f else 0f)
            .setActions(PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_STOP or
                if (playing) PlaybackState.ACTION_PAUSE else PlaybackState.ACTION_PLAY)
            .build())
        later.removeCallbacks(rest)
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, notification(playing), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(ID, notification(playing))
        if (playing) {
            if (!awake.isHeld) @Suppress("WakelockTimeout") awake.acquire()
        } else {
            if (awake.isHeld) awake.release()
            later.postDelayed(rest, PATIENCE)
        }
    }

    // ------------------------------------------------------------- the notification
    private fun opener() = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)

    private fun button(icon: Int, label: Int, command: String): Notification.Action {
        val press = PendingIntent.getForegroundService(this, 0, Intent(this, PlaybackService::class.java).setAction(command), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Action.Builder(Icon.createWithResource(this, icon), getString(label), press).build()
    }

    private fun notification(playing: Boolean) = Notification.Builder(this, CHANNEL)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle(title)
        .setContentText(getString(R.string.app_name))
        .setLargeIcon(cover)
        .setContentIntent(opener())
        .setDeleteIntent(PendingIntent.getService(this, 1, Intent(this, PlaybackService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE))
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(playing)
        .addAction(if (playing) button(android.R.drawable.ic_media_pause, R.string.pause, "pause") else button(android.R.drawable.ic_media_play, R.string.play, "play"))
        .addAction(button(android.R.drawable.ic_media_next, R.string.next, "next"))
        .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1))
        .build()

    private val cover by lazy {
        Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888).also { bitmap ->
            val canvas = Canvas(bitmap)
            for (part in listOf(R.drawable.ic_background, R.drawable.ic_foreground)) getDrawable(part)!!.apply { setBounds(0, 0, 512, 512) }.draw(canvas)
        }
    }
}
