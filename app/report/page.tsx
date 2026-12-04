"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import * as m from "motion/react-m";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCw,
} from "lucide-react";

import ThemeToggle from "../components/ThemeToggle";
import { CARD, EASE } from "../components/motion";
import { detectCourier } from "@/lib/couriers/detectCourier";
import {
  buildReportRow,
  errorRow,
  formatDuration,
  formatRupiah,
  parseResiList,
  type ReportRow,
} from "@/utils/tracking/report";
import { COLUMNS, sortValue } from "./columns";
import ReportTable, { type SortState, type TableItem } from "./ReportTable";

const MAX_RESI = 300;
// Cukup paralel untuk cepat, tapi tidak membanjiri API kurir
const CONCURRENCY = 4;

type Filter = "all" | "done" | "progress" | "problem";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "done", label: "Terkirim" },
  { key: "progress", label: "Dalam proses" },
  { key: "problem", label: "Bermasalah" },
];

const matches = (filter: Filter, row: ReportRow) =>
  filter === "all" ||
  (filter === "done" && row.tone === "done") ||
  (filter === "progress" && (row.tone === "progress" || row.tone === "neutral")) ||
  (filter === "problem" && row.tone === "problem");

async function loadRow(resi: string): Promise<ReportRow> {
  if (detectCourier(resi) === "unknown") {
    return errorRow(resi, "Format tidak dikenali");
  }

  try {
    const response = await fetch(`/api/tracking/${encodeURIComponent(resi)}`);
    const json = await response.json().catch(() => null);
    const row = response.ok ? buildReportRow(json, resi) : null;

    return (
      row ??
      errorRow(resi, response.status >= 500 ? "Gagal memuat" : "Tidak ditemukan")
    );
  } catch {
    return errorRow(resi, "Gagal memuat");
  }
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-3.5 sm:px-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 truncate font-display text-lg tabular-nums sm:text-xl">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-xs text-subtle">{hint}</p> : null}
    </div>
  );
}

