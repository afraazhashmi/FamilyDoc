/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Kept out of the webpack bundle so their native binaries and worker
    // files are resolved from node_modules at runtime instead.
    serverComponentsExternalPackages: ['@xenova/transformers', 'pdf-parse'],
  },
}

module.exports = nextConfig
