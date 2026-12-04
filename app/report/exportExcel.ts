import type { ReportRow } from "@/utils/tracking/report";
import { COLUMNS } from "./columns";

const WIB_OFFSET_MS = 7 * 3_600_000;

// Excel tidak mengenal zona waktu dan library ini menulis tanggal sebagai UTC,
// jadi waktunya digeser ke WIB supaya jam di Excel sama dengan di tabel.
const toExcelDate = (iso: string) => new Date(new Date(iso).getTime() + WIB_OFFSET_MS);

const HEADER = {
  fontWeight: "bold",
  textColor: "#FFFFFF",
  backgroundColor: "#06334D",
  alignVertical: "center",
  height: 22,
} as const;

export async function exportReportToExcel(rows: ReportRow[]) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");

  const header = COLUMNS.map((column) => ({
    ...HEADER,
    value: column.label,
    align: column.kind === "number" || column.kind === "money" ? ("right" as const) : undefined,
  }));

  const body = rows.map((row) =>
    COLUMNS.map((column) => {
      const value = column.value(row);
      if (value === null || value === "") return null;

      switch (column.kind) {
        case "date":
          return { type: Date, value: toExcelDate(String(value)), format: "dd mmm yyyy hh:mm" };
        case "money":
          return { type: Number, value: Number(value), format: '"Rp"#,##0' };
        case "number":
          return column.key === "duration"
            ? { type: Number, value: Math.round(Number(value) * 10) / 10, format: '0.0" jam"' }
            : { type: Number, value: Number(value) };
        default:
          return { type: String, value: String(value) };
      }
    })
  );

  const stamp = new Date()
    .toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })
    .replace(/-/g, "");

  await writeExcelFile([header, ...body], {
    sheet: "Laporan",
    columns: COLUMNS.map((column) => ({ width: column.width })),
    stickyRowsCount: 1,
    stickyColumnsCount: 1,
  }).toFile(`laporan-resi-${stamp}.xlsx`);
}
