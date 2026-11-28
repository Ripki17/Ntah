package id.my.rkadesign.rkachat

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.setPadding
import java.io.ByteArrayInputStream

/** Offline-only mini-app runner. Inline JS is permitted for simple games; all network,
 * file access, frames, bridges, popups and external navigation are blocked. */
class HtmlAppActivity : BaseActivity() {
    private fun safeDocument(raw: String): String {
        require(raw.toByteArray(Charsets.UTF_8).size <= 28 * 1024) { "HTML mini-app maksimal 28 KB." }
        require(!Regex("<\\s*(?:iframe|frame|frameset|object|embed|applet|portal|form|base)\\b|<\\s*script\\b[^>]*\\bsrc\\s*=|<\\s*link\\b[^>]*\\bhref\\s*=|<\\s*meta\\b[^>]*http-equiv\\s*=\\s*[\"']?refresh|\\b(?:src|href|srcset|action|formaction)\\s*=\\s*[\"']?\\s*(?:https?:|\\/\\/|file:|javascript:|intent:|ftp:)" , RegexOption.IGNORE_CASE).containsMatchIn(raw)) {
            "HTML mini-app mengandung resource atau navigasi eksternal yang tidak diizinkan."
        }
        val csp = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'\">"
        return if (Regex("<head[^>]*>", RegexOption.IGNORE_CASE).containsMatchIn(raw)) {
            Regex("<head[^>]*>", RegexOption.IGNORE_CASE).replaceFirst(raw) { it.value + csp }
        } else "<!doctype html><html><head><meta charset=\"utf-8\">$csp</head><body>$raw</body></html>"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val title = intent.getStringExtra(EXTRA_TITLE).orEmpty().ifBlank { "Mini App RKA" }
        val raw = intent.getStringExtra(EXTRA_HTML).orEmpty()
        val html = try { safeDocument(raw) } catch (error: Exception) { toast(error.message ?: "HTML tidak aman"); finish(); return }
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(getColor(R.color.ck_bg)) }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(10)); background = getDrawable(R.drawable.bg_call_glass)
        }
        val close = ImageButton(this).apply {
            setImageResource(R.drawable.ic_back); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE)
            background = getDrawable(R.drawable.bg_call_button); setPadding(dp(10), dp(10), dp(10), dp(10)); contentDescription = "Tutup mini app"
            setOnClickListener { finish() }
        }
        bar.addView(close, LinearLayout.LayoutParams(dp(42), dp(42)))
        val labels = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12), 0, dp(8), 0) }
        labels.addView(TextView(this).apply { text = title; textSize = 16f; setTextColor(Color.WHITE); setTypeface(typeface, android.graphics.Typeface.BOLD); maxLines = 1 })
        labels.addView(TextView(this).apply { text = "R,K,A CHAT · OFFLINE SANDBOX"; textSize = 9.5f; letterSpacing = .12f; setTextColor(0xFFAFC8E4.toInt()) })
        bar.addView(labels, LinearLayout.LayoutParams(0, -2, 1f))
        val reset = TextView(this).apply {
            text = "Reset"; textSize = 12f; setTextColor(Color.WHITE); gravity = Gravity.CENTER
            background = getDrawable(R.drawable.bg_call_button); setPadding(dp(14), dp(10), dp(14), dp(10))
        }
        bar.addView(reset)
        root.addView(bar, LinearLayout.LayoutParams(-1, -2))
        val web = WebView(this)
        web.setBackgroundColor(Color.WHITE)
        web.settings.apply {
            javaScriptEnabled = true // required by user-authored offline game logic
            domStorageEnabled = false
            databaseEnabled = false
            allowFileAccess = false
            allowContentAccess = false
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = true
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val uri = request?.url ?: return blocked()
                if (request.isForMainFrame && uri.host == "miniapp.rka.local") return null
                if (uri.scheme == "data" || uri.scheme == "blob" || uri.scheme == "about") return null
                return blocked()
            }
            private fun blocked() = WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))
        }
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
        root.insets(top = true, bottom = true)
        web.loadDataWithBaseURL("https://miniapp.rka.local/", html, "text/html", "UTF-8", null)
        reset.setOnClickListener { web.reload() }
    }

    companion object {
        private const val EXTRA_TITLE = "title"
        private const val EXTRA_HTML = "html"
        fun open(context: android.content.Context, title: String, html: String) {
            context.startActivity(android.content.Intent(context, HtmlAppActivity::class.java)
                .putExtra(EXTRA_TITLE, title.take(100)).putExtra(EXTRA_HTML, html.take(28 * 1024)))
        }
    }
}
