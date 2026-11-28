package id.my.rkadesign.rkachat

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.drawable.Drawable
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

/** Per-account wallpaper import. Keeps aspect ratio and applies EXIF orientation. */
object WallpaperStore {
    private const val MAX_INPUT_BYTES = 20L * 1024L * 1024L
    private const val MAX_DIMENSION = 2400

    suspend fun save(context: Context, uri: Uri): Boolean = withContext(Dispatchers.IO) {
        // The active account has its own media root; never share wallpapers between accounts.
        val dir = Repo.wallpaperDir().apply { if (!exists()) mkdirs() }
        val tmp = File(dir, "wallpaper-import.tmp")
        val dest = File(dir, "wallpaper-custom.jpg")
        try {
            var bytes = 0L
            val input = context.contentResolver.openInputStream(uri) ?: return@withContext false
            input.use { src -> FileOutputStream(tmp).use { out ->
                val buffer = ByteArray(16 * 1024)
                while (true) {
                    val n = src.read(buffer)
                    if (n < 0) break
                    bytes += n
                    if (bytes > MAX_INPUT_BYTES) throw IllegalArgumentException("Gambar maksimal 20 MB")
                    out.write(buffer, 0, n)
                }
                out.fd.sync()
            } }
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(tmp.absolutePath, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || bounds.outWidth > 20000 || bounds.outHeight > 20000) {
                throw IllegalArgumentException("Format gambar tidak didukung")
            }
            var sample = 1
            while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_DIMENSION) sample *= 2
            var bitmap = BitmapFactory.decodeFile(tmp.absolutePath, BitmapFactory.Options().apply {
                inSampleSize = sample; inPreferredConfig = Bitmap.Config.ARGB_8888
            }) ?: throw IllegalArgumentException("Gambar tidak dapat dibaca")
            val orientation = runCatching { ExifInterface(tmp.absolutePath).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
                .getOrDefault(ExifInterface.ORIENTATION_NORMAL)
            val matrix = android.graphics.Matrix()
            when (orientation) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1f, 1f)
                ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180f)
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.setScale(1f, -1f)
                ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.setRotate(90f); matrix.postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90f)
                ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.setRotate(-90f); matrix.postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(-90f)
            }
            if (!matrix.isIdentity) {
                val corrected = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
                if (corrected !== bitmap) bitmap.recycle()
                bitmap = corrected
            }
            try {
                FileOutputStream(dest).use { out ->
                    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)) throw IllegalStateException("Gagal menyimpan gambar")
                    out.fd.sync()
                }
            } finally { bitmap.recycle() }
            Prefs.customWallpaperPath = dest.absolutePath
            true
        } catch (_: Exception) {
            false
        } finally { tmp.delete() }
    }

    fun clear() {
        Prefs.customWallpaperPath?.let { runCatching { File(it).delete() } }
        Prefs.customWallpaperPath = null
    }

    fun hasCustom(): Boolean = Prefs.customWallpaperPath?.let { File(it).isFile && File(it).length() > 0L } == true

    fun drawable(context: Context, night: Boolean): Drawable? {
        val path = Prefs.customWallpaperPath ?: return null
        val file = File(path)
        if (!file.isFile || file.length() <= 0L) { Prefs.customWallpaperPath = null; return null }
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            val w = context.resources.displayMetrics.widthPixels.coerceAtLeast(1)
            val h = context.resources.displayMetrics.heightPixels.coerceAtLeast(1)
            var sample = 1
            while (bounds.outWidth / sample > w * 2 || bounds.outHeight / sample > h * 2) sample *= 2
            val bitmap = BitmapFactory.decodeFile(file.absolutePath, BitmapFactory.Options().apply {
                inSampleSize = sample; inPreferredConfig = Bitmap.Config.RGB_565
            }) ?: return null
            AdaptiveWallpaperDrawable(bitmap, Prefs.wallpaperScaleMode, Palette.wall(night))
        } catch (_: Exception) { null }
    }
}

/** Aspect-safe wallpaper rendering: center crop, fit whole image, or optional stretch. */
private class AdaptiveWallpaperDrawable(
    private val bitmap: Bitmap,
    private val mode: Int,
    private val fillColor: Int
) : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG or Paint.DITHER_FLAG)
    private val dst = RectF()

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.width() <= 0 || b.height() <= 0 || bitmap.isRecycled) return
        canvas.drawColor(fillColor)
        val sx = b.width().toFloat() / bitmap.width
        val sy = b.height().toFloat() / bitmap.height
        val scale = when (mode) { 1 -> minOf(sx, sy); 2 -> -1f; else -> maxOf(sx, sy) }
        if (scale < 0f) {
            dst.set(b.left.toFloat(), b.top.toFloat(), b.right.toFloat(), b.bottom.toFloat())
        } else {
            val width = bitmap.width * scale
            val height = bitmap.height * scale
            dst.set(
                b.left + (b.width() - width) / 2f,
                b.top + (b.height() - height) / 2f,
                b.left + (b.width() + width) / 2f,
                b.top + (b.height() + height) / 2f
            )
        }
        val save = canvas.save()
        canvas.clipRect(b)
        canvas.drawBitmap(bitmap, null, dst, paint)
        canvas.restoreToCount(save)
    }

    override fun setAlpha(alpha: Int) { paint.alpha = alpha; invalidateSelf() }
    override fun setColorFilter(colorFilter: ColorFilter?) { paint.colorFilter = colorFilter; invalidateSelf() }
    @Deprecated("Deprecated in Java") override fun getOpacity(): Int = PixelFormat.OPAQUE
}
