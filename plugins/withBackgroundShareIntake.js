const fs = require("fs");
const path = require("path");
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require("expo/config-plugins");

const DEFAULT_MIME_TYPES = ["image/*"];
const SHARE_RECEIVER_ACTIVITY = ".ShareReceiverActivity";
const SHARE_HEADLESS_SERVICE = ".ShareHeadlessTaskService";
const WAKE_LOCK_PERMISSION = "android.permission.WAKE_LOCK";
const SHARE_ACTIONS = new Set([
  "android.intent.action.SEND",
  "android.intent.action.SEND_MULTIPLE",
]);

function normalizeMimeTypes(raw) {
  const input = raw ?? DEFAULT_MIME_TYPES;
  if (!Array.isArray(input)) {
    throw new Error(
      "withBackgroundShareIntake: `mimeTypes` must be an array of MIME type strings."
    );
  }
  const cleaned = input
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
  if (cleaned.length === 0 || cleaned.length !== input.length) {
    throw new Error(
      "withBackgroundShareIntake: `mimeTypes` must be a non-empty array of non-empty strings."
    );
  }
  return cleaned;
}

function buildShareIntentFilter(action, mimeTypes) {
  return {
    action: [{ $: { "android:name": action } }],
    category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
    data: mimeTypes.map((mimeType) => ({
      $: { "android:mimeType": mimeType },
    })),
  };
}

function isShareIntentFilter(intentFilter) {
  const actions = intentFilter?.action;
  if (!Array.isArray(actions)) {
    return false;
  }
  return actions.some((actionNode) =>
    SHARE_ACTIONS.has(actionNode?.$?.["android:name"])
  );
}

/**
 * Pure manifest transformation exported so Node tests can verify idempotency
 * and exact intent-filter placement without needing Android SDK.
 */
function applyBackgroundShareManifest(androidManifest, options = {}) {
  const mimeTypes = normalizeMimeTypes(options?.mimeTypes);
  const manifest = androidManifest.manifest;
  if (!manifest) {
    throw new Error("withBackgroundShareIntake: Missing root <manifest> node.");
  }

  // 1. Ensure WAKE_LOCK permission for HeadlessJsTaskService.acquireWakeLockNow().
  if (!Array.isArray(manifest["uses-permission"])) {
    manifest["uses-permission"] = [];
  }
  const hasWakeLock = manifest["uses-permission"].some(
    (entry) => entry?.$?.["android:name"] === WAKE_LOCK_PERMISSION
  );
  if (!hasWakeLock) {
    manifest["uses-permission"].push({
      $: { "android:name": WAKE_LOCK_PERMISSION },
    });
  }

  const mainApplication =
    AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);

  // 2. Ensure .MainActivity stays singleTask and strip any ACTION_SEND/SEND_MULTIPLE filters.
  const mainActivity =
    AndroidConfig.Manifest.getMainActivityOrThrow(androidManifest);
  mainActivity.$ = {
    ...(mainActivity.$ || {}),
    "android:launchMode": "singleTask",
  };
  if (Array.isArray(mainActivity["intent-filter"])) {
    mainActivity["intent-filter"] = mainActivity["intent-filter"].filter(
      (filter) => !isShareIntentFilter(filter)
    );
  }

  // 3. Upsert transparent .ShareReceiverActivity trampoline.
  if (!Array.isArray(mainApplication.activity)) {
    mainApplication.activity = [];
  }
  const receiverActivityNode = {
    $: {
      "android:name": SHARE_RECEIVER_ACTIVITY,
      "android:exported": "true",
      "android:theme": "@android:style/Theme.Translucent.NoTitleBar",
      "android:taskAffinity": "",
      "android:excludeFromRecents": "true",
      "android:noHistory": "true",
      "android:launchMode": "standard",
    },
    "intent-filter": [
      buildShareIntentFilter("android.intent.action.SEND", mimeTypes),
      buildShareIntentFilter("android.intent.action.SEND_MULTIPLE", mimeTypes),
    ],
  };
  const existingReceiverIdx = mainApplication.activity.findIndex(
    (activity) => activity?.$?.["android:name"] === SHARE_RECEIVER_ACTIVITY
  );
  if (existingReceiverIdx >= 0) {
    mainApplication.activity[existingReceiverIdx] = receiverActivityNode;
  } else {
    mainApplication.activity.push(receiverActivityNode);
  }

  // 4. Upsert .ShareHeadlessTaskService.
  if (!Array.isArray(mainApplication.service)) {
    mainApplication.service = [];
  }
  const headlessServiceNode = {
    $: {
      "android:name": SHARE_HEADLESS_SERVICE,
      "android:exported": "false",
    },
  };
  const existingServiceIdx = mainApplication.service.findIndex(
    (service) => service?.$?.["android:name"] === SHARE_HEADLESS_SERVICE
  );
  if (existingServiceIdx >= 0) {
    mainApplication.service[existingServiceIdx] = headlessServiceNode;
  } else {
    mainApplication.service.push(headlessServiceNode);
  }

  return androidManifest;
}

