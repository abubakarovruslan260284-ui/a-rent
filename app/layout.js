import './globals.css';

export const metadata = {
  title: 'A-rent — учёт аренды',
  description: 'Учёт аренды коммерческой недвижимости: объекты, арендаторы, начисления, коммуналка',
  manifest: '/manifest.json',
};

export const viewport = {
  themeColor: '#0f1117',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
