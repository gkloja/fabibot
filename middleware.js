// Páginas de notícias encerradas definitivamente (decisão do Gabriel, 2026-12-26).
// 410 Gone sinaliza ao Google remoção permanente, mais rápido que 404.
export default function middleware() {
  return new Response(
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Página removida</title></head><body><h1>Página removida</h1><p>As páginas de notícias da Fabi Bot foram encerradas. <a href="/">Voltar para a página inicial</a></p></body></html>',
    { status: 410, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'public, max-age=3600' } }
  );
}
export const config = {
  matcher: ['/noticias', '/noticias/:path*', '/noticia/:path*', '/sites/:path*', '/noticias-em-pausa.html'],
};
