/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Kept out of the webpack bundle so their native binaries and worker
    // files are resolved from node_modules at runtime instead.
    serverComponentsExternalPackages: ['@xenova/transformers', 'pdf-parse'],

    // pdfjs-dist (inside pdf-parse) pulls in @napi-rs/canvas via a dynamic
    // import wrapped in try/catch, which Vercel's file tracing cannot see.
    // Without the package the module throws "DOMMatrix is not defined" at
    // load time and the whole route 500s, so include it explicitly.
    outputFileTracingIncludes: {
      '/api/process-document': ['./node_modules/@napi-rs/canvas/**/*'],
    },
  },
}

module.exports = nextConfig
