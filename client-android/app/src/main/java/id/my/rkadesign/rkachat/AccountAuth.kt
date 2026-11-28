package id.my.rkadesign.rkachat

import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Email + password + OTP flows. Native device sessions are minted only after REST authentication. */
class AccountAuthActivity : BaseActivity() {
    private lateinit var body: LinearLayout
    private lateinit var nameField: EditText
    private lateinit var usernameField: EditText
    private lateinit var emailField: EditText
    private lateinit var passwordField: EditText
    private lateinit var otpField: EditText
    private lateinit var message: TextView
    private lateinit var primary: Button
    private lateinit var requestOtp: Button
    private var mode = "login"
    private val http = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).build()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        mode = intent.getStringExtra("mode") ?: "login"
        if (mode !in setOf("login", "register", "upgrade", "recover")) mode = "login"
        render()
    }

    private fun render() {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(18), dp(22), dp(24)); background = getDrawable(R.drawable.bg_app_canvas) }
        val scroll = ScrollView(this).apply { isFillViewport = true }
        scroll.addView(root)
        setContentView(scroll)
        val back = Button(this).apply { text = "‹  Kembali"; setOnClickListener { finish() } }
        root.addView(back, LinearLayout.LayoutParams(-2, dp(44)))
        root.addView(TextView(this).apply { text = "R,K,A CHAT"; textSize = 27f; setTextColor(getColor(R.color.ck_accent)); setTypeface(null, android.graphics.Typeface.BOLD); setPadding(0, dp(22), 0, dp(4)) })
        root.addView(TextView(this).apply { text = when (mode) { "register" -> "Buat akun permanen"; "upgrade" -> "Amankan akun tamu dengan email"; "recover" -> "Pulihkan akun melalui email"; else -> "Masuk ke akun R,K,A CHAT" }; textSize = 15f; setTextColor(getColor(R.color.ck_text2)) })
        val formPanel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = getDrawable(R.drawable.bg_card)
            setPadding(dp(18), dp(12), dp(18), dp(16))
            elevation = dp(5).toFloat()
        }
        if (mode == "register") {
            nameField = field(formPanel, "Nama tampilan", "Nama tampilan")
            usernameField = field(formPanel, "Username", "username")
        } else if (mode == "upgrade") {
            formPanel.addView(TextView(this).apply { text = "ID akun tetap ${Prefs.myId}. Chat, kontak, media, dan grup tidak dipindahkan ke akun baru."; textSize = 13f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(14), 0, dp(8)) })
        }
        emailField = field(formPanel, "Email", "nama@email.com", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        passwordField = field(formPanel, if (mode == "recover") "Password baru" else "Password", "Minimal 10 karakter", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        if (mode == "recover") passwordField.hint = "Password baru, minimal 10 karakter"
        if (mode == "register" || mode == "upgrade" || mode == "recover") {
            requestOtp = Button(this).apply { text = if (mode == "recover") "Kirim OTP pemulihan" else "Kirim OTP ke email" }
            formPanel.addView(requestOtp, LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(12) })
            otpField = field(formPanel, "Kode OTP", "6 digit", InputType.TYPE_CLASS_NUMBER)
            otpField.filters = arrayOf(android.text.InputFilter.LengthFilter(6))
        }
        message = TextView(this).apply { textSize = 13f; setTextColor(getColor(R.color.ck_success)); setPadding(0, dp(12), 0, dp(10)) }
        formPanel.addView(message)
        primary = Button(this).apply { text = when (mode) { "register" -> "Verifikasi & daftar"; "upgrade" -> "Verifikasi & amankan akun"; "recover" -> "Pulihkan password"; else -> "Masuk" } }
        formPanel.addView(primary, LinearLayout.LayoutParams(-1, dp(54)))
        if (mode == "login") {
            addTextButton(formPanel, "Belum punya akun? Daftar", "register")
            addTextButton(formPanel, "Lupa password? Pulihkan", "recover")
        }
        if (mode == "register" || mode == "recover") addTextButton(formPanel, "Sudah punya akun? Masuk", "login")
        if (mode == "upgrade") addTextButton(formPanel, "Batalkan", "finish")
        root.addView(formPanel, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(22) })
        requestOtpOrNull()?.setOnClickListener { requestEmailOtp() }
        primary.setOnClickListener { submit() }
    }

    private fun requestOtpOrNull(): Button? = if (mode == "register" || mode == "upgrade" || mode == "recover") requestOtp else null

    private fun field(parent: LinearLayout, label: String, hint: String, type: Int = InputType.TYPE_CLASS_TEXT): EditText {
        parent.addView(TextView(this).apply { text = label; textSize = 13f; setTypeface(null, android.graphics.Typeface.BOLD); setTextColor(0xFF263649.toInt()); setPadding(0, dp(14), 0, dp(6)) })
        return EditText(this).also { edit ->
            edit.hint = hint; edit.inputType = type; edit.textSize = 15f; edit.setSingleLine(true)
            edit.setPadding(dp(14), 0, dp(14), 0)
            edit.background = getDrawable(R.drawable.bg_input_pill); edit.setTextColor(getColor(R.color.ck_text)); edit.setHintTextColor(getColor(R.color.ck_text2))
            parent.addView(edit, LinearLayout.LayoutParams(-1, dp(50)))
        }
    }

    private fun addTextButton(parent: LinearLayout, label: String, target: String) {
        parent.addView(Button(this).apply { text = label; isAllCaps = false; setOnClickListener { if (target == "finish") finish() else { mode = target; render() } } }, LinearLayout.LayoutParams(-1, dp(46)).apply { topMargin = dp(6) })
    }

    private fun showMessage(text: String, isError: Boolean = false) {
        message.text = text
        message.setTextColor(if (isError) getColor(R.color.ck_danger) else getColor(R.color.ck_success))
    }

    private fun requestEmailOtp() {
        val email = emailField.text.toString().trim().lowercase()
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) { showMessage("Masukkan alamat email yang valid.", true); return }
        if (mode != "recover" && passwordField.text.length < 10) { showMessage("Password minimal 10 karakter.", true); return }
        val route = when (mode) { "register" -> "/api/auth/email/register/request"; "upgrade" -> "/api/auth/email/upgrade/request"; else -> "/api/auth/email/recovery/request" }
        val payload = JSONObject().put("email", email)
        if (mode == "register") payload.put("username", usernameField.text.toString().trim().lowercase()).put("displayName", nameField.text.toString().trim()).put("password", passwordField.text.toString())
        if (mode == "upgrade") payload.put("password", passwordField.text.toString())
        perform(route, payload, nativeAuth = mode == "upgrade") { showMessage(it.optString("message", "OTP dikirim. Periksa inbox dan folder spam.")) }
    }

    private fun submit() {
        val email = emailField.text.toString().trim().lowercase()
        val password = passwordField.text.toString()
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) { showMessage("Masukkan alamat email yang valid.", true); return }
        if (mode == "login") {
            if (password.isBlank()) { showMessage("Password wajib diisi.", true); return }
            perform("/api/auth/email/login", JSONObject().put("email", email).put("password", password), nativeAuth = false) { loginResult ->
                exchangeNativeSession(loginResult, email)
            }
        } else if (mode == "register") {
            perform("/api/auth/email/register/verify", JSONObject().put("email", email).put("otp", otpField.text.toString()), nativeAuth = false) { registerResult ->
                exchangeNativeSession(registerResult, email)
            }
        } else if (mode == "upgrade") {
            perform("/api/auth/email/upgrade/verify", JSONObject().put("email", email).put("otp", otpField.text.toString()), nativeAuth = true) {
                Prefs.email = email; Prefs.isPermanent = true
                showMessage("Akun berhasil diamankan. ID dan seluruh data tetap sama.")
                setResult(RESULT_OK); primary.isEnabled = false
            }
        } else {
            if (password.length < 10) { showMessage("Password baru minimal 10 karakter.", true); return }
            perform("/api/auth/email/recovery/complete", JSONObject().put("email", email).put("otp", otpField.text.toString()).put("newPassword", password), nativeAuth = false) {
                showMessage("Password diperbarui. Silakan masuk kembali.")
                mode = "login"; render(); showMessage("Password telah diperbarui. Masuk dengan email dan password baru.")
                emailField.setText(email)
            }
        }
    }

    private fun exchangeNativeSession(auth: JSONObject, email: String) {
        val jwt = auth.optString("token")
        val user = auth.optJSONObject("user")
        val userId = user?.optString("id").orEmpty()
        if (jwt.isBlank() || userId.isBlank()) { showMessage("Server tidak memberikan sesi akun yang valid.", true); return }
        val payload = JSONObject().put("deviceId", Prefs.deviceId).put("deviceName", android.os.Build.MODEL ?: "Android")
        perform("/api/auth/native-session", payload, bearer = jwt, nativeAuth = false) { native ->
            lifecycleScope.launch {
                withContext(Dispatchers.IO) {
                    Prefs.adoptAccount(userId, native.getString("token"), native.optString("deviceId", Prefs.deviceId))
                    Prefs.name = user?.optString("displayName", Prefs.name) ?: Prefs.name
                    Prefs.email = email; Prefs.isPermanent = true; Prefs.onboarded = true; Prefs.needProfile = true
                    Repo.init(this@AccountAuthActivity)
                }
                Net.start(this@AccountAuthActivity); Push.init(this@AccountAuthActivity)
                setResult(RESULT_OK); goMain(this@AccountAuthActivity)
            }
        }
    }

    private fun perform(route: String, payload: JSONObject, bearer: String? = null, nativeAuth: Boolean, onSuccess: (JSONObject) -> Unit) {
        primary.isEnabled = false; requestOtpOrNull()?.isEnabled = false
        showMessage("Menghubungkan ke server…")
        lifecycleScope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    val requestBuilder = Request.Builder().url(BuildConfig.SERVER_BASE_URL.trimEnd('/') + route)
                        .post(payload.toString().toRequestBody(jsonType))
                    val authHeader = when {
                        bearer != null -> "Bearer $bearer"
                        nativeAuth -> "Bearer ${Prefs.myId}:${Prefs.token ?: ""}:${Prefs.deviceId}"
                        else -> null
                    }
                    if (!authHeader.isNullOrBlank()) requestBuilder.header("Authorization", authHeader)
                    http.newCall(requestBuilder.build()).execute().use { response ->
                        val raw = response.body?.string().orEmpty()
                        val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                        if (!response.isSuccessful) throw IllegalStateException(json.optString("error").ifBlank { "HTTP ${response.code}" })
                        json
                    }
                }
                onSuccess(result)
            } catch (e: Exception) { showMessage(e.message ?: "Permintaan gagal.", true) }
            finally { primary.isEnabled = true; requestOtpOrNull()?.isEnabled = true }
        }
    }
}
