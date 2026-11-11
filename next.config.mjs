/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
  async redirects() {
    return [
      { source: '/portfolio', destination: '/case-studies', permanent: true },
      { source: '/services.html', destination: '/services', permanent: true },
      { source: '/about.html', destination: '/about', permanent: true },
      { source: '/blog.html', destination: '/blog', permanent: true },
      { source: '/blog-post.html', destination: '/blog-post', permanent: true },
      { source: '/contact.html', destination: '/contact', permanent: true },
      { source: '/privacy-policy.html', destination: '/privacy-policy', permanent: true },
    ];
  },
  async rewrites() {
    if (process.env.NODE_ENV === 'production') return [];
    return {
      fallback: [
        { source: '/api/:path*', destination: 'http://127.0.0.1:4000/api/:path*' },
        { source: '/uploads/:path*', destination: 'http://127.0.0.1:4000/uploads/:path*' },
      ],
    };
  },
};

export default nextConfig;
