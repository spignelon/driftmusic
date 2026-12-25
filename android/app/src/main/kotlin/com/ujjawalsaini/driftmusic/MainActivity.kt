package com.ujjawalsaini.driftmusic

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import java.io.FileNotFoundException

// The site makes its saved tunes belong to this address, so it must never change.
private const val HOST = "appassets.androidplatform.net"
private const val HOME = "https://$HOST/index.html"
private const val OLDEST_WEBVIEW = 111

/** Shows the site from the app's own files, and passes messages between it and the phone. */
class MainActivity : Activity() {
    private lateinit var frame: FrameLayout
    private var web: WebView? = null

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        frame = FrameLayout(this)
        setContentView(frame)
        keepClearOfBars()
        theme("dark")
        if (webViewVersion() < OLDEST_WEBVIEW) return explainOldWebView()
        PlaybackService.site = { command -> tell(command) }
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { back() }
        open()
    }

    override fun onDestroy() {
        PlaybackService.site = null
        PlaybackService.show(this, "none", "")
        web?.destroy()
        web = null
        super.onDestroy()
    }

    @SuppressLint("GestureBackNavigation") // Android 13 and later use the callback above
    @Deprecated("")
    override fun onBackPressed() = back()

    /** Closes a panel, or else leaves the app without ending the music. */
    private fun back() {
        val page = web ?: return finish()
        page.evaluateJavascript("window.drift?.back() ?? false") { if (it != "true") moveTaskToBack(true) }
    }

    private fun tell(command: String) {
        web?.evaluateJavascript("window.drift?.$command()", null)
    }

    // ------------------------------------------------------------------ the page
    @SuppressLint("SetJavaScriptEnabled")
    private fun open() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            overScrollMode = View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false // the lock screen may start it
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            // The page composes in its own process, which must not be put to sleep with the screen.
            setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            webViewClient = Site()
            addJavascriptInterface(Shell(), "DriftShell") // only our own files are ever loaded
            frame.addView(this, FrameLayout.LayoutParams(-1, -1))
            loadUrl(HOME)
        }
    }

    private inner class Site : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val path = request.url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            return try {
                if (request.url.host != HOST) throw FileNotFoundException()
                WebResourceResponse(type(path), if (type(path).startsWith("audio")) null else "utf-8", 200, "OK", HEADERS, assets.open("www/$path"))
            } catch (_: java.io.IOException) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), null)
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (url.toString() == HOME) return false
            // Leaving the page would end the music, so links open in the browser.
            launch(Intent(Intent.ACTION_VIEW, if (url.host == HOST) Uri.parse(getString(R.string.source) + url.path) else url))
            return true
        }

        // Android ended the page's process, for instance to free memory. Begin again.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            PlaybackService.show(this@MainActivity, "none", "")
            frame.removeView(view)
            view.destroy()
            open()
            return true
        }
    }

    private fun type(path: String) = when (path.substringAfterLast('.')) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "woff2" -> "font/woff2"
        "mp3" -> "audio/mpeg"
        else -> "text/plain"
    }

    /** What the page can ask for: see src/lib/shell.ts. Called on another thread. */
    private inner class Shell {
        @JavascriptInterface fun playback(state: String, title: String) = runOnUiThread { PlaybackService.show(this@MainActivity, state, title) }
        @JavascriptInterface fun theme(name: String) = runOnUiThread { this@MainActivity.theme(name) }
        @JavascriptInterface fun share(hash: String) = runOnUiThread {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, getString(R.string.site) + hash)
            launch(Intent.createChooser(send, null))
        }
    }

    private fun launch(intent: Intent) = try { startActivity(intent) } catch (_: ActivityNotFoundException) { }

    // ---------------------------------------------------------------- the window
    private fun theme(name: String) {
        val light = name == "light"
        frame.setBackgroundColor(getColor(if (light) R.color.light else R.color.dark))
        if (Build.VERSION.SDK_INT >= 30) {
            val dark = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (light) dark else 0, dark)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                if (light) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
        }
    }

    private fun keepClearOfBars() = frame.setOnApplyWindowInsetsListener { view, insets ->
        if (Build.VERSION.SDK_INT >= 30) {
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        } else {
            @Suppress("DEPRECATION")
            view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            @Suppress("DEPRECATION")
            insets.consumeSystemWindowInsets()
        }
    }

    // ------------------------------------------------------------------ old phones
    private fun webViewVersion() = try {
        WebView.getCurrentWebViewPackage()?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0
    } catch (_: Exception) { 0 }

    private fun explainOldWebView() = frame.addView(TextView(this).apply {
        setText(R.string.old_webview)
        setTextColor(Color.WHITE)
        textSize = 18f
        gravity = Gravity.CENTER
        setPadding(80, 80, 80, 80)
    })

    private companion object {
        val HEADERS = mapOf("Content-Security-Policy" to "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'self'")
    }
}
