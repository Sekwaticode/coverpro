import type { CaseFile } from "./types";

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-black/8 bg-white p-5">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Text({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1.5 text-xs leading-5 break-words whitespace-pre-wrap text-[#4d4a46]">
      {children}
    </p>
  );
}

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Uploaded files: images as thumbnails, everything else as a link. */
export function Files({ files }: { files: CaseFile[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.fileId} className="max-w-full">
          <a
            href={file.fileUrl}
            target="_blank"
            rel="noreferrer"
            title={file.fileName}
            className="block max-w-full overflow-hidden rounded-lg border border-black/10 bg-white text-[11px] font-semibold hover:border-black/25"
          >
            {file.mimeType.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={file.fileUrl}
                alt={file.fileName}
                loading="lazy"
                className="h-24 w-32 object-cover"
              />
            ) : (
              <span className="block truncate px-3 py-2">
                {file.fileName}{" "}
                <span className="font-normal text-[#6f6975]">{size(file.fileSize)}</span>
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}
