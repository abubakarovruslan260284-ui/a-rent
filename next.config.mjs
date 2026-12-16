/** @type {import('next').NextConfig} */
// Внутренняя версия для здания Бахамберг живёт в public/app.html.
// Все прежние адреса ведут на неё.
const old = ['dashboard', 'property', 'month', 'more', 'onboarding', 'login', 'tenants', 'utility', 'charges'];

const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
const origin = api ? new URL(api).origin : '';
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "manifest-src 'self'",
  ("connect-src 'self' " + origin).trim(),
].join('; ');

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        ],
      },
      {
        source: '/app.html',
        headers: [
          { key: 'Content-Security-Policy', value: policy },
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/', destination: '/app.html', permanent: false },
      ...old.map((p) => ({ source: '/' + p, destination: '/app.html', permanent: false })),
    ];
  },
};

export default nextConfig;
