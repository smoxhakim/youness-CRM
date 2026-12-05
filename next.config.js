/** @type {import('next').NextConfig} */
const nextConfig = {
  // Production builds write to a separate directory when NEXT_BUILD_DIR is set.
  // `next build` otherwise overwrites .next underneath a running `next dev`,
  // which leaves any open browser tab pointing at chunk hashes that no longer
  // exist: HMR 404s, React stops hydrating, and buttons silently do nothing.
  distDir: process.env.NEXT_BUILD_DIR || '.next',

  images: {
    // TODO: add Vercel Blob public hostname once bucket is provisioned
    remotePatterns: [
      { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' }
    ]
  },
  // Explicit so a platform default can never block the barcode scanner: the
  // camera is allowed for this origin only, and for no embedded third party.
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(self)' }] }
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '4mb' }
  }
};

module.exports = nextConfig;
