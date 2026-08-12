/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {
    // admin Documents upload goes through a server action; default cap is 1 MB
    serverActions: { bodySizeLimit: '25mb' },
  },
};

export default nextConfig;
