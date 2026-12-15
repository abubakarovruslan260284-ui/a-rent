// Отдаёт странице адрес и публичный ключ Supabase из переменных окружения Vercel.
export const dynamic = 'force-static';

export function GET() {
  const cfg = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  };
  return new Response('window.BH_CFG=' + JSON.stringify(cfg) + ';', {
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
