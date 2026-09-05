/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Kept out of the webpack bundle so their native binaries and worker
    // files are resolved from node_modules at runtime instead.
    serverComponentsExternalPackages: ['@xenova/transformers', 'pdf-parse'],

    // pdfjs-dist (inside pdf-parse) pulls in @napi-rs/canvas via a dynamic
    // import wrapped in try/catch, which Vercel's file tracing cannot see.
    // Without it pdfjs throws "DOMMatrix is not defined" at load time and the
    // whole route 500s. The glob must cover the sibling platform packages too
    // (@napi-rs/canvas-linux-x64-gnu on Vercel) — the canvas package alone
    // fails with "Failed to load native binding".
    outputFileTracingIncludes: {
      '/api/process-document': ['./node_modules/@napi-rs/**/*'],
    },
  },
}

module.exports = nextConfig
