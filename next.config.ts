import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Email parsers run on the server only; keep them out of the bundle.
  serverExternalPackages: ["mailparser", "@kenjiuno/msgreader", "unpdf"],
};

export default nextConfig;
