import { PageHeader } from "./admin-shell";
import { EmptyState, ErrorBanner, Pagination, TableShell } from "./ui";
import { fetchAdmin } from "./fetch-admin";

const PAGE_SIZE = 20;

export type Column<T> = { heading: string; cell: (row: T) => React.ReactNode; wide?: boolean };

/** A paginated admin list loaded from /admin/moderation/<source>. */
export async function QueuePage<T extends { id: string }>({
  searchParams,
  source,
  eyebrow,
  title,
  description,
  empty,
  columns,
}: {
  searchParams: Promise<{ offset?: string }>;
  source: string;
  eyebrow: string;
  title: string;
  description: string;
  empty: string;
  columns: Column<T>[];
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const { data, error } = await fetchAdmin<{ results: T[]; hasMore: boolean }>(
    `/admin/moderation/${source}?limit=${PAGE_SIZE}&offset=${offset}`,
  );
  const rows = data?.results ?? [];

  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      {error && <ErrorBanner message={error} />}
      <TableShell
        title={title}
        description="Every action here is recorded in the audit log"
        count={rows.length}
        footer={
          <Pagination
            offset={offset}
            limit={PAGE_SIZE}
            count={rows.length}
            hasMore={data?.hasMore ?? false}
            basePath={`/${source}`}
          />
        }
      >
        <table className="w-full min-w-180 border-collapse text-left">
          <thead className="bg-[#fdf9f7] text-[10px] font-semibold tracking-[.08em] text-[#817d79] uppercase">
            <tr>
              {columns.map((column) => (
                <th key={column.heading} className="px-5 py-3">
                  {column.heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-black/6 align-top text-xs">
                {columns.map((column) => (
                  <td
                    key={column.heading}
                    className={`px-5 py-4 ${column.wide ? "max-w-96 break-words whitespace-pre-line" : ""}`}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !error && <EmptyState label={empty} />}
      </TableShell>
    </>
  );
}
