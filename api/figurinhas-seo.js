const BACKEND = process.env.FABI_STICKERS_PUBLIC_URL || 'http://br2.bronxyshost.com:4009';
const SITE = 'https://www.fabibot.com.br';
const PROXY = process.env.FABI_STICKERS_PROXY_URL || 'https://orange-hill-2e61.gbscabral15.workers.dev';

function esc(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}
function jsonLd(value) { return JSON.stringify(value).replace(/</g, '\\u003c'); }
function price(item) { return ((Number(item.priceCents) || (item.temAudio ? 25 : 15)) / 100).toFixed(2); }
function slugId(value) { return /^[a-zA-Z0-9_-]{1,80}$/.test(String(value || '')) ? String(value) : ''; }
function catalogRows(raw) { return Array.isArray(raw) ? raw : (raw && (raw.figurinhas || raw.data)) || []; }
function proxiedPath(path) {
  if (!/^\/(?:figurinhas_media|figurinhas_creator)\/[a-zA-Z0-9_-]+\.(?:mp4|webp)$/i.test(String(path || ''))) return '';
  return `${PROXY.replace(/\/$/, '')}/${new URL(BACKEND).host}/proxy?url=${encodeURIComponent(`${BACKEND.replace(/\/$/, '')}${path}`)}`;
}
function mediaUrl(item, kind) {
  const media = item.media && typeof item.media === 'object' ? item.media : {};
  return proxiedPath(item[kind + 'Url'] || media[kind] || '');
}
function posterUrl(item, id) {
  return mediaUrl(item, 'poster') || proxiedPath(`/figurinhas_media/${id}-poster.webp`);
}
function categorySlug(value) {
  return String(value || 'geral').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

async function loadCatalog() {
  const root = BACKEND.replace(/\/$/, '');
  const [catalogResponse, creatorResponse] = await Promise.all([
    fetch(root + '/figurinhas_loja.json', { headers: { accept: 'application/json' } }),
    fetch(root + '/api/creator/creations?limit=60', { headers: { accept: 'application/json' } })
  ]);
  if (!catalogResponse.ok) throw new Error('catalog_http_' + catalogResponse.status);
  const official = catalogRows(await catalogResponse.json()).filter(row => row && slugId(row.id) && /^[a-zA-Z0-9_-]+\.webp$/i.test(String(row.arquivo || '')));
  let community = [];
  if (creatorResponse.ok) {
    const payload = await creatorResponse.json();
    community = (payload.creations || []).filter(row => row && row.status === 'publicada' && slugId(row.id)).map(row => ({
      id: 'creator_' + row.id, nome: row.title || 'Criação da comunidade', descricao: row.description || '', description: row.description || '', categoria: row.category || 'comunidade', author: row.creator && (row.creator.displayName || row.creator.username) || 'Criador Fabi', packname: 'FabiBot Creator', temAudio: true, isAnimated: true, tags: row.tags || [], criadoEm: row.createdAt || '', compras: row.purchases || 0, favoritos: 0, visualizacoes: row.views || 0, source: 'community', creator: row.creator || {}, creatorSlug: row.slug || '', posterUrl: row.posterUrl || '', previewUrl: row.videoUrl || '', exampleUrl: row.videoUrl || '', priceCents: 20
    }));
  }
  return official.concat(community);
}

function page(item) {
  const id = String(item.id);
  const description = String(item.descricao || item.description || `${item.temAudio ? 'Figurinha com áudio' : 'Figurinha sem áudio'} para WhatsApp da Fabi Bot.`).trim().slice(0, 300);
  const category = String(item.categoria || 'geral');
  const titleBase = String(item.nome || description).trim().slice(0, 38);
  const title = `${titleBase} | Fabi Bot`;
  const tags = Array.isArray(item.tags) ? item.tags.map(String).filter(Boolean).slice(0, 8) : [];
  const character = String(item.personagem || '').trim();
  const metaDescription = `${description} Categoria ${category}. ${item.temAudio ? 'Com áudio' : 'Sem áudio'} por R$ ${price(item).replace('.', ',')}.`.slice(0, 155);
  const canonical = `${SITE}/figurinhas/${encodeURIComponent(id)}`;
  const example = mediaUrl(item, 'example');
  const preview = mediaUrl(item, 'preview');
  const poster = posterUrl(item, id);
  const offer = { '@type': 'Offer', price: price(item), priceCurrency: 'BRL', availability: 'https://schema.org/InStock', url: canonical, seller: { '@type': 'Organization', name: 'Fabi Bot', url: SITE } };
  const schema = { '@context': 'https://schema.org', '@type': 'Product', name: titleBase, description, category, keywords: tags.join(', '), sku: id, url: canonical, image: poster ? [poster] : undefined, brand: { '@type': 'Brand', name: 'Fabi Bot', logo: `${SITE}/assets/fabi-logo.webp` }, offers: offer };
  const breadcrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Figurinhas', item: `${SITE}/figurinhas` }, { '@type': 'ListItem', position: 2, name: titleBase, item: canonical }] };
  const video = example || preview;
  const mediaBlock = `<figure class="media-frame">${video ? `<video class="main-example-video" controls playsinline preload="metadata" poster="${SITE}/assets/fabi-logo.webp" width="480" height="480"><source src="${esc(video)}" type="video/mp4"></video>` : `<div class="brand-poster"><img src="${SITE}/assets/fabi-logo.webp" alt="Fabi Bot" width="180" height="180"><strong>FABI<span>BOT</span></strong><small>EXEMPLO NO WHATSAPP</small></div>`}<span class="video-watermark" aria-hidden="true">FABI BOT</span><figcaption>${video ? 'Exemplo no WhatsApp' : 'Fabi Bot'}</figcaption></figure><div class="sticker-preview"><img src="${esc(poster)}" alt="Prévia da figurinha: ${esc(description)}" width="112" height="112" loading="lazy"><div><strong>Figurinha original</strong><span>Prévia da reação que você recebe no WhatsApp.</span></div></div>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(metaDescription)}"><meta name="keywords" content="${esc(tags.join(', '))}"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="theme-color" content="#b6ff5b"><link rel="canonical" href="${esc(canonical)}"><link rel="icon" type="image/png" href="${SITE}/assets/fabi-favicon.png"><link rel="apple-touch-icon" href="${SITE}/apple-touch-icon.png"><meta property="og:type" content="product"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="Fabi Bot"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(metaDescription)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(poster)}"><meta property="og:image:secure_url" content="${esc(poster)}"><meta property="og:image:type" content="image/webp"><meta property="og:image:width" content="480"><meta property="og:image:height" content="480"><meta property="og:image:alt" content="${esc(titleBase)} — figurinha da Fabi Bot"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(metaDescription)}"><meta name="twitter:image" content="${esc(poster)}"><meta name="twitter:image:alt" content="${esc(titleBase)} — figurinha da Fabi Bot"><script type="application/ld+json">${jsonLd(schema)}</script><script type="application/ld+json">${jsonLd(breadcrumb)}</script><style>
:root{--ink:#11140f;--paper:#f5f7ee;--green:#b6ff5b;--deep:#103b25;--muted:#687463;--line:#dce4d5}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(circle at 85% 8%,#dfffad 0,transparent 24rem),var(--paper);color:var(--ink);font:16px/1.6 Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.detail-header{width:min(1180px,calc(100% - 40px));margin:auto;padding:22px 0;display:flex;align-items:center;justify-content:space-between;gap:20px}.detail-brand{display:inline-flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none}.detail-brand img{width:44px;height:44px;border-radius:13px}.detail-brand strong{display:block;font-size:18px;letter-spacing:-.06em;line-height:1}.detail-brand strong span{color:#48a928}.detail-brand small{display:block;color:var(--muted);font-size:9px;font-weight:900;letter-spacing:.18em}.detail-back{color:var(--deep);font-weight:800;text-decoration:none}.detail-main{width:min(1180px,calc(100% - 40px));margin:30px auto 90px}.detail-layout{display:grid;grid-template-columns:minmax(320px,1.05fr) minmax(300px,.95fr);gap:clamp(36px,7vw,100px);align-items:center}.detail-copy{max-width:560px}.eyebrow{margin:0 0 16px;color:#4a8c2b;font-size:12px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}h1{margin:0;font-size:clamp(42px,7vw,88px);line-height:.94;letter-spacing:-.075em}.intro{margin:24px 0;color:var(--muted);font-size:18px}.badge{display:inline-flex;padding:7px 12px;border-radius:999px;background:var(--green);font-weight:900}.tags{display:flex;flex-wrap:wrap;gap:8px}.tag{padding:4px 10px;border-radius:999px;background:#e5efd9;color:var(--deep);font-size:13px;font-weight:700}.media-frame{position:relative;overflow:hidden;max-width:580px;margin:0;border:10px solid #fff;border-radius:34px;background:#e8eee1;box-shadow:18px 22px 0 var(--green),0 28px 70px #18321e24;transform:rotate(-2deg)}.media-frame img{display:block;width:100%;aspect-ratio:1;object-fit:cover}.media-frame figcaption{position:absolute;left:14px;bottom:12px;padding:5px 9px;border-radius:99px;background:#10110fe8;color:#fff;font-size:12px}.video-watermark{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:#10110f66;-webkit-text-stroke:1px #fff9;text-shadow:0 2px 5px #fff8;font:900 clamp(32px,8vw,76px)/1 system-ui,sans-serif;letter-spacing:.12em;transform:rotate(-24deg)}.example-details{max-width:580px;margin:26px 0}.example-details summary{cursor:pointer;color:var(--deep);font-weight:900}.example-details video{display:block;width:100%;margin-top:12px;border-radius:20px;background:#10110f}.price-card{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-top:30px;padding:18px 20px;border-radius:20px;background:var(--deep);color:#fff}.price-card small{display:block;color:#d4ead3}.price-card strong{display:block;color:var(--green);font-size:28px}.detail-button{display:inline-flex;padding:14px 18px;border-radius:999px;background:var(--green);color:var(--ink);font-weight:900;text-decoration:none}.detail-button:hover{filter:brightness(1.06);transform:translateY(-1px)}.detail-footer{width:min(1180px,calc(100% - 40px));margin:auto;padding:24px 0 50px;border-top:1px solid var(--line);color:var(--muted)}.detail-footer a{color:var(--deep);font-weight:800}@media(max-width:760px){.detail-header{width:calc(100% - 28px);align-items:flex-start;flex-direction:column}.detail-main{width:calc(100% - 28px);margin-top:18px}.detail-layout{grid-template-columns:1fr}.media-frame{order:-1;box-shadow:10px 14px 0 var(--green)}h1{font-size:clamp(42px,14vw,70px)}.price-card{align-items:flex-start;flex-direction:column}.detail-footer{width:calc(100% - 28px)}}
.main-example-video{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#103b25}.brand-poster{display:grid;place-items:center;align-content:center;gap:10px;min-height:480px;background:radial-gradient(circle at 50% 38%,#dfffad 0,#b6ff5b 22%,#103b25 72%);color:#fff;text-align:center}.brand-poster img{width:180px!important;height:180px!important;object-fit:contain;border-radius:42px;box-shadow:0 18px 45px #07190c66}.brand-poster strong{font-size:clamp(34px,7vw,64px);letter-spacing:-.08em;line-height:.85}.brand-poster strong span{color:var(--green)}.brand-poster small{font-size:10px;font-weight:900;letter-spacing:.2em;color:#dfffc6}.sticker-preview{display:flex;align-items:center;gap:14px;max-width:580px;margin:28px 0 0;padding:12px;border:1px solid var(--line);border-radius:20px;background:#fff}.sticker-preview img{width:112px;height:112px;flex:0 0 112px;object-fit:cover;border-radius:14px}.sticker-preview strong,.sticker-preview span{display:block}.sticker-preview strong{color:var(--deep);font-size:14px}.sticker-preview span{margin-top:4px;color:var(--muted);font-size:13px;line-height:1.35}</style></head><body><header class="detail-header"><a class="detail-brand" href="/figurinhas" aria-label="Voltar para a loja de figurinhas"><img src="${SITE}/assets/fabi-logo.webp" alt="Fabi Bot" width="44" height="44"><span><strong>FABI<span>BOT</span></strong><small>FIGURINHAS</small></span></a><a class="detail-back" href="/figurinhas">← Voltar para a vitrine</a></header><main class="detail-main"><div class="detail-layout"><section class="detail-copy" aria-labelledby="sticker-title"><p class="eyebrow">${item.temAudio ? 'Figurinha com áudio' : 'Figurinha sem áudio'}</p><span class="badge">${item.temAudio ? 'COM SOM' : 'SEM ÁUDIO'} · R$ ${esc(price(item).replace('.', ','))}</span><h1 id="sticker-title">${esc(titleBase)}</h1><p class="intro">${esc(description)}</p><p>Figurinha <strong>${esc(id)}</strong> · Categoria: <strong>${esc(category)}</strong>${character ? ` · Tema: <strong>${esc(character)}</strong>` : ''}</p>${tags.length ? `<div class="tags" aria-label="Tags da figurinha">${tags.map(tag => `<span class="tag">${esc(tag)}</span>`).join('')}</div>` : ''}<div class="price-card"><div><small>Disponível para resgate no WhatsApp</small><strong>R$ ${esc(price(item).replace('.', ','))}</strong></div><a class="detail-button" href="/figurinhas?sticker=${encodeURIComponent(id)}">Adicionar ao carrinho</a></div></section><section aria-label="Prévia da figurinha">${mediaBlock}</section></div></main><footer class="detail-footer"><a href="/figurinhas">← Explorar todas as figurinhas</a><p>Fabi Bot · figurinhas com personalidade para suas conversas no WhatsApp.</p></footer></body></html>`;
}


function categoryRows(rows) {
  const counts = new Map();
  rows.forEach(item => {
    const name = String(item.categoria || 'geral').trim() || 'geral';
    const slug = categorySlug(name);
    if (!slug) return;
    const current = counts.get(slug) || { slug, name, items: [] };
    current.items.push(item);
    counts.set(slug, current);
  });
  return [...counts.values()].filter(category => category.items.length >= 3);
}

function categoryPage(category) {
  const canonical = `${SITE}/figurinhas/categoria/${encodeURIComponent(category.slug)}`;
  const title = `Figurinhas de ${category.name} para WhatsApp | Fabi Bot`;
  const description = `Encontre figurinhas ${category.name.toLowerCase()} para WhatsApp na Fabi Bot. Veja prévias animadas${category.items.some(item => item.temAudio) ? ' e opções com áudio' : ''} e escolha sua reação.`.slice(0, 155);
  const itemList = category.items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: String(item.nome || item.id), url: `${SITE}/figurinhas/${encodeURIComponent(item.id)}` }));
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', name: title, description, url: canonical, isPartOf: { '@type': 'WebSite', name: 'Fabi Bot', url: `${SITE}/` } },
    { '@type': 'ItemList', name: `Figurinhas de ${category.name}`, numberOfItems: itemList.length, itemListElement: itemList }
  ] };
  const cards = category.items.map(item => {
    const id = String(item.id);
    const name = String(item.nome || 'Figurinha da Fabi Bot');
    const poster = posterUrl(item, id);
    return `<a class="sticker-card" href="${SITE}/figurinhas/${encodeURIComponent(id)}"><img src="${esc(poster)}" alt="Prévia da figurinha ${esc(name)}" width="180" height="180" loading="lazy"><span class="sticker-card__kind">${item.temAudio ? 'COM ÁUDIO' : 'SEM ÁUDIO'}</span><strong>${esc(name)}</strong><small>${esc(String(item.descricao || item.description || 'Figurinha para WhatsApp'))}</small></a>`;
  }).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="${esc(canonical)}"><link rel="icon" href="${SITE}/assets/fabi-favicon.png"><meta property="og:type" content="website"><meta property="og:site_name" content="Fabi Bot"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${SITE}/og-image.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${SITE}/og-image.jpg"><script type="application/ld+json">${jsonLd(schema)}</script><style>:root{--ink:#11140f;--paper:#f5f7ee;--green:#b6ff5b;--deep:#103b25;--muted:#687463;--line:#dce4d5}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 90% 0,#dfffad,transparent 28rem),var(--paper);color:var(--ink);font:16px/1.5 Inter,system-ui,sans-serif}.wrap{width:min(1180px,calc(100% - 40px));margin:auto}.header{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:22px 0}.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none}.brand img{width:44px;height:44px;border-radius:13px}.brand strong{display:block;font-size:18px;letter-spacing:-.06em;line-height:1}.brand strong span{color:#48a928}.brand small{display:block;color:var(--muted);font-size:9px;font-weight:900;letter-spacing:.18em}.back{color:var(--deep);font-weight:800;text-decoration:none}.hero{padding:48px 0 32px}.eyebrow{margin:0 0 12px;color:#4a8c2b;font-size:11px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}.hero h1{max-width:760px;margin:0;font-size:clamp(42px,7vw,76px);line-height:.94;letter-spacing:-.07em}.hero p{max-width:650px;margin:20px 0 0;color:var(--muted);font-size:18px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;padding-bottom:70px}.sticker-card{position:relative;display:flex;flex-direction:column;min-width:0;padding:10px;border:1px solid var(--line);border-radius:20px;background:#fff;color:var(--ink);text-decoration:none;box-shadow:0 12px 30px #19351b0b;transition:transform .18s ease,box-shadow .18s ease}.sticker-card:hover{transform:translateY(-3px);box-shadow:0 18px 36px #19351b18}.sticker-card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;background:#e9f1e4}.sticker-card__kind{align-self:flex-start;margin:10px 0 5px;padding:4px 7px;border-radius:999px;background:#e8f7d8;color:#3d7e2d;font-size:8px;font-weight:950;letter-spacing:.08em}.sticker-card strong{overflow:hidden;font-size:14px;text-overflow:ellipsis;white-space:nowrap}.sticker-card small{display:-webkit-box;overflow:hidden;margin-top:4px;color:var(--muted);font-size:11px;line-height:1.35;-webkit-box-orient:vertical;-webkit-line-clamp:2}.footer{padding:24px 0 50px;border-top:1px solid var(--line);color:var(--muted)}.footer a{color:var(--deep);font-weight:800}@media(max-width:820px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:560px){.wrap{width:calc(100% - 28px)}.header{align-items:flex-start;flex-direction:column}.hero{padding-top:28px}.hero h1{font-size:clamp(42px,14vw,68px)}.hero p{font-size:15px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sticker-card{padding:8px;border-radius:16px}.sticker-card strong{font-size:12px}.sticker-card small{font-size:10px}}</style></head><body><header class="header wrap"><a class="brand" href="${SITE}/figurinhas"><img src="${SITE}/assets/fabi-logo.webp" alt="Fabi Bot" width="44" height="44"><span><strong>FABI<span>BOT</span></strong><small>FIGURINHAS</small></span></a><a class="back" href="${SITE}/figurinhas">← Voltar para a vitrine</a></header><main class="wrap"><section class="hero" aria-labelledby="category-title"><p class="eyebrow">FABI BOT · CATEGORIA</p><h1 id="category-title">Figurinhas de ${esc(category.name)} para WhatsApp.</h1><p>${esc(description)} Explore ${category.items.length} opções e abra qualquer figurinha para ver detalhes, preço e exemplo.</p></section><section class="grid" aria-label="Figurinhas da categoria ${esc(category.name)}">${cards}</section></main><footer class="footer"><div class="wrap"><a href="${SITE}/criar-figurinha">Criar minha própria figurinha com áudio</a><p>Fabi Bot · figurinhas com personalidade para suas conversas no WhatsApp.</p></div></footer></body></html>`;
}

