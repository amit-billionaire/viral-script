/** @type {import('next').NextConfig} */
const nextConfig = {
  api: {
    bodyParser: false,
  },
  experimental: {
    serverComponentsExternalPackages: ['fluent-ffmpeg', 'sharp'],
  },
};

export default nextConfig;
