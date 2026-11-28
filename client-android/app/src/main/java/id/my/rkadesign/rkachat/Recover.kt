package id.my.rkadesign.rkachat

import android.os.Bundle
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

/** Pemulihan akun lewat ID akun + PIN: perangkat lama dikeluarkan, perangkat ini menjadi perangkat baru. */
class RecoverActivity : BaseActivity() {
    private var ws: WebSocket? = null
    private lateinit var btn: MaterialButton
    private lateinit var msg: TextView
    private lateinit var busy: ProgressBar

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = ScrollView(this).apply { isFillViewport = true; background = getDrawable(R.drawable.bg_app_canvas) }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(16), dp(24), dp(24)) }
        root.addView(col); setContentView(root); root.insets(top = true, bottom = true, ime = true)

        val back = android.widget.ImageButton(this).apply { setImageResource(R.drawable.ic_back); setBackgroundResource(0); imageTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.ck_text)); setOnClickListener { finish() } }
        col.addView(back, LinearLayout.LayoutParams(dp(44), dp(44)).apply { marginStart = -dp(8) })
        col.addView(TextView(this).apply { text = "Pulihkan akun"; textSize = 28f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); setPadding(0, dp(18), 0, dp(6)) })
        col.addView(TextView(this).apply { text = "Masukkan ID akun dan PIN pemulihan yang pernah kamu atur di Setelan. Semua perangkat lama akan dikeluarkan dari akun, lalu perangkat ini menjadi perangkatmu."; textSize = 14.5f; setTextColor(getColor(R.color.ck_text2)); setLineSpacing(dp(3).toFloat(), 1f); setPadding(0, 0, 0, dp(24)) })

        fun field(hint: String, num: Boolean, max: Int): TextInputLayout = TextInputLayout(this).apply {
            this.hint = hint
            addView(TextInputEditText(context).apply {
                filters = arrayOf(InputFilter.LengthFilter(max)); maxLines = 1
                inputType = if (num) InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            })
        }
        val fid = field("ID akun", false, 32); val fpin = field("PIN (6 angka)", true, 6)
        col.addView(fid, LinearLayout.LayoutParams(-1, -2)); col.addView(fpin, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) })
        msg = TextView(this).apply { textSize = 13.5f; setTextColor(0xFFE5484D.toInt()); setPadding(dp(4), dp(12), dp(4), 0); visibility = View.GONE }
        col.addView(msg)
        btn = MaterialButton(this).apply { text = "Pulihkan akun"; textSize = 16f; cornerRadius = dp(29); gravity = Gravity.CENTER; includeFontPadding = false; setPadding(0, dp(9), 0, 0) }
        col.addView(btn, LinearLayout.LayoutParams(-1, dp(58)).apply { topMargin = dp(22) })
        busy = ProgressBar(this).apply { visibility = View.GONE }
        col.addView(busy, LinearLayout.LayoutParams(dp(28), dp(28)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(16) })
        col.addView(TextView(this).apply { text = "ID akun ada di Setelan > ID tamu saya pada perangkat lamamu. Jika lupa ID atau PIN, pemulihan tidak dapat dilakukan."; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(dp(4), dp(20), dp(4), 0) })

        btn.setOnClickListener {
            val id = fid.editText?.text?.toString()?.trim()?.lowercase().orEmpty(); val pin = fpin.editText?.text?.toString().orEmpty()
            when {
                !Regex("[a-z0-9]{6,32}").matches(id) -> fid.error = "ID tidak valid"
                pin.length != 6 -> { fid.error = null; fpin.error = "PIN harus 6 angka" }
                else -> { fid.error = null; fpin.error = null; start(id, pin) }
            }
        }
    }

    private fun show(t: String?) { msg.visibility = if (t == null) View.GONE else View.VISIBLE; msg.text = t ?: "" }

    private fun start(id: String, pin: String) {
        show(null); btn.isEnabled = false; busy.visibility = View.VISIBLE
        ws?.cancel()
        ws = Net.openSocket(object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                webSocket.send(JSONObject().put("t", "recover").put("id", id).put("pin", pin).put("did", Prefs.deviceId).put("device", android.os.Build.MODEL ?: "Perangkat").toString())
            }
            override fun onMessage(webSocket: WebSocket, text: String) {
                val o = try { JSONObject(text) } catch (_: Exception) { return }
                when (o.optString("t")) {
                    "recover_ok" -> lifecycleScope.launch {
                        withContext(Dispatchers.IO) {
                            Repo.wipe()
                            Prefs.adoptAccount(o.getString("id"), o.getString("token"), o.optString("did", Prefs.deviceId))
                            // ★ WAJIB: buat DB baru untuk akun yang dipulihkan (file chatku_<id>.db)
                            Repo.init(this@RecoverActivity)
                        }
                        startNetwork(this@RecoverActivity)
                        goMain(this@RecoverActivity)
                    }
                    "recover_fail" -> runOnUiThread {
                        busy.visibility = View.GONE; btn.isEnabled = true
                        show(when (o.optString("reason")) {
                            "locked" -> "Terlalu banyak percobaan salah. Coba lagi dalam ${(o.optInt("wait") + 59) / 60} menit."
                            "ratelimit" -> "Terlalu banyak percobaan dari perangkat ini. Coba lagi nanti."
                            else -> "ID atau PIN salah, atau akun ini belum mengatur PIN pemulihan." + (if (o.has("left")) " Sisa ${o.optInt("left")} percobaan." else "")
                        })
                    }
                }
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                runOnUiThread { busy.visibility = View.GONE; btn.isEnabled = true; show("Tidak dapat terhubung ke server. Periksa koneksi internet.") }
            }
        })
    }

    override fun onDestroy() { super.onDestroy(); try { ws?.cancel() } catch (_: Exception) {} }
}