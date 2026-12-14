/** @type {import('next').NextConfig} */
const nextConfig = {
  // Emit a self-contained server (server.js) with only the traced runtime
  // dependencies, so the production image does not need full node_modules.
  output: "standalone",
  reactCompiler: false,
};

export default nextConfig;
