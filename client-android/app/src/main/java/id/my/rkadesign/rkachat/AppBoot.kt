package id.my.rkadesign.rkachat

import android.app.Application
import android.util.Log

/** Initializes local app state for the self-hosted R,K,A CHAT service. */
object AppBoot {
    fun init(app: Application) {
        if (!BuildConfig.SERVER_BASE_URL.startsWith("https://")) {
            Log.e("RKA_CHAT", "SERVER_BASE_URL must use HTTPS")
        }
    }
}