export default function ReportPage() {
  const [text, setText] = useState("");
  const [items, setItems] = useState<TableItem[]>([]);
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<SortState>(null);
  const [exporting, setExporting] = useState(false);
  const runId = useRef(0);

  const parsed = useMemo(() => parseResiList(text), [text]);
  const overLimit = parsed.length > MAX_RESI;

  const run = async (resis: string[], fresh: boolean) => {
    const id = ++runId.current;
    const queue = new Set(resis);

    setItems((prev) =>
      fresh
        ? resis.map((resi) => ({ resi, state: "pending" }))
        : prev.map((item) =>
            queue.has(item.resi) ? { resi: item.resi, state: "pending" } : item
          )
    );
    if (fresh) {
      setFilter("all");
      setSort(null);
    }
    setRunning(true);

    const update = (next: TableItem) => {
      if (runId.current !== id) return;
      setItems((prev) => prev.map((item) => (item.resi === next.resi ? next : item)));
    };

    let cursor = 0;
    const worker = async () => {
      while (cursor < resis.length && runId.current === id) {
        const resi = resis[cursor++];
        update({ resi, state: "loading" });
        update({ resi, state: "done", row: await loadRow(resi) });
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, resis.length) }, worker)
    );
    if (runId.current === id) setRunning(false);
  };

  const submit = () => {
    if (!parsed.length || overLimit) return;
    setText(parsed.join("\n"));
    run(parsed, true);
  };

  const pasteFromClipboard = async () => {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      // Ditolak browser (mis. di dalam iframe): user tetap bisa Ctrl+V
    }
  };

  const rows = useMemo(
    () =>
      items.flatMap((item) => (item.state === "done" ? [item.row] : [])),
    [items]
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map(({ key }) => [key, rows.filter((r) => matches(key, r)).length])
      ) as Record<Filter, number>,
    [rows]
  );

  const visible = useMemo(() => {
    const filtered = items.filter(
      (item) => item.state !== "done" || matches(filter, item.row)
    );
    if (!sort) return filtered;

    const column = COLUMNS.find((c) => c.key === sort.key)!;
    // Baris yang masih dimuat atau kosong selalu di bawah
    return [...filtered].sort((a, b) => {
      const va = a.state === "done" ? sortValue(column, a.row) : null;
      const vb = b.state === "done" ? sortValue(column, b.row) : null;
      if (va === null) return vb === null ? 0 : 1;
      if (vb === null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [items, filter, sort]);

  const summary = useMemo(() => {
    const delivered = rows.filter((r) => r.durationHours !== null);
    // Resi batal/gagal tidak ikut dijumlahkan
    const totalPrice = rows
      .filter((r) => r.tone !== "problem")
      .reduce((sum, r) => sum + (r.price ?? 0), 0);
    const avgHours = delivered.length
      ? delivered.reduce((sum, r) => sum + (r.durationHours ?? 0), 0) / delivered.length
      : null;

    return { totalPrice, avgHours, deliveredCount: delivered.length };
  }, [rows]);

  const toggleSort = (key: string) =>
    setSort((prev) =>
      prev?.key !== key ? { key, dir: 1 } : prev.dir === 1 ? { key, dir: -1 } : null
    );

  const download = async () => {
    setExporting(true);
    try {
      const { exportReportToExcel } = await import("./exportExcel");
      await exportReportToExcel(
        visible.flatMap((item) => (item.state === "done" ? [item.row] : []))
      );
    } finally {
      setExporting(false);
    }
  };

  const failed = rows.filter((r) => !r.courier && r.status === "Gagal memuat");
  const progress = items.length ? rows.length / items.length : 0;

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-5 sm:pt-8">
          <header className="mb-5 flex items-center justify-between gap-3">
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
              >
                <ArrowLeft className="size-3.5" />
                Lacak satu resi
              </Link>
              <h1 className="text-lg sm:text-xl">Laporan Resi</h1>
            </div>
            <ThemeToggle />
          </header>

          <section className={`${CARD} p-5 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base">Daftar resi</h2>
              <span
                className={`text-xs tabular-nums ${overLimit ? "text-danger" : "text-subtle"}`}
              >
                {parsed.length} resi{overLimit ? ` · maksimal ${MAX_RESI}` : ""}
              </span>
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
              rows={6}
              spellCheck={false}
              placeholder={"Tempel nomor resi di sini, satu per baris\n99LP1795910026379\n99LP1796031702787"}
              aria-label="Daftar nomor resi"
              className="mt-3 block w-full resize-y rounded-xl border border-line bg-surface-2/50 px-3.5 py-3 font-mono text-sm uppercase leading-relaxed text-fg outline-none transition-colors placeholder:normal-case placeholder:text-subtle focus:border-accent"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-subtle">
                Pisahkan dengan baris baru, spasi, atau koma. Resi ganda dihitung sekali.
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={pasteFromClipboard}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm text-muted transition hover:bg-surface-2 hover:text-fg active:scale-[0.97]"
                >
                  <ClipboardPaste className="size-4" />
                  Tempel
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!parsed.length || overLimit || running}
                  className="group/btn inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 font-display text-sm text-primary-fg transition hover:brightness-110 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50"
                >
                  {running ? "Memuat…" : "Buat laporan"}
                  {running ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" />
                  )}
                </button>
              </div>
            </div>
          </section>

          {items.length > 0 ? (
            <m.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="mt-4 grid gap-4"
            >
              <section className={`${CARD} overflow-hidden`}>
                <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
                  <Stat label="Total resi" value={String(items.length)} hint={running ? `${rows.length} selesai dimuat` : undefined} />
                  <Stat label="Terkirim" value={String(counts.done)} />
                  <Stat label="Dalam proses" value={String(counts.progress)} />
                  <Stat label="Bermasalah" value={String(counts.problem)} hint="Batal, gagal, atau tidak ditemukan" />
                  <Stat label="Total biaya" value={formatRupiah(summary.totalPrice)} hint="Tanpa resi bermasalah" />
                  <Stat
                    label="Rata-rata lama kirim"
                    value={formatDuration(summary.avgHours) || "–"}
                    hint={summary.deliveredCount ? `dari ${summary.deliveredCount} resi terkirim` : "Pickup sampai POD"}
                  />
                </div>

                <div className="h-1 bg-surface-2">
                  <m.div
                    className="h-full origin-left bg-accent"
                    animate={{ scaleX: progress, opacity: running ? 1 : 0 }}
                    transition={{ scaleX: { duration: 0.4, ease: EASE }, opacity: { delay: running ? 0 : 0.6 } }}
                  />
                </div>
              </section>

              <section className={`${CARD} overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:px-4">
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter status">
                    {FILTERS.map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={filter === key}
                        onClick={() => setFilter(key)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs transition ${
                          filter === key
                            ? "bg-primary font-display text-primary-fg"
                            : "text-muted hover:bg-surface-2 hover:text-fg"
                        }`}
                      >
                        {label}
                        <span className="tabular-nums opacity-70">{counts[key]}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {failed.length > 0 && !running ? (
                      <button
                        type="button"
                        onClick={() => run(failed.map((r) => r.resi), false)}
                        className="inline-flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-sm text-muted transition hover:bg-surface-2 hover:text-fg"
                      >
                        <RotateCw className="size-4" />
                        Muat ulang {failed.length} gagal
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={download}
                      disabled={running || exporting || !rows.length}
                      className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-3.5 font-display text-sm text-primary-fg transition hover:brightness-110 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50"
                    >
                      {exporting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Download className="size-4" />
                      )}
                      Download Excel
                    </button>
                  </div>
                </div>

                {visible.length > 0 ? (
                  <ReportTable items={visible} sort={sort} onSort={toggleSort} />
                ) : (
                  <div className="flex flex-col items-center px-6 py-14 text-center">
                    <FileSpreadsheet className="size-8 text-subtle" />
                    <p className="mt-3 text-sm text-muted">Tidak ada resi di filter ini.</p>
                  </div>
                )}
              </section>
            </m.div>
          ) : null}
        </main>
      </MotionConfig>
    </LazyMotion>
  );
}