function buildShareHeadlessTaskServiceKotlin(packageName) {
  return `package ${packageName}

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

class ShareHeadlessTaskService : HeadlessJsTaskService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    return try {
      super.onStartCommand(intent, flags, startId)
    } catch (t: Throwable) {
      postFallbackErrorNotification(
        this,
        "MoneyMe · Couldn't save transaction",
        t.message ?: "Background share failed. Open MoneyMe to add manually."
      )
      stopSelf(startId)
      START_NOT_STICKY
    }
  }

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val payloadJson = intent?.getStringExtra(EXTRA_PAYLOAD_JSON)?.trim()
    if (payloadJson.isNullOrEmpty()) {
      return null
    }
    val data = Arguments.createMap().apply {
      putString("payloadJson", payloadJson)
    }
    return HeadlessJsTaskConfig(
      TASK_NAME,
      data,
      TASK_TIMEOUT_MS,
      true
    )
  }

  companion object {
    const val EXTRA_PAYLOAD_JSON = "moneyme_share_payload_json"
    const val TASK_NAME = "MoneyMeBackgroundShare"
    const val TASK_TIMEOUT_MS = 30_000L
    const val SHARE_RESULT_CHANNEL_ID = "moneyme-share-intake"

    fun postFallbackErrorNotification(context: Context, title: String, body: String) {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
          if (manager != null) {
            val channel = NotificationChannel(
              SHARE_RESULT_CHANNEL_ID,
              "Share Intake Updates",
              NotificationManager.IMPORTANCE_HIGH
            ).apply {
              enableVibration(true)
              setShowBadge(true)
            }
            manager.createNotificationChannel(channel)
          }
        }

        val compat = NotificationManagerCompat.from(context)
        if (!compat.areNotificationsEnabled()) {
          return
        }
        if (
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.POST_NOTIFICATIONS
          ) != PackageManager.PERMISSION_GRANTED
        ) {
          return
        }

        val notification = NotificationCompat.Builder(context, SHARE_RESULT_CHANNEL_ID)
          .setSmallIcon(context.applicationInfo.icon)
          .setContentTitle(title)
          .setContentText(body)
          .setStyle(NotificationCompat.BigTextStyle().bigText(body))
          .setPriority(NotificationCompat.PRIORITY_HIGH)
          .setAutoCancel(true)
          .build()

        compat.notify((System.currentTimeMillis() and 0x7fffffffL).toInt(), notification)
      } catch (_: Throwable) {
        // Best-effort notification fallback.
      }
    }
  }
}
`;
}