function sitemap(rows) {
  const urls = rows.map(item => `<url><loc>${SITE}/figurinhas/${encodeURIComponent(item.id)}</loc><lastmod>${esc(item.atualizadoEm || item.criadoEm || new Date().toISOString())}</lastmod></url>`).join('');
  const categories = categoryRows(rows).map(category => `<url><loc>${SITE}/figurinhas/categoria/${encodeURIComponent(category.slug)}</loc></url>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/figurinhas</loc></url>${categories}${urls}</urlset>`;
}

module.exports = async (req, res) => {
  try {
    const rows = await loadCatalog();
    if (String(req.query.mode || '') === 'sitemap') {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(sitemap(rows));
    }
    if (String(req.query.mode || '') === 'category') {
      const category = categoryRows(rows).find(entry => entry.slug === categorySlug(req.query.slug));
      if (!category) return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Categoria não encontrada | Fabi Bot</title></head><body><main><h1>Categoria não encontrada</h1><a href="/figurinhas">Voltar para a loja</a></main></body></html>');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(categoryPage(category));
    }
    const id = slugId(req.query.id || String(req.url || '').split('/').filter(Boolean).pop());
    const item = rows.find(row => String(row.id) === id || String(row.slug || row.creatorSlug || '') === id);
    if (!item) return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Figurinha não encontrada | Fabi Bot</title><meta name="robots" content="noindex, nofollow"><link rel="icon" href="/assets/fabi-favicon.png"></head><body><main><h1>Figurinha não encontrada</h1><p>Essa página não existe mais ou o código foi digitado incorretamente.</p><a href="/figurinhas">Voltar para a loja</a></main></body></html>');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
    return res.status(200).send(page(item));
  } catch (_) {
    return res.status(503).send('Catálogo temporariamente indisponível.');
  }
};
