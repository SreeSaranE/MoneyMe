import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import type { SqliteExecutor } from "@/data/db/types";
import {
  buildBackupFileName,
  parseAndValidateBackup,
  serializeBackup,
  type MoneyMeBackupV1,
} from "./backupService";

export interface ExportFileResult {
  fileName: string;
  uri: string;
}

export interface PickedBackupFile {
  fileName: string;
  backup: MoneyMeBackupV1;
}

/**
 * Writes a versioned JSON backup into app cache and opens the native offline
 * share/save sheet (Android Storage Access Framework / Files / Drive).
 */
export async function exportBackupToFile(
  db: SqliteExecutor
): Promise<ExportFileResult> {
  const fileName = buildBackupFileName();
  const payload = serializeBackup(db);
  const file = new File(Paths.cache, fileName);

  await file.write(payload);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Native file sharing is unavailable on this device.");
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Export MoneyMe Backup",
    UTI: "public.json",
  });

  return { fileName, uri: file.uri };
}

/**
 * Opens Android's system document picker, reads the chosen backup JSON file,
 * and validates its MoneyMe schema. Returns null if the user cancels.
 */
export async function pickBackupJsonFile(): Promise<PickedBackupFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "text/plain", "*/*"],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const file = new File(asset.uri);
  const rawJson = await file.text();
  const backup = parseAndValidateBackup(rawJson);

  return {
    fileName: asset.name ?? "backup.json",
    backup,
  };
}