function buildShareReceiverActivityKotlin(packageName) {
  return `package ${packageName}

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.provider.OpenableColumns
import com.facebook.react.HeadlessJsTaskService
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

class ShareReceiverActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    try {
      val payloadJson = buildPayloadJson(intent)
      try {
        HeadlessJsTaskService.acquireWakeLockNow(applicationContext)
      } catch (_: Throwable) {
        // Proceed even if wakelock acquisition fails on restricted OEM builds.
      }

      val serviceIntent = Intent(this, ShareHeadlessTaskService::class.java).apply {
        putExtra(ShareHeadlessTaskService.EXTRA_PAYLOAD_JSON, payloadJson)
      }
      startService(serviceIntent)
    } catch (t: Throwable) {
      ShareHeadlessTaskService.postFallbackErrorNotification(
        applicationContext,
        "MoneyMe · Couldn't save transaction",
        t.message ?: "Could not process shared receipt. Open MoneyMe to add manually."
      )
    } finally {
      finishNoTransition()
    }
  }

  private fun finishNoTransition() {
    finish()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      overrideActivityTransition(OVERRIDE_TRANSITION_OPEN, 0, 0)
      overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, 0, 0)
    } else {
      @Suppress("DEPRECATION")
      overridePendingTransition(0, 0)
    }
  }

  private fun buildPayloadJson(incoming: Intent?): String {
    val root = JSONObject()
    val filesArray = JSONArray()

    if (incoming != null) {
      val uris = extractUris(incoming)
      for (uri in uris) {
        filesArray.put(extractFileJson(uri, incoming.type))
      }

      val text = incoming.getStringExtra(Intent.EXTRA_TEXT)?.trim()
      if (!text.isNullOrEmpty()) {
        root.put("text", text)
      }

      val metaTitle = (
        incoming.getCharSequenceExtra(Intent.EXTRA_TITLE)
          ?: incoming.getCharSequenceExtra(Intent.EXTRA_SUBJECT)
        )?.toString()?.trim()
      if (!metaTitle.isNullOrEmpty()) {
        root.put("metaTitle", metaTitle)
      }
    }

    root.put("files", filesArray)
    root.put("receivedAtMs", System.currentTimeMillis())
    return root.toString()
  }

  private fun extractUris(incoming: Intent): List<Uri> {
    val collected = LinkedHashSet<Uri>()
    when (incoming.action) {
      Intent.ACTION_SEND -> {
        val streamUri = incoming.parcelable<Uri>(Intent.EXTRA_STREAM)
        if (streamUri != null) {
          collected.add(streamUri)
        }
      }
      Intent.ACTION_SEND_MULTIPLE -> {
        val streamUris = incoming.parcelableArrayList<Uri>(Intent.EXTRA_STREAM)
        if (streamUris != null) {
          for (uri in streamUris) {
            if (uri != null) {
              collected.add(uri)
            }
          }
        }
      }
    }

    val clipData = incoming.clipData
    if (clipData != null) {
      for (i in 0 until clipData.itemCount) {
        val clipUri = clipData.getItemAt(i)?.uri
        if (clipUri != null) {
          collected.add(clipUri)
        }
      }
    }

    return collected.toList()
  }

  private fun extractFileJson(uri: Uri, fallbackMimeType: String?): JSONObject {
    var fileName: String? = null
    var size: Long? = null

    try {
      contentResolver.query(
        uri,
        arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
        null,
        null,
        null
      )?.use { cursor ->
        if (cursor.moveToFirst()) {
          val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
            fileName = cursor.getString(nameIdx)
          }
          val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
          if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
            size = cursor.getLong(sizeIdx)
          }
        }
      }
    } catch (_: Throwable) {
      // Fallback to URI string only.
    }

    val mimeType = try {
      contentResolver.getType(uri) ?: fallbackMimeType ?: "image/*"
    } catch (_: Throwable) {
      fallbackMimeType ?: "image/*"
    }

    val isGPayTimestamped = !fileName.isNullOrBlank() && GPAY_EPOCH_FILENAME_REGEX.containsMatchIn(fileName!!.trim())
    val pathValue = if (isGPayTimestamped) {
      uri.toString()
    } else {
      cacheFallbackFile(uri, fileName) ?: uri.toString()
    }

    return JSONObject().apply {
      if (!fileName.isNullOrBlank()) {
        put("fileName", fileName)
      }
      put("contentUri", uri.toString())
      put("path", pathValue)
      put("mimeType", mimeType)
      if (size != null && size!! >= 0L) {
        put("size", size)
      }
    }
  }

  private fun cacheFallbackFile(uri: Uri, fileName: String?): String? {
    return try {
      val dir = File(cacheDir, FALLBACK_CACHE_DIR)
      if (!dir.exists()) {
        dir.mkdirs()
      }
      pruneExpiredFallbackFiles(dir)

      val ext = extractSafeExtension(fileName)
      val outFile = File(dir, "share_\${System.currentTimeMillis()}_\${UUID.randomUUID().toString().take(8)}.\$ext")

      contentResolver.openInputStream(uri)?.use { input ->
        FileOutputStream(outFile).use { output ->
          val buffer = ByteArray(16 * 1024)
          var totalBytes = 0L
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) {
              break
            }
            totalBytes += read
            if (totalBytes > MAX_FALLBACK_BYTES) {
              outFile.delete()
              return null
            }
            output.write(buffer, 0, read)
          }
        }
      } ?: return null

      Uri.fromFile(outFile).toString()
    } catch (_: Throwable) {
      null
    }
  }

  private fun pruneExpiredFallbackFiles(dir: File) {
    val cutoff = System.currentTimeMillis() - FALLBACK_RETENTION_MS
    val children = dir.listFiles() ?: return
    for (child in children) {
      if (child.isFile && child.lastModified() < cutoff) {
        try {
          child.delete()
        } catch (_: Throwable) {
          // Ignore cleanup errors.
        }
      }
    }
  }

  private fun extractSafeExtension(fileName: String?): String {
    if (fileName.isNullOrBlank()) {
      return "png"
    }
    val dotIdx = fileName.lastIndexOf('.')
    if (dotIdx <= 0 || dotIdx == fileName.length - 1) {
      return "png"
    }
    val rawExt = fileName.substring(dotIdx + 1).lowercase()
    return if (SAFE_EXT_REGEX.matches(rawExt)) rawExt else "png"
  }

  private inline fun <reified T : Parcelable> Intent.parcelable(key: String): T? = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> getParcelableExtra(key, T::class.java)
    else -> @Suppress("DEPRECATION") getParcelableExtra(key) as? T
  }

  private inline fun <reified T : Parcelable> Intent.parcelableArrayList(key: String): ArrayList<T>? = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> getParcelableArrayListExtra(key, T::class.java)
    else -> @Suppress("DEPRECATION") getParcelableArrayListExtra(key)
  }

  companion object {
    private val GPAY_EPOCH_FILENAME_REGEX = Regex("^\\\\d{10,13}\\\\s*-")
    private val SAFE_EXT_REGEX = Regex("^(png|jpe?g|webp|heic|pdf)$")
    private const val FALLBACK_CACHE_DIR = "share-fallback"
    private const val FALLBACK_RETENTION_MS = 24L * 60L * 60L * 1000L
    private const val MAX_FALLBACK_BYTES = 15L * 1024L * 1024L
  }
}
`;
}

function withBackgroundShareIntake(config, props = {}) {
  const mimeTypes = normalizeMimeTypes(props?.mimeTypes);

  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyBackgroundShareManifest(modConfig.modResults, {
      mimeTypes,
    });
    return modConfig;
  });

  config = withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const packageName = modConfig.android?.package || "com.moneyme.app";
      const packagePath = packageName.split(".").join(path.sep);
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        packagePath
      );
      fs.mkdirSync(targetDir, { recursive: true });

      fs.writeFileSync(
        path.join(targetDir, "ShareHeadlessTaskService.kt"),
        buildShareHeadlessTaskServiceKotlin(packageName),
        "utf8"
      );
      fs.writeFileSync(
        path.join(targetDir, "ShareReceiverActivity.kt"),
        buildShareReceiverActivityKotlin(packageName),
        "utf8"
      );

      return modConfig;
    },
  ]);

  return config;
}

module.exports = withBackgroundShareIntake;
module.exports.applyBackgroundShareManifest = applyBackgroundShareManifest;
module.exports.buildShareHeadlessTaskServiceKotlin =
  buildShareHeadlessTaskServiceKotlin;
module.exports.buildShareReceiverActivityKotlin =
  buildShareReceiverActivityKotlin;
