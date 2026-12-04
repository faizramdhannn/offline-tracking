import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Laporan Resi | Tracking Pengiriman Torch",
  description:
    "Tempel banyak nomor resi sekaligus untuk melihat ringkasan pengiriman dan mengunduhnya sebagai Excel.",
  robots: { index: false, follow: false },
};

export default function ReportLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
