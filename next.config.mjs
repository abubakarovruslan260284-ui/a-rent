/** @type {import('next').NextConfig} */
// Внутренняя версия для здания Бахамберг живёт в public/app.html.
// Все прежние адреса ведут на неё.
const old = ['dashboard', 'property', 'month', 'more', 'onboarding', 'login', 'tenants', 'utility', 'charges'];

const nextConfig = {
  async redirects() {
    return [
      { source: '/', destination: '/app.html', permanent: false },
      ...old.map((p) => ({ source: '/' + p, destination: '/app.html', permanent: false })),
    ];
  },
};

export default nextConfig;
