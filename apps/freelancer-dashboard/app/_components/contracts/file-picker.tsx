"use client";

// Same file in the client, freelancer and agency dashboards (keep in sync).
import { Icon } from "@iconify/react";
import { useState } from "react";

/** A file as the API returns it. */
export type StoredFile = {
  fileId: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
};

/** A new file as the API expects it: base64, not yet stored. */
export type NewFile = { fileName: string; fileUrl: string };

// The API enforces the same limits.
const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 14 * 1024 * 1024;

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const readFile = (file: File) =>
  new Promise<NewFile>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ fileName: file.name, fileUrl: String(reader.result) });
    reader.onerror = () => reject(new Error(`“${file.name}” couldn't be read.`));
    reader.readAsDataURL(file);
  });

export const readFiles = (files: File[]) => Promise.all(files.map(readFile));

export function FilePicker({
  label,
  files,
  disabled,
  onChange,
}: {
  label: string;
  files: File[];
  disabled?: boolean;
  onChange: (files: File[]) => void;
}) {
  const [error, setError] = useState("");

  const add = (picked: File[]) => {
    const next = [...files, ...picked];
    if (next.length > MAX_FILES) return setError(`You can attach up to ${MAX_FILES} files.`);
    const tooBig = picked.find((file) => file.size > MAX_FILE_BYTES);
    if (tooBig) {
      return setError(`“${tooBig.name}” is larger than 5 MB. Share it with a link instead.`);
    }
    if (picked.some((file) => !file.size)) return setError("One of the files is empty.");
    if (next.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) {
      return setError("The files can be up to 14 MB together.");
    }
    setError("");
    onChange(next);
  };

  return (
    <div>
      <label
        className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 px-3 py-2 text-xs font-semibold focus-within:border-[#e8552a] ${
          disabled || files.length >= MAX_FILES
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer hover:bg-black/3"
        }`}
      >
        <Icon icon="solar:upload-minimalistic-linear" width="16" />
        {label}
        <input
          type="file"
          multiple
          className="sr-only"
          disabled={disabled || files.length >= MAX_FILES}
          onChange={(event) => {
            add([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </label>
      <p className="mt-1.5 text-[10px] text-[#6f6975]">
        Photos, PDFs, documents or a .zip. Up to {MAX_FILES} files, 5 MB each.
      </p>
      {error && (
        <p className="mt-1.5 text-[11px] text-[#a65050]" role="alert">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-2 rounded-lg bg-black/3 px-3 py-2 text-xs"
            >
              <Icon icon="solar:file-linear" width="16" className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="shrink-0 text-[#6f6975]">{size(file.size)}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
                onClick={() => {
                  setError("");
                  onChange(files.filter((_, position) => position !== index));
                }}
                className="shrink-0 cursor-pointer text-[#6f6975] hover:text-[#1b1522]"
              >
                <Icon icon="solar:close-circle-linear" width="16" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Links to uploaded files. */
export function FileLinks({ files }: { files?: StoredFile[] }) {
  if (!files?.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {files.map((file) => (
        <li key={file.fileId} className="max-w-full">
          <a
            href={file.fileUrl}
            target="_blank"
            rel="noreferrer"
            className="flex max-w-full items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1b1522] hover:bg-black/3"
          >
            <Icon
              icon={file.mimeType.startsWith("image/") ? "solar:gallery-linear" : "solar:file-linear"}
              width="14"
              className="shrink-0"
            />
            <span className="truncate">{file.fileName}</span>
            <span className="shrink-0 font-normal text-[#6f6975]">{size(file.fileSize)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
