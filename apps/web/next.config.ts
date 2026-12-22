import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false,
  output: process.env.SATQUERY_STANDALONE === "1" ? "standalone" : undefined,
  turbopack: { root: import.meta.dirname },
};
export default config;
