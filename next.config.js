/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // TODO: add Vercel Blob public hostname once bucket is provisioned
    remotePatterns: [
      { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' }
    ]
  },
  experimental: {
    serverActions: { bodySizeLimit: '4mb' }
  }
};

module.exports = nextConfig;
