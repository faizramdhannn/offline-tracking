import type { CourierApiResponse, LionSttRaw } from "@/types/courierApi";
import { toTitleCase } from "./format";

export type ReportTone = "done" | "progress" | "problem" | "neutral";

export interface ReportRow {
  resi: string;
  courier: string;
  status: string;
  tone: ReportTone;
  origin: string;
  destination: string;
  service: string;
  createdAt: string | null;
  pickupAt: string | null;
  podAt: string | null;
  /** Lama pengiriman pickup → POD, dalam jam. */
  durationHours: number | null;
  pieces: number | null;
  weight: number | null;
  grossWeight: number | null;
  volumeWeight: number | null;
  price: number | null;
  lastCity: string;
  lastUpdate: string | null;
}

const STATUS: Record<string, [string, ReportTone]> = {
  POD: ["Terkirim", "done"],
  DEL: ["Diantar kurir", "progress"],
  KONDISPATCH: ["Siap diantar", "progress"],
  CNX: ["Dibatalkan", "problem"],
  DEX: ["Gagal kirim", "problem"],
  CODREJ: ["COD ditolak", "problem"],
  RTS: ["Retur", "problem"],
  RTSHQ: ["Retur", "problem"],
  BKD: ["Dibuat", "neutral"],
  SHPCRT: ["Dibuat", "neutral"],
  PUP: ["Dijemput", "progress"],
};

const statusOf = (code: string): [string, ReportTone] =>
  STATUS[code] ??
  (/^(CRR|SHP)/.test(code)
    ? ["Menunggu pickup", "neutral"]
    : /RTS|RETURN/.test(code)
    ? ["Retur", "problem"]
    : ["Dalam perjalanan", "progress"]);

/** "PANCORAN MAS, DEPOK, DEPOK" → "Pancoran Mas, Depok" */
const tidyArea = (text?: string) =>
  toTitleCase(
    (text ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part, i, all) => part && part !== all[i - 1])
      .join(", ")
  );

const time = (iso?: string | null) => (iso ? new Date(iso).getTime() : NaN);

const parseLion = (stt: LionSttRaw, resi: string): ReportRow => {
  // Riwayat Lion tidak selalu urut waktu (event kurir pickup bisa di depan)
  const history = [...stt.history].sort(
    (a, b) => time(a.datetime) - time(b.datetime)
  );

  const first = (codes: string[]) =>
    history.find((h) => codes.includes(h.status_code))?.datetime ?? null;

  const last = history.at(-1);
  const code = stt.status_code || last?.status_code || "";
  const [status, tone] = statusOf(code);

  const pickupAt = first(["CRRPIC", "PUP"]);
  const podAt = first(["POD"]);
  const durationHours =
    pickupAt && podAt ? (time(podAt) - time(pickupAt)) / 3_600_000 : null;

  return {
    resi,
    courier: "Lion Parcel",
    status,
    tone,
    origin: tidyArea(stt.origin),
    destination: tidyArea(stt.destination),
    service: stt.product_type ?? "",
    createdAt: first(["BKD", "SHPCRT"]) ?? history[0]?.datetime ?? null,
    pickupAt,
    podAt,
    durationHours,
    pieces: stt.pieces ?? null,
    weight: stt.chargeable_weight ?? null,
    grossWeight: stt.gross_weight ?? null,
    volumeWeight: stt.volume_weight ?? null,
    price: stt.chargeable_total_tariff ?? null,
    lastCity: toTitleCase(last?.city ?? ""),
    lastUpdate: last?.datetime ?? null,
  };
};

export const buildReportRow = (
  raw: CourierApiResponse | null,
  resi: string
): ReportRow | null => {
  const lion = raw?.stts?.[0];
  if (lion) return parseLion(lion, resi);

  // SiCepat: hanya field yang tersedia; koli dan biaya tidak dikirim API-nya
  const sicepat = raw?.sicepat?.result;
  if (!sicepat) return null;

  const history = sicepat.track_history ?? [];
  const lastEvent = history.at(-1);
  const delivered = history.some((h) => h.status === "DELIVERED");
  const podAt = delivered ? sicepat.POD_receiver_time ?? null : null;
  const pickupAt = history.find((h) => h.status === "IN")?.date_time ?? null;
  const [status, tone] = delivered
    ? (["Terkirim", "done"] as const)
    : (["Dalam perjalanan", "progress"] as const);

  return {
    resi,
    courier: "SiCepat",
    status,
    tone,
    origin: tidyArea(sicepat.sender_address),
    destination: tidyArea(sicepat.receiver_address),
    service: sicepat.service ?? "",
    createdAt: history[0]?.date_time ?? null,
    pickupAt,
    podAt,
    durationHours:
      pickupAt && podAt ? (time(podAt) - time(pickupAt)) / 3_600_000 : null,
    pieces: null,
    weight: sicepat.weight ?? null,
    grossWeight: null,
    volumeWeight: null,
    price: null,
    lastCity: toTitleCase(lastEvent?.city ?? ""),
    lastUpdate: lastEvent?.date_time ?? null,
  };
};

/** 18 → "18 jam", 49 → "2 hari 1 jam" */
export const formatDuration = (hours: number | null) => {
  if (hours === null || Number.isNaN(hours)) return "";

  const total = Math.max(0, Math.round(hours));
  const days = Math.floor(total / 24);
  const rest = total % 24;

  if (!days) return `${rest} jam`;
  return rest ? `${days} hari ${rest} jam` : `${days} hari`;
};

const WIB = { timeZone: "Asia/Jakarta" } as const;

export const formatDateTime = (iso: string | null) =>
  iso
    ? new Date(iso)
        .toLocaleString("id-ID", {
          ...WIB,
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
        .replace(/\./g, ":")
    : "";

export const formatRupiah = (value: number | null) =>
  value === null
    ? ""
    : new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(value);

/** Nomor resi dari teks tempelan: dipisah baris, spasi, koma, atau titik koma. */
export const parseResiList = (text: string) => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((resi) => resi.trim().toUpperCase())
      .filter(Boolean)
  ),
];

/** Baris untuk resi yang gagal dimuat, supaya tetap muncul di tabel dan Excel. */
export const errorRow = (resi: string, message: string): ReportRow => ({
  resi,
  courier: "",
  status: message,
  tone: "problem",
  origin: "",
  destination: "",
  service: "",
  createdAt: null,
  pickupAt: null,
  podAt: null,
  durationHours: null,
  pieces: null,
  weight: null,
  grossWeight: null,
  volumeWeight: null,
  price: null,
  lastCity: "",
  lastUpdate: null,
});
