import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the client detect when it's talking to a different server build (new deploy,
  // or a dev server restart) and auto-recover with a full reload instead of a silent,
  // stale client-side navigation. Set DEPLOYMENT_VERSION/GIT_SHA in CI for a stable
  // per-release id; the timestamp fallback still changes on every server start.
  deploymentId: process.env.DEPLOYMENT_VERSION || process.env.GIT_SHA || String(Date.now()),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
