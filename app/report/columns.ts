import {
  formatDateTime,
  formatDuration,
  formatRupiah,
  type ReportRow,
} from "@/utils/tracking/report";

export const SHARE_BASE_URL =
  process.env.NEXT_PUBLIC_SHARE_BASE_URL ?? "https://offline-tracking.vercel.app";

export type ColumnKind = "text" | "mono" | "date" | "number" | "money";

export interface ReportColumn {
  key: string;
  label: string;
  group: string;
  kind: ColumnKind;
  /** Lebar kolom di Excel, dalam karakter. */
  width: number;
  /** Nilai mentah: untuk urutan tabel dan sel Excel. */
  value: (row: ReportRow) => string | number | null;
  /** Teks yang ditampilkan di tabel. */
  display?: (row: ReportRow) => string;
}

export const COLUMNS: ReportColumn[] = [
  { key: "resi", label: "Resi", group: "Pengiriman", kind: "mono", width: 21, value: (r) => r.resi },
  { key: "status", label: "Status", group: "Pengiriman", kind: "text", width: 17, value: (r) => r.status },
  { key: "origin", label: "Asal", group: "Pengiriman", kind: "text", width: 30, value: (r) => r.origin },
  { key: "destination", label: "Tujuan", group: "Pengiriman", kind: "text", width: 30, value: (r) => r.destination },
  { key: "service", label: "Layanan", group: "Pengiriman", kind: "text", width: 11, value: (r) => r.service },

  { key: "createdAt", label: "Dibuat", group: "Waktu", kind: "date", width: 18, value: (r) => r.createdAt, display: (r) => formatDateTime(r.createdAt) },
  { key: "pickupAt", label: "Pickup pertama", group: "Waktu", kind: "date", width: 18, value: (r) => r.pickupAt, display: (r) => formatDateTime(r.pickupAt) },
  { key: "podAt", label: "POD", group: "Waktu", kind: "date", width: 18, value: (r) => r.podAt, display: (r) => formatDateTime(r.podAt) },
  { key: "duration", label: "Lama kirim", group: "Waktu", kind: "number", width: 15, value: (r) => r.durationHours, display: (r) => formatDuration(r.durationHours) },

  { key: "pieces", label: "Koli", group: "Paket", kind: "number", width: 7, value: (r) => r.pieces },
  { key: "weight", label: "Berat (kg)", group: "Paket", kind: "number", width: 11, value: (r) => r.weight },
  { key: "grossWeight", label: "Aktual (kg)", group: "Paket", kind: "number", width: 11, value: (r) => r.grossWeight },
  { key: "volumeWeight", label: "Volume (kg)", group: "Paket", kind: "number", width: 12, value: (r) => r.volumeWeight },

  { key: "price", label: "Biaya", group: "Biaya", kind: "money", width: 13, value: (r) => r.price, display: (r) => formatRupiah(r.price) },

  { key: "lastCity", label: "Posisi terakhir", group: "Posisi", kind: "text", width: 16, value: (r) => r.lastCity },
  { key: "lastUpdate", label: "Update terakhir", group: "Posisi", kind: "date", width: 18, value: (r) => r.lastUpdate, display: (r) => formatDateTime(r.lastUpdate) },
  { key: "link", label: "Link tracking", group: "Posisi", kind: "text", width: 50, value: (r) => `${SHARE_BASE_URL}/${r.resi}` },
];

export const displayValue = (column: ReportColumn, row: ReportRow) => {
  if (column.display) return column.display(row);
  const value = column.value(row);
  return value === null || value === "" ? "" : String(value);
};

export const sortValue = (column: ReportColumn, row: ReportRow) => {
  const value = column.value(row);
  if (value === null || value === "") return null;
  return column.kind === "date" ? new Date(value).getTime() : value;
};
