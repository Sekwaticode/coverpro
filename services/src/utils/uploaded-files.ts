import type { StoredFile } from "../database/schema.js";
import { ApiError } from "./api-error.js";
import { uploadDocuments } from "./upload-documents.js";

export const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// Base64 adds a third, and the API accepts bodies of up to 20 MB.
const MAX_TOTAL_BYTES = 14 * 1024 * 1024;

const DATA_URL =
  /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9-]+=[^;,]+)*;base64,([a-zA-Z0-9+/]+={0,2})$/i;

// Anything a browser would run as a page. Work like this can be sent as a .zip or a link.
const ACTIVE_CONTENT = /html|svg|xml|javascript|ecmascript/i;
const ACTIVE_EXTENSION = /\.(x?html?|svg|xml|m?js)$/i;
const OFFICE = /^application\/vnd\.openxmlformats-officedocument\./;

export const isActiveContent = (fileName: string, mimeType: string) =>
  ACTIVE_EXTENSION.test(fileName) || (ACTIVE_CONTENT.test(mimeType) && !OFFICE.test(mimeType));

/**
 * Reads the `files` of a request body: [{ fileName, fileUrl }], where fileUrl is a base64
 * data URL. Only new files are accepted, never links. Type and size come from the data.
 */
export const filesFrom = (body: unknown): StoredFile[] => {
  const raw = (body as { files?: unknown } | null | undefined)?.files;
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new ApiError(400, "Files are invalid.");
  if (raw.length > MAX_FILES) throw new ApiError(400, `You can attach up to ${MAX_FILES} files.`);

  let total = 0;
  return raw.map((value) => {
    const file = value as { fileName?: unknown; fileUrl?: unknown } | null;
    const fileName = typeof file?.fileName === "string" ? file.fileName.trim() : "";
    const fileUrl = typeof file?.fileUrl === "string" ? file.fileUrl : "";
    const match = DATA_URL.exec(fileUrl);
    if (!fileName || fileName.length > 255 || !match) {
      throw new ApiError(400, "One of the files is empty or couldn't be read.");
    }
    const mimeType = match[1]!.toLowerCase();
    if (isActiveContent(fileName, mimeType)) {
      throw new ApiError(400, `“${fileName}” can't be uploaded as is. Put it in a .zip file first.`);
    }
    const fileSize = Buffer.from(match[2]!, "base64").byteLength;
    total += fileSize;
    if (fileSize > MAX_FILE_BYTES) throw new ApiError(400, "Each file must be 5 MB or smaller.");
    if (total > MAX_TOTAL_BYTES) throw new ApiError(400, "The files can be up to 14 MB together.");
    return { fileId: "", fileUrl, fileName, mimeType, fileSize };
  });
};

export const storeFiles = (folder: string, files: StoredFile[]) =>
  uploadDocuments(`/onemarketplace/${folder}`, files);
