import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DraftCrate — Local listing studio",
  description: "Turn folders of resale photos into reviewed, platform-ready listing drafts.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
