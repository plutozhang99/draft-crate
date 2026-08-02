import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@openai/codex", "exceljs"],
};

export default nextConfig;
