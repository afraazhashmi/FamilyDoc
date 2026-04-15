/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ['tesseract.js', '@xenova/transformers'],
  },
}

module.exports = nextConfig
