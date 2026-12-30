const BACKEND = process.env.FABI_STICKERS_PUBLIC_URL || 'http://br2.bronxyshost.com:4009';
const SITE = 'https://www.fabibot.com.br';

function esc(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}
function jsonLd(value) { return JSON.stringify(value).replace(/</g, '\\u003c'); }
function price(item) {
  const cents = item && item.source === 'community'
    ? 25
    : item && item.temAudio && /^[a-zA-Z0-9_-]+\.ogg$/i.test(String(item.arquivoAudio || '')) ? 25 : 15;
  return (cents / 100).toFixed(2);
}
function slugId(value) { return /^[a-zA-Z0-9_-]{1,80}$/.test(String(value || '')) ? String(value) : ''; }
function catalogRows(raw) { return Array.isArray(raw) ? raw : (raw && (raw.figurinhas || raw.data)) || []; }
function publicMediaUrl(path) {
  const value = String(path || '');
  if (!/^\/(?:figurinhas_media|figurinhas_creator)\/[a-zA-Z0-9_-]+\.(?:mp4|webp)$/i.test(value)) return '';
  return `${SITE}${value}`;
}
function mediaUrl(item, kind) {
  const media = item.media && typeof item.media === 'object' ? item.media : {};
  return publicMediaUrl(item[kind + 'Url'] || media[kind] || '');
}
function posterUrl(item, id) {
  return mediaUrl(item, 'poster') || (item && item.source === 'community' ? '' : publicMediaUrl(`/figurinhas_media/${id}-poster.webp`));
}

// Texto público limpo: nome completo (sem cortar no meio da palavra) e
// descrição profissional. O áudio da figurinha pode ser irreverente, mas
// título/descrição/schema/feed não precisam repetir palavrão — vale para
// todo o catálogo e para figurinhas novas do salvarfig/Creator, sem
// passo manual por produto.
function cleanPublicText(value) {
  let text = String(value || '').replace(/\s+/g, ' ').trim();
  text = text
    .replace(/\b(?:esta|está|essa) poha\b/gi, 'esta figurinha')
    .replace(/\bcompra a poha\b/gi, 'compre esta figurinha')
    .replace(/\bcago\b/gi, 'faço')
    .replace(/\b(?:poha|porra|caralho|merda|buceta|puta que pariu)\b/gi, '')
    .replace(/\b(?:foda-se|fdp|viado)\b/gi, '')
    .replace(/\s+([,.;:!?"])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return text;
}
function cleanName(value, fallback) {
  const name = cleanPublicText(value) || fallback || 'Figurinha da Fabi Bot';
  return wordTruncate(name, 120);
}
function wordTruncate(text, max) {
  const value = String(text || '').trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.-]+$/, '').trim() + '…';
}
function merchantImageUrl(item, id) {
  // Imagem 1000x1000 (mesma do Merchant) para schema/OG de oficiais;
  // comunidade usa o poster próprio.
  if (!item || item.source === 'community') return posterUrl(item, id);
  return posterUrl(item, id) ? `${SITE}/figurinhas_media_merchant/${encodeURIComponent(id)}-poster-1000.webp` : '';
}
// Avaliações reais publicadas (backend da loja). Sem avaliação real do
// produto, o schema simplesmente omite aggregateRating/review — nunca
// nota inventada. Falha de rede = página sem avaliação, sem quebrar.
async function loadReviews() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${BACKEND.replace(/\/$/, '')}/api/figurinhas/avaliacoes`, {
      headers: { accept: 'application/json' }, signal: controller.signal
    });
    if (!response.ok) return {};
    const payload = await response.json();
    return payload && payload.products && typeof payload.products === 'object' ? payload.products : {};
  } catch (_) {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}
function ratingSchema(summary) {
  if (!summary || !(Number(summary.count) > 0)) return {};
  const reviews = (Array.isArray(summary.reviews) ? summary.reviews : []).slice(0, 5).map(review => ({
    '@type': 'Review',
    author: { '@type': 'Person', name: cleanPublicText(review.author) || 'Comprador verificado' },
    reviewRating: { '@type': 'Rating', ratingValue: String(Math.min(5, Math.max(1, Number(review.rating) || 0))), bestRating: '5', worstRating: '1' },
    ...(review.comment ? { reviewBody: cleanPublicText(review.comment).slice(0, 500) } : {}),
    ...(review.createdAt ? { datePublished: String(review.createdAt).slice(0, 10) } : {})
  }));
  return {
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: String(summary.average), reviewCount: String(summary.count),
      bestRating: '5', worstRating: '1'
    },
    ...(reviews.length ? { review: reviews } : {})
  };
}
function starsHtml(rating) {
  const full = Math.round(Math.min(5, Math.max(0, Number(rating) || 0)));
  return '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
}
function reviewsSectionHtml(summary) {
  if (!summary || !(Number(summary.count) > 0)) return '';
  const items = (Array.isArray(summary.reviews) ? summary.reviews : []).slice(0, 10).map(review => `
      <li class="review-item"><span class="review-stars" aria-label="${esc(String(review.rating))} de 5 estrelas">${starsHtml(review.rating)}</span>
      <strong>${esc(cleanPublicText(review.author) || 'Comprador verificado')}</strong>
      <span class="review-verified">compra verificada</span>
      ${review.comment ? `<p>${esc(cleanPublicText(review.comment))}</p>` : ''}</li>`).join('');
  return `<section class="reviews" aria-labelledby="reviews-title"><h2 id="reviews-title">Avaliações de quem comprou</h2>
    <p class="reviews-summary"><span class="review-stars">${starsHtml(summary.average)}</span> <b>${esc(String(summary.average).replace('.', ','))}</b> · ${esc(String(summary.count))} ${Number(summary.count) === 1 ? 'avaliação real' : 'avaliações reais'}</p>
    <ul class="review-list">${items}</ul></section>`;
}
const reviewsCss = `.reviews{margin:56px 0 8px;padding-top:28px;border-top:1px solid var(--line)}.reviews h2{margin:0 0 10px;font-size:clamp(24px,4vw,34px);letter-spacing:-.05em}.reviews-summary{margin:0 0 16px;color:var(--muted)}.review-stars{color:#e8a400;letter-spacing:2px}.review-list{list-style:none;margin:0;padding:0;display:grid;gap:12px}.review-item{padding:14px 16px;border:1px solid var(--line);border-radius:16px;background:var(--surface)}.review-item p{margin:6px 0 0;color:var(--muted)}.review-verified{margin-left:8px;padding:2px 8px;border-radius:999px;background:var(--surface-soft);color:var(--deep);font-size:10px;font-weight:800}`;

function categorySlug(value) {
  return String(value || 'geral').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

// Qualidade de indexação: páginas adulto, títulos genéricos/duplicados e
// categorias vagas continuam acessíveis/compráveis, mas fora do índice e do
// sitemap para não diluir o crawl nem contaminar a loja no Google/AdSense.
function normalizedTitle(item) {
  return String(item && (item.nome || item.description || item.descricao) || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function isAdultItem(item) {
  const hay = [item && item.categoria, item && item.nome, item && item.descricao, item && item.description,
    ...(Array.isArray(item && item.tags) ? item.tags : [])].join(' ').toLowerCase();
  return categorySlug(item && item.categoria) === 'adulto' || /\+\s?18|adulto/.test(hay);
}
function isThinTitle(item) {
  const title = normalizedTitle(item);
  if (!title || title.replace(/[^a-z]/g, '').length < 4) return true;
  if (/^(k+|ha+|rs+|kkk+|haha+)$/.test(title.replace(/\s/g, ''))) return true;
  if (/^figurinha animada da fabi bot( fig \d+)?$/.test(title)) return true;
  return false;
}
function indexableIds(rows) {
  const seen = new Set(); const keep = new Set();
  for (const item of rows) {
    if (!item || isAdultItem(item) || isThinTitle(item)) continue;
    const key = normalizedTitle(item);
    if (seen.has(key)) continue;
    seen.add(key); keep.add(String(item.id));
  }
  return keep;
}
const NOINDEX_CATEGORIES = new Set(['adulto', 'geral', 'comunidade']);

async function loadCatalog() {
  const root = BACKEND.replace(/\/$/, '');
  const [catalogResponse, creatorResponse] = await Promise.all([
    fetch(root + '/figurinhas_loja.json', { headers: { accept: 'application/json' } }),
    fetch(root + '/api/creator/creations', { headers: { accept: 'application/json' } })
  ]);
  if (!catalogResponse.ok) throw new Error('catalog_http_' + catalogResponse.status);
  const official = catalogRows(await catalogResponse.json()).filter(row => row && slugId(row.id) && /^[a-zA-Z0-9_-]+\.webp$/i.test(String(row.arquivo || '')));
  let community = [];
  if (creatorResponse.ok) {
    const payload = await creatorResponse.json();
    community = (payload.creations || []).filter(row => row && row.status === 'publicada' && slugId(row.id)).map(row => ({
      id: 'creator_' + row.id, nome: row.title || 'Criação da comunidade', descricao: row.description || '', description: row.description || '', categoria: row.category || 'comunidade', author: row.creator && (row.creator.displayName || row.creator.username) || 'Criador Fabi', packname: 'FabiBot Creator', temAudio: true, isAnimated: true, tags: row.tags || [], criadoEm: row.createdAt || '', compras: row.purchases || 0, favoritos: 0, visualizacoes: row.views || 0, source: 'community', creator: row.creator || {}, creatorSlug: row.slug || '', posterUrl: row.posterUrl || '', previewUrl: row.videoUrl || '', exampleUrl: row.videoUrl || '', priceCents: 25
    }));
  }
  return official.concat(community);
}

async function loadActiveBoosts() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${BACKEND.replace(/\/$/, '')}/api/figurinhas/boosts`, {
      headers: { accept: 'application/json' }, signal: controller.signal
    });
    if (!response.ok) return new Map();
    const payload = await response.json();
    const now = Date.now();
    const boosts = Array.isArray(payload && payload.boosts) ? payload.boosts : [];
    return new Map(boosts.filter(boost => boost && slugId(boost.id) &&
      Number.isFinite(Date.parse(boost.endsAt)) && Date.parse(boost.endsAt) > now)
      .map(boost => [String(boost.id), boost]));
  } catch (_) {
    return new Map();
  } finally {
    clearTimeout(timeout);
  }
}

function metric(item, primary, fallback) {
  const value = Number(item && (item[primary] ?? item[fallback]));
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function recommendedRows(rows, current, boosts) {
  const currentId = String(current && current.id || '');
  const currentCategory = categorySlug(current && current.categoria);
  const currentTags = new Set((Array.isArray(current && current.tags) ? current.tags : []).map(tag => String(tag).toLowerCase()));
  const tagOverlap = item => (Array.isArray(item.tags) ? item.tags : [])
    .reduce((total, tag) => total + (currentTags.has(String(tag).toLowerCase()) ? 1 : 0), 0);
  return rows.filter(item => item && String(item.id) !== currentId && !isAdultItem(item))
    .sort((a, b) => {
      const boosted = Number(boosts.has(String(b.id))) - Number(boosts.has(String(a.id)));
      if (boosted) return boosted;
      const sameCategory = Number(categorySlug(b.categoria) === currentCategory && currentCategory !== 'geral')
        - Number(categorySlug(a.categoria) === currentCategory && currentCategory !== 'geral');
      if (sameCategory) return sameCategory;
      return tagOverlap(b) - tagOverlap(a) ||
        metric(b, 'compras', 'salesCount') - metric(a, 'compras', 'salesCount') ||
        metric(b, 'favoritos', 'favoriteCount') - metric(a, 'favoritos', 'favoriteCount') ||
        metric(b, 'visualizacoes', 'views') - metric(a, 'visualizacoes', 'views') ||
        String(a.nome || a.id).localeCompare(String(b.nome || b.id), 'pt-BR', { numeric: true });
    }).slice(0, 10);
}

function page(item, recommendations = [], boosts = new Map(), indexable = true, reviews = {}) {
  const id = String(item.id);
  const description = wordTruncate(cleanPublicText(item.descricao || item.description) || `${item.temAudio ? 'Figurinha com áudio' : 'Figurinha sem áudio'} para WhatsApp da Fabi Bot.`, 300);
  const category = String(item.categoria || 'geral');
  const titleBase = cleanName(item.nome || description);
  const title = /figurinha/i.test(titleBase) ? `${titleBase} | Fabi Bot` : `${titleBase} — Figurinha para WhatsApp | Fabi Bot`;
  const tags = Array.isArray(item.tags) ? item.tags.map(String).filter(Boolean).slice(0, 8) : [];
  const character = String(item.personagem || '').trim();
  const priceText = `R$ ${price(item).replace('.', ',')}`;
  const metaDescription = wordTruncate(`${description} Categoria ${category}. ${item.temAudio ? 'Com áudio' : 'Sem áudio'} por ${priceText}.`, 155);
  const canonical = `${SITE}/figurinhas/${encodeURIComponent(id)}`;
  const example = mediaUrl(item, 'example');
  const preview = mediaUrl(item, 'preview');
  const poster = posterUrl(item, id);
  const socialImage = merchantImageUrl(item, id) || `${SITE}/assets/fabi-logo.webp`;
  const socialImageSize = item.source === 'community' ? '480' : '1000';
  const imageAlt = `Prévia da figurinha ${titleBase} da Fabi Bot`;
  // Digital delivery by WhatsApp: do not declare physical shipping or freight.
  const offer = {
    '@type': 'Offer', price: price(item), priceCurrency: 'BRL',
    availability: 'https://schema.org/InStock', url: canonical,
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'BR',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7
    },
    seller: { '@type': 'Organization', name: 'Fabi Bot', url: SITE }
  };
  const schema = { '@context': 'https://schema.org', '@type': 'Product', name: titleBase, description, category, keywords: tags.join(', '), sku: id, url: canonical, image: [socialImage], ...ratingSchema(reviews[id]), brand: { '@type': 'Brand', name: 'Fabi Bot', logo: `${SITE}/assets/fabi-logo.webp` }, offers: offer };
  const breadcrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Figurinhas', item: `${SITE}/figurinhas` }, { '@type': 'ListItem', position: 2, name: titleBase, item: canonical }] };
  const video = example || preview;
  const imageMarkup = poster
    ? `<a class="sticker-art-link" href="${esc(poster)}" target="_blank" rel="noopener" aria-label="Abrir a imagem original de ${esc(titleBase)}"><img class="main-sticker-image" src="${esc(poster)}" alt="${esc(imageAlt)}" width="480" height="480" loading="eager" fetchpriority="high" decoding="async"><span class="image-expand-hint">Toque para ampliar</span></a>`
    : `<div class="brand-poster"><img src="${esc(socialImage)}" alt="Logotipo Fabi Bot" width="180" height="180"><span class="preview-caption">FABI BOT</span></div>`;
  const videoMarkup = video
    ? `<video class="main-example-video" autoplay muted loop playsinline preload="metadata" poster="${esc(socialImage)}" width="480" height="480" aria-label="Exemplo de ${esc(titleBase)} no WhatsApp"><source src="${esc(video)}" type="video/mp4"></video>`
    : '';
  const playButton = video
    ? `<button class="sticker-play-button" type="button" aria-pressed="false" aria-label="Ouvir a figurinha ${esc(titleBase)}"><span class="play-icon" aria-hidden="true">🔊</span><span>Ouvir</span></button>`
    : '';
  const playerMarkup = video
    ? `<div class="media-player" data-sticker-player>${videoMarkup}${playButton}</div>`
    : imageMarkup;
  const playerScript = video
    ? `<script>(function(){document.querySelectorAll('[data-sticker-player]').forEach(function(player){var button=player.querySelector('.sticker-play-button');var video=player.querySelector('video');if(!button||!video)return;var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;function sync(){var sound=!video.muted;button.setAttribute('aria-pressed',String(sound));button.querySelector('span:last-child').textContent=sound?'Silenciar':(video.paused?'Assistir':'Ouvir');button.querySelector('.play-icon').textContent=sound?'🔇':(video.paused?'▶':'🔊');}if(reduced){video.pause();video.removeAttribute('autoplay');}else{video.muted=true;var start=video.play();if(start&&typeof start.catch==='function')start.catch(function(){});}sync();button.addEventListener('click',function(){if(video.paused){video.muted=false;video.currentTime=0;}else{video.muted=!video.muted;if(!video.muted)video.currentTime=0;}var playback=video.play();if(playback&&typeof playback.catch==='function')playback.catch(function(){video.muted=true;video.play().catch(function(){});sync();});sync();});video.addEventListener('play',sync);video.addEventListener('pause',sync);video.addEventListener('volumechange',sync);});})();</script>`
    : '';
  const mediaCaption = video
    ? 'Prévia tocando sem som. Toque em “Ouvir” para escutar o áudio original.'
    : 'Arte original da figurinha para WhatsApp.';
  const mediaBlock = `<figure class="media-frame">${playerMarkup}<span class="media-chip">${item.temAudio ? 'COM ÁUDIO' : 'PRÉVIA ORIGINAL'}</span><figcaption>${esc(titleBase)} — ${mediaCaption}</figcaption></figure>`;
  const recommendationCards = recommendations.map(recommended => {
    const recId = String(recommended.id);
    const name = cleanName(recommended.nome, 'Figurinha Fabi Bot');
    const recImage = posterUrl(recommended, recId) || `${SITE}/assets/fabi-logo.webp`;
    const recVideo = mediaUrl(recommended, 'example') || mediaUrl(recommended, 'preview')
      || (/^fig_\d{4}$/.test(recId) ? `${SITE}/assets/figurinhas-preview/${recId}.mp4` : '');
    const boosted = boosts.has(recId);
    const sales = metric(recommended, 'compras', 'salesCount');
    const recPrice = `R$ ${price(recommended).replace('.', ',')}`;
    const mediaInner = recVideo
      ? `<img src="${esc(recImage)}" alt="Prévia de ${esc(name)}" width="220" height="220" loading="lazy" decoding="async"><video class="recommendation-video" data-rec-video data-src="${esc(recVideo)}" poster="${esc(recImage)}" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video><span class="recommendation-live" aria-hidden="true"><i></i>RODANDO</span>`
      : `<img src="${esc(recImage)}" alt="Prévia de ${esc(name)}" width="220" height="220" loading="lazy" decoding="async">`;
    const soundButton = recVideo && recommended.temAudio
      ? `<button class="recommendation-sound" type="button" data-rec-sound aria-pressed="false" aria-label="Ouvir ${esc(name)}">🔊</button>` : '';
    return `<article class="recommendation-card"><a class="recommendation-image" href="${SITE}/figurinhas/${encodeURIComponent(recId)}" aria-label="Ver ${esc(name)}${boosted ? ', figurinha turbinada' : ''}">${mediaInner}<span class="recommendation-status${boosted ? ' is-boosted' : ''}">${boosted ? '✦ TURBINADA' : itemLabel(recommended)}</span></a>${soundButton}<span class="recommendation-info"><a class="recommendation-name" href="${SITE}/figurinhas/${encodeURIComponent(recId)}">${esc(name)}</a><span class="recommendation-meta">${sales ? `${sales} ${sales === 1 ? 'compra' : 'compras'}` : 'Explore esta reação'}</span><span class="recommendation-buy"><b>${recPrice}</b><a class="recommendation-acquire" href="/figurinhas?sticker=${encodeURIComponent(recId)}" aria-label="Adquirir ${esc(name)} por ${recPrice}">🛒 Adquirir</a></span></span></article>`;
  }).join('');
  const recommendationSection = recommendations.length ? `<section class="recommendations" aria-labelledby="recommendations-title" data-rec-carousel><div class="recommendation-heading"><div><p class="eyebrow">CONTINUE DESCOBRINDO</p><h2 id="recommendations-title">Outras que combinam com você</h2><p>Prévias rodando ao vivo — deslize, toque no 🔊 para ouvir e adquira sem sair da descoberta.</p></div><div class="recommendation-tools"><button class="recommendation-arrow" type="button" data-rec-prev aria-label="Figurinhas anteriores">←</button><button class="recommendation-arrow" type="button" data-rec-next aria-label="Próximas figurinhas">→</button><a class="all-stickers-link" href="/figurinhas">Ver a vitrine <span aria-hidden="true">↗</span></a></div></div><div class="recommendation-track" data-rec-track tabindex="0" aria-label="Carrossel de figurinhas relacionadas">${recommendationCards}</div><div class="recommendation-progress" aria-hidden="true"><i data-rec-progress></i></div></section>` : '';
  const recommendationScript = recommendations.length ? `<script>(function(){var root=document.querySelector('[data-rec-carousel]');if(!root)return;var track=root.querySelector('[data-rec-track]');var videos=[].slice.call(root.querySelectorAll('[data-rec-video]'));var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;var saveData=!!(navigator.connection&&navigator.connection.saveData);function load(video){if(!video.getAttribute('src')&&video.dataset.src){video.src=video.dataset.src;}}function play(video){if(reduced||saveData)return;load(video);video.muted=video.dataset.sound!=='1';var p=video.play();if(p&&p.catch)p.catch(function(){});}function pause(video){video.pause();if(video.dataset.sound==='1'){video.dataset.sound='';video.muted=true;var card=video.closest('.recommendation-card');var btn=card&&card.querySelector('[data-rec-sound]');if(btn){btn.setAttribute('aria-pressed','false');btn.textContent='🔊';}}}videos.forEach(function(video){video.addEventListener('error',function(){video.remove();},true);video.addEventListener('playing',function(){video.classList.add('is-playing');});});if('IntersectionObserver' in window){var io=new IntersectionObserver(function(entries){entries.forEach(function(entry){if(entry.isIntersecting&&entry.intersectionRatio>=0.3)play(entry.target);else pause(entry.target);});},{root:track,threshold:[0,0.3,0.6]});videos.forEach(function(video){io.observe(video);});var sectionIo=new IntersectionObserver(function(entries){if(!entries[0].isIntersecting)videos.forEach(pause);},{threshold:0});sectionIo.observe(root);}else{videos.slice(0,3).forEach(play);}document.addEventListener('visibilitychange',function(){if(document.hidden)videos.forEach(pause);});root.querySelectorAll('[data-rec-sound]').forEach(function(button){button.addEventListener('click',function(){var card=button.closest('.recommendation-card');var video=card&&card.querySelector('[data-rec-video]');if(!video)return;var turnOn=video.dataset.sound!=='1';videos.forEach(function(other){if(other!==video)pause(other);});load(video);video.dataset.sound=turnOn?'1':'';video.muted=!turnOn;button.setAttribute('aria-pressed',String(turnOn));button.textContent=turnOn?'🔇':'🔊';if(turnOn)video.currentTime=0;var p=video.play();if(p&&p.catch)p.catch(function(){video.muted=true;video.dataset.sound='';button.setAttribute('aria-pressed','false');button.textContent='🔊';video.play().catch(function(){});});});});function step(dir){var card=track.querySelector('.recommendation-card');var amount=card?card.getBoundingClientRect().width+14:280;track.scrollBy({left:dir*amount*2,behavior:reduced?'auto':'smooth'});}var prev=root.querySelector('[data-rec-prev]');var next=root.querySelector('[data-rec-next]');if(prev)prev.addEventListener('click',function(){step(-1);});if(next)next.addEventListener('click',function(){step(1);});var progress=root.querySelector('[data-rec-progress]');function syncProgress(){var max=track.scrollWidth-track.clientWidth;var ratio=max>0?track.scrollLeft/max:1;if(progress)progress.style.width=(18+ratio*82)+'%';if(prev)prev.disabled=track.scrollLeft<=4;if(next)next.disabled=max<=4||track.scrollLeft>=max-4;}track.addEventListener('scroll',function(){window.requestAnimationFrame(syncProgress);},{passive:true});window.addEventListener('resize',syncProgress);syncProgress();})();</script>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(metaDescription)}"><meta name="keywords" content="${esc(tags.join(', '))}"><meta name="robots" content="${indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow'}"><meta name="theme-color" content="#f4f7f0" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0d1510" media="(prefers-color-scheme: dark)"><link rel="canonical" href="${esc(canonical)}"><link rel="icon" type="image/png" href="${SITE}/assets/fabi-favicon.png"><link rel="apple-touch-icon" href="${SITE}/apple-touch-icon.png">${poster ? `<link rel="preload" as="image" href="${esc(poster)}" fetchpriority="high">` : ''}<meta property="og:type" content="product"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="Fabi Bot"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(metaDescription)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(socialImage)}"><meta property="og:image:secure_url" content="${esc(socialImage)}"><meta property="og:image:type" content="image/webp"><meta property="og:image:width" content="${socialImageSize}"><meta property="og:image:height" content="${socialImageSize}"><meta property="og:image:alt" content="${esc(imageAlt)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(metaDescription)}"><meta name="twitter:image" content="${esc(socialImage)}"><meta name="twitter:image:alt" content="${esc(imageAlt)}"><script type="application/ld+json">${jsonLd(schema)}</script><script type="application/ld+json">${jsonLd(breadcrumb)}</script><style>
:root{color-scheme:light dark;--ink:#152018;--paper:#f4f7f0;--surface:#fff;--surface-soft:#edf3e9;--green:#b6ff5b;--deep:#163c27;--muted:#637268;--line:#dce6d9;--shadow:0 24px 70px #18351f13}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 8% 0%,#e1ffd0 0,transparent 28rem),radial-gradient(ellipse at 95% 25%,#e9f3ff 0,transparent 24rem),var(--paper);color:var(--ink);font:16px/1.55 Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.detail-header,.detail-main,.detail-footer{width:min(1160px,calc(100% - 48px));margin-inline:auto}.detail-header{display:flex;justify-content:space-between;align-items:center;padding:24px 0 18px}.detail-brand{display:inline-flex;align-items:center;gap:11px;color:var(--ink);text-decoration:none}.detail-brand img{width:46px;height:46px;border-radius:15px;box-shadow:0 7px 18px #163c2720}.detail-brand strong{display:block;font-size:18px;letter-spacing:-.06em;line-height:1}.detail-brand strong span{color:#428e25}.detail-brand small{display:block;margin-top:4px;color:var(--muted);font-size:9px;font-weight:900;letter-spacing:.19em}.detail-back,.all-stickers-link{display:inline-flex;align-items:center;gap:8px;padding:10px 14px;border:1px solid var(--line);border-radius:999px;background:color-mix(in srgb,var(--surface) 76%,transparent);color:var(--ink);font-weight:800;text-decoration:none;transition:transform .18s ease,border-color .18s ease}.detail-back:hover,.all-stickers-link:hover{transform:translateY(-2px);border-color:#85b95d}.crumbs{display:flex;align-items:center;gap:9px;margin:10px 0 24px;color:var(--muted);font-size:12px}.crumbs a{color:inherit;text-decoration:none}.crumbs a:hover{color:var(--deep);text-decoration:underline}.crumbs span[aria-hidden]{opacity:.55}.detail-layout{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(340px,.95fr);gap:clamp(36px,7vw,88px);align-items:center}.media-column{min-width:0}.media-frame{position:relative;overflow:hidden;margin:0;padding:11px;border:1px solid color-mix(in srgb,var(--line) 78%,transparent);border-radius:32px;background:var(--surface);box-shadow:var(--shadow)}.main-example-video,.brand-poster{display:block;width:100%;aspect-ratio:1;overflow:hidden;border-radius:23px;background:var(--surface-soft);object-fit:cover}.sticker-art-link{position:relative;display:grid;place-items:center;overflow:hidden;width:100%;aspect-ratio:1;border-radius:23px;background:radial-gradient(circle at 50% 42%,#e9ffd7 0,#f3f8ed 48%,#e5eee0 100%)}.media-player{position:relative;overflow:hidden;width:100%;aspect-ratio:1;border-radius:23px;background:var(--surface-soft)}.media-player .sticker-art-link{height:100%;border-radius:inherit}.media-player .main-example-video{width:100%;height:100%;border-radius:inherit}.media-player video[hidden]{display:none!important}.media-player.is-playing .sticker-art-link,.media-player.is-playing .sticker-play-button{display:none}.sticker-play-button{position:absolute;z-index:2;left:50%;top:50%;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:10px;padding:9px 15px 9px 9px;border:1px solid #ffffff8c;border-radius:999px;background:#101b13dc;color:#fff;font:850 12px/1 ui-sans-serif,system-ui,sans-serif;white-space:nowrap;box-shadow:0 10px 28px #06140d55;backdrop-filter:blur(12px);cursor:pointer;transition:transform .18s ease,background .18s ease}.sticker-play-button:hover{transform:translate(-50%,-50%) scale(1.04);background:#102318f2}.sticker-play-button:focus-visible{outline:3px solid var(--green);outline-offset:3px}.play-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--green);color:#163c27;font-size:13px;padding-left:2px}.main-sticker-image{display:block;width:100%;height:100%;aspect-ratio:1;object-fit:contain}.image-expand-hint{position:absolute;right:14px;bottom:14px;padding:7px 10px;border:1px solid #ffffff66;border-radius:999px;background:#101b13c9;color:#fff;font-size:10px;font-weight:850;opacity:0;transform:translateY(4px);transition:opacity .2s ease,transform .2s ease}.sticker-art-link:hover .image-expand-hint,.sticker-art-link:focus-visible .image-expand-hint{opacity:1;transform:none}.brand-poster{display:grid;place-items:center;align-content:center;gap:14px;padding:24px;background:radial-gradient(circle at 50% 38%,#dfffad 0,#b6ff5b 24%,#103b25 78%);color:#fff;text-align:center}.brand-poster img{width:min(42%,180px);height:auto;aspect-ratio:1;object-fit:contain;border-radius:30px;box-shadow:0 18px 45px #07190c66}.preview-caption{font-size:10px;font-weight:950;letter-spacing:.2em}.media-chip{position:absolute;top:25px;left:25px;padding:8px 12px;border:1px solid #ffffff55;border-radius:999px;background:#101b13cc;color:#dfffad;font-size:9px;font-weight:950;letter-spacing:.1em;backdrop-filter:blur(14px)}.media-frame figcaption{padding:12px 8px 4px;color:var(--muted);font-size:12px}.product-copy{max-width:510px}.eyebrow{margin:0 0 11px;color:#3b6d20;font-size:10px;font-weight:950;letter-spacing:.18em}.badge-row{display:flex;flex-wrap:wrap;align-items:center;gap:9px;margin-bottom:19px}.badge{display:inline-flex;align-items:center;gap:7px;padding:7px 11px;border-radius:999px;background:var(--green);color:#162414;font-size:10px;font-weight:950;letter-spacing:.08em}.badge-dot{width:6px;height:6px;border-radius:50%;background:#428e25;box-shadow:0 0 0 3px #428e2522}.sku{color:var(--muted);font-size:11px;font-weight:700;letter-spacing:.04em}h1{max-width:620px;margin:0;font-size:clamp(42px,6.1vw,76px);line-height:.97;letter-spacing:-.075em;text-wrap:balance}.intro{margin:21px 0 0;color:var(--muted);font-size:17px;line-height:1.65}.product-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}.product-meta span{padding:6px 10px;border:1px solid var(--line);border-radius:999px;background:color-mix(in srgb,var(--surface) 70%,transparent);color:var(--muted);font-size:11px}.tags{display:flex;flex-wrap:wrap;gap:7px;margin-top:15px}.tag{padding:5px 9px;border-radius:999px;background:var(--surface-soft);color:var(--deep);font-size:10px;font-weight:750}.purchase-card{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:27px;padding:19px;border:1px solid color-mix(in srgb,var(--green) 48%,var(--line));border-radius:23px;background:linear-gradient(115deg,color-mix(in srgb,var(--green) 14%,var(--surface)),var(--surface) 74%);box-shadow:0 15px 40px #1b39150b}.price-label{display:block;color:var(--muted);font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}.purchase-card strong{display:block;margin-top:2px;font-size:34px;line-height:1;letter-spacing:-.06em}.purchase-note{display:block;margin-top:7px;color:var(--muted);font-size:10px}.detail-button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:48px;padding:0 17px;border-radius:999px;background:var(--deep);color:#fff;font-size:12px;font-weight:900;text-decoration:none;white-space:nowrap;transition:transform .18s ease,filter .18s ease}.detail-button:hover{transform:translateY(-2px);filter:brightness(1.12)}.detail-button span{color:var(--green);font-size:18px}.store-note{margin:12px 4px 0;color:var(--muted);font-size:11px}.share-cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;margin-top:14px;padding:12px 16px;border:1px solid #57a81c;border-radius:999px;background:linear-gradient(105deg,#57a81c,#3c7d10);color:#fff;font:1000 13px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 22px #3c7d1030;transition:transform .18s,filter .18s}.share-cta:hover{transform:translateY(-1px);filter:brightness(1.07)}.share-hint{margin:8px 4px 0;color:var(--muted);font-size:11px;text-align:center}.recommendations{margin:68px 0 62px;padding-top:30px;border-top:1px solid var(--line)}.recommendation-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:19px}.recommendation-heading .eyebrow{margin-bottom:7px}.recommendation-heading h2{margin:0;font-size:clamp(25px,4vw,38px);line-height:1.05;letter-spacing:-.06em}.recommendation-heading p:not(.eyebrow){margin:8px 0 0;color:var(--muted);font-size:13px}.recommendation-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.recommendation-card{display:flex;flex-direction:column;min-width:0;overflow:hidden;padding:10px;border:1px solid var(--line);border-radius:22px;background:var(--surface);color:var(--ink);text-decoration:none;box-shadow:0 12px 32px #142e1a0a;transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}.recommendation-card:hover,.recommendation-card:focus-visible{transform:translateY(-4px);border-color:#9ac873;box-shadow:0 18px 42px #142e1a15}.recommendation-image{position:relative;display:block;overflow:hidden;aspect-ratio:1;border-radius:15px;background:var(--surface-soft)}.recommendation-image img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .3s ease}.recommendation-card:hover .recommendation-image img{transform:scale(1.035)}.recommendation-status{position:absolute;left:9px;top:9px;padding:6px 8px;border:1px solid #ffffff5c;border-radius:999px;background:#15251adb;color:#eef9e8;font-size:8px;font-weight:950;letter-spacing:.08em;backdrop-filter:blur(10px)}.recommendation-status.is-boosted{background:var(--green);color:#172313}.recommendation-info{display:block;padding:12px 3px 3px}.recommendation-info strong{display:block;overflow:hidden;font-size:14px;text-overflow:ellipsis;white-space:nowrap}.recommendation-meta{display:flex;justify-content:space-between;gap:10px;margin-top:7px;color:var(--muted);font-size:10px}.recommendation-meta b{color:var(--deep);font-size:11px}.detail-footer{padding:22px 0 38px;border-top:1px solid var(--line);color:var(--muted);font-size:12px}.detail-footer p{margin:7px 0 0}.detail-footer a{color:var(--deep);font-weight:850;text-decoration:none}.detail-footer a:hover{text-decoration:underline}.detail-footer .footer-links{display:flex;flex-wrap:wrap;gap:15px}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(prefers-color-scheme:dark){:root{--ink:#edf4e9;--paper:#0d1510;--surface:#141e17;--surface-soft:#1b2a20;--deep:#213b28;--muted:#a4b1a5;--line:#2b3b2f;--shadow:0 24px 70px #0005}body{background:radial-gradient(ellipse at 8% 0%,#213720 0,transparent 30rem),radial-gradient(ellipse at 95% 25%,#182b3b 0,transparent 24rem),var(--paper)}.eyebrow{color:#b6ff5b}.detail-brand strong span{color:var(--green)}.product-meta span{color:#bdcabb}.tag{color:#d7edcd}.recommendation-meta b,.detail-footer a{color:#c7efad}.recommendation-card:hover,.recommendation-card:focus-visible{border-color:#67934b}.purchase-card{box-shadow:0 15px 40px #0003}}@media(hover:none){.image-expand-hint{opacity:1;transform:none}}@media(max-width:800px){.detail-layout{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px}.purchase-card{align-items:flex-start;flex-direction:column}.recommendation-grid{gap:11px}.recommendation-card{padding:8px;border-radius:18px}.recommendation-info strong{font-size:12px}}@media(max-width:620px){.detail-header,.detail-main,.detail-footer{width:calc(100% - 30px)}.detail-header{padding-top:17px}.detail-brand img{width:40px;height:40px}.detail-back{padding:9px 11px;font-size:11px}.crumbs{margin:8px 0 19px}.detail-layout{grid-template-columns:1fr;gap:25px}.media-frame{padding:8px;border-radius:25px}.main-example-video,.brand-poster{border-radius:18px}.sticker-art-link,.media-player{border-radius:18px}.media-chip{top:18px;left:18px}.product-copy{max-width:none}.product-copy h1{font-size:clamp(42px,12vw,64px)}.intro{margin-top:14px;font-size:15px}.purchase-card{align-items:center;flex-direction:row;padding:15px}.purchase-card strong{font-size:30px}.detail-button{min-height:44px;padding:0 13px;font-size:11px}.recommendations{margin:46px 0 42px;padding-top:23px}.recommendation-heading{align-items:flex-start;flex-direction:column;gap:13px}.recommendation-heading h2{font-size:30px}.recommendation-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.recommendation-card:last-child:nth-child(odd){grid-column:1/-1;max-width:calc(50% - 5px)}.recommendation-info strong{font-size:13px}.recommendation-meta{font-size:9px}.recommendation-meta b{font-size:10px}}@media(max-width:380px){.detail-back{font-size:10px}.purchase-card{align-items:flex-start;flex-direction:column}.detail-button{width:100%}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}}
${reviewsCss}
.detail-layout{grid-template-columns:minmax(340px,.95fr) minmax(0,1.05fr);align-items:center}
.media-player .main-example-video{object-fit:cover}
.sticker-play-button{left:auto;right:14px;top:auto;bottom:14px;transform:none;padding:8px 14px 8px 8px}
.sticker-play-button:hover{transform:translateY(-2px)}
.play-icon{width:34px;height:34px;padding-left:0;font-size:15px}
.purchase-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:14px 18px}
.detail-button{min-height:60px;padding:0 24px;border:1px solid #c8ff86;border-radius:16px;background:linear-gradient(135deg,#c3ff69,#8fe63e);color:#101b0f;font-size:14px;font-weight:1000;box-shadow:0 13px 30px #8fe63e35}
.detail-button:hover{background:linear-gradient(135deg,#e5ffc5,#b6ff5b);color:#101b0f;filter:none}
.share-cta{min-height:44px;margin-top:10px;padding:10px 14px;border:1px solid #3c7d1055;border-radius:13px;background:#3c7d100d;color:#28620d;font-size:11px;font-weight:900;box-shadow:none}
.share-cta:hover{background:#3c7d1018;border-color:#3c7d1099;filter:none}
.share-hint{font-size:10px;opacity:.9}
@media(prefers-color-scheme:dark){
 .detail-button{background:linear-gradient(135deg,#c3ff69,#8fe63e);color:#101b0f}
 .share-cta{background:#b6ff5b0d;border-color:#b6ff5b55;color:#dfffc5}
 .share-cta:hover{background:#b6ff5b18;border-color:#b6ff5b99}
}
@media(max-width:800px){.detail-layout{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.purchase-card{grid-template-columns:1fr}.detail-button{width:100%}}
@media(max-width:620px){
 .detail-layout{grid-template-columns:1fr;gap:22px}
 .product-copy h1{font-size:clamp(38px,11vw,56px)}
 .purchase-card{grid-template-columns:minmax(0,1fr) auto;padding:15px}
 .detail-button{width:auto;min-height:58px;padding-inline:18px;font-size:13px}
 .share-cta{min-height:44px;font-size:10px}
 .sticker-play-button{right:10px;bottom:10px}
}
@media(max-width:430px){.purchase-card{grid-template-columns:1fr}.detail-button{width:100%}}

.recommendation-tools{display:flex;align-items:center;gap:8px}
.recommendation-arrow{width:42px;height:42px;border:1px solid var(--line);border-radius:50%;background:var(--surface);color:var(--ink);font-size:17px;font-weight:900;cursor:pointer;transition:transform .18s,border-color .18s,opacity .18s}
.recommendation-arrow:hover:not(:disabled){transform:translateY(-2px);border-color:#85b95d}
.recommendation-arrow:disabled{opacity:.35;cursor:default}
.recommendation-track{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 14px;scroll-snap-type:x mandatory;scroll-padding-left:2px;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.recommendation-track::-webkit-scrollbar{display:none}
.recommendation-track:focus-visible{outline:3px solid #85b95d;outline-offset:4px;border-radius:18px}
.recommendation-card{position:relative;flex:0 0 clamp(196px,24vw,252px);scroll-snap-align:start}
.recommendation-card:last-child:nth-child(odd){max-width:none}
.recommendation-image img,.recommendation-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.recommendation-video{opacity:0;transition:opacity .35s ease}
.recommendation-video.is-playing{opacity:1}
.recommendation-card:hover .recommendation-image img{transform:none}
.recommendation-live{position:absolute;right:9px;top:9px;z-index:2;display:inline-flex;align-items:center;gap:5px;padding:6px 8px;border:1px solid #ffffff5c;border-radius:999px;background:#15251adb;color:#dfffad;font-size:8px;font-weight:950;letter-spacing:.08em;backdrop-filter:blur(10px)}
.recommendation-live i{width:6px;height:6px;border-radius:50%;background:#b6ff5b;animation:recPulse 1.6s ease-in-out infinite}
@keyframes recPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.75)}}
.recommendation-sound{position:absolute;right:18px;top:calc(clamp(196px,24vw,252px) - 58px);z-index:3;width:40px;height:40px;border:1px solid #ffffff8c;border-radius:50%;background:#101b13dc;color:#fff;font-size:15px;cursor:pointer;backdrop-filter:blur(10px);box-shadow:0 8px 20px #06140d44}
.recommendation-sound:hover{transform:scale(1.06)}
.recommendation-sound[aria-pressed="true"]{background:#b6ff5b}
.recommendation-name{display:block;overflow:hidden;color:var(--ink);font-size:14px;font-weight:850;text-decoration:none;text-overflow:ellipsis;white-space:nowrap}
.recommendation-name:hover{text-decoration:underline}
.recommendation-buy{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.recommendation-buy b{color:var(--deep);font-size:16px;letter-spacing:-.02em}
.recommendation-acquire{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:0 13px;border:1px solid #c8ff86;border-radius:12px;background:linear-gradient(135deg,#c3ff69,#8fe63e);color:#101b0f;font-size:11px;font-weight:1000;text-decoration:none;white-space:nowrap;box-shadow:0 8px 18px #8fe63e2b}
.recommendation-acquire:hover{filter:brightness(1.05)}
.recommendation-progress{height:4px;margin-top:2px;border-radius:999px;background:color-mix(in srgb,var(--line) 70%,transparent);overflow:hidden}
.recommendation-progress i{display:block;height:100%;width:18%;border-radius:inherit;background:linear-gradient(90deg,#57a81c,#b6ff5b);transition:width .2s ease}
@media(prefers-color-scheme:dark){.recommendation-buy b{color:#c7efad}}
@media(max-width:620px){.recommendation-tools{width:100%}.recommendation-tools .all-stickers-link{margin-left:auto}.recommendation-card{flex-basis:min(68vw,240px)}.recommendation-sound{top:calc(min(68vw,240px) - 58px)}}
</style><link rel="stylesheet" href="/assets/fabi-figurinhas-nav.css?v=20261228afiliados1"><script defer src="/assets/fabi-figurinhas-nav.js?v=20261228afiliados1"></script><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head><body><header class="detail-header"><a class="detail-brand" href="/figurinhas" aria-label="Voltar para a loja de figurinhas"><img src="${SITE}/assets/fabi-favicon.png" alt="" width="46" height="46"><span><strong>FABI<span>BOT</span></strong><small>LOJA DE FIGURINHAS</small></span></a><nav data-fabi-desktop-nav aria-label="Navegação de figurinhas"></nav><a class="detail-back" href="/figurinhas"><span aria-hidden="true">←</span> Explorar a vitrine</a></header><main class="detail-main"><nav class="crumbs" aria-label="Trilha de navegação"><a href="/">Início</a><span aria-hidden="true">/</span><a href="/figurinhas">Figurinhas</a><span aria-hidden="true">/</span><span aria-current="page">${esc(titleBase)}</span></nav><div class="detail-layout"><section class="media-column" aria-label="Prévia da figurinha">${mediaBlock}</section><section class="product-copy" aria-labelledby="sticker-title"><p class="eyebrow">REAÇÕES COM PERSONALIDADE · FABI BOT</p><div class="badge-row"><span class="badge"><span class="badge-dot" aria-hidden="true"></span>${item.temAudio ? 'ANIMADA COM SOM' : 'FIGURINHA ORIGINAL'}</span><span class="sku">CÓDIGO ${esc(id)}</span></div><h1 id="sticker-title">${esc(titleBase)}</h1><p class="intro">${esc(description)}</p><div class="product-meta"><span>${item.temAudio ? 'Áudio incluído' : 'Sem áudio'}</span><span>Categoria · ${esc(category)}</span>${character ? `<span>Tema · ${esc(character)}</span>` : ''}</div>${tags.length ? `<div class="tags" aria-label="Palavras-chave">${tags.map(tag => `<span class="tag">#${esc(tag)}</span>`).join('')}</div>` : ''}<div class="purchase-card"><div><span class="price-label">Preço atual na loja</span><strong>${esc(priceText)}</strong><span class="purchase-note">${item.temAudio ? 'Com áudio · valor por figurinha' : 'Valor por figurinha'}</span></div><a class="detail-button" href="/figurinhas?sticker=${encodeURIComponent(id)}">🛒 Adquirir figurinha</a></div><button class="share-cta" type="button" id="shareCta">${item.source === 'community' ? '🔗 Compartilhar figurinha' : '🔗 Compartilhar e ganhar 20%'}</button><p class="share-hint">${item.source === 'community' ? 'Figurinha da comunidade: o criador ganha 80% da venda.' : 'Compartilhe seu link: se alguém comprar, você ganha 20% na carteira.'}</p><script>document.getElementById('shareCta').addEventListener('click',function(){var u=location.origin+'/figurinhas?sticker=${encodeURIComponent(id)}';var t=${JSON.stringify('Olha essa figurinha da Fabi Bot: ' + titleBase)};if(window.FabiCarteira&&FabiCarteira.share){FabiCarteira.share({url:u,text:t,title:t,via:'native',tipo:'${item.source === 'community' ? 'creator' : 'oficial'}'});}else if(navigator.share){navigator.share({title:t,text:t,url:u}).catch(function(){});}else if(navigator.clipboard){navigator.clipboard.writeText(u);this.textContent='Link copiado ✓';}});</script><p class="store-note">Entrega digital: após a confirmação do PIX, a página libera um código que você envia no WhatsApp da Fabi Bot para receber a figurinha.</p><p class="store-note">O direito de arrependimento pode ser exercido no prazo legal de 7 dias. <a href="/termos#figurinhas-digitais" style="color:inherit;font-weight:800">Veja as condições completas</a>. Problemas no pedido? <a href="https://wa.me/5521989047220?text=Preciso%20de%20ajuda%20com%20minha%20compra%20de%20figurinhas" target="_blank" rel="noopener noreferrer" style="color:inherit;font-weight:800">Fale com o suporte</a>.</p></section></div>${reviewsSectionHtml(reviews[id])}${recommendationSection}</main><footer class="detail-footer"><div class="footer-links"><a href="/figurinhas">← Voltar para todas as figurinhas</a><a href="/criar-figurinha">Publicar e ganhar 80% no Fabi Creator</a><a href="/figurinhas/criar-carta">Criar com minha foto · R$ 1,99</a></div><p>Fabi Bot · figurinhas para dar voz às suas conversas no WhatsApp.</p></footer>${playerScript}${recommendationScript}</body></html>`;
}

function itemLabel(item) {
  return item && item.temAudio ? 'COM ÁUDIO' : 'SEM ÁUDIO';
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

const collectionCss = reviewsCss + `:root{--ink:#11140f;--paper:#f5f7ee;--green:#b6ff5b;--deep:#103b25;--muted:#687463;--line:#dce4d5}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 90% 0,#dfffad,transparent 28rem),var(--paper);color:var(--ink);font:16px/1.5 Inter,system-ui,sans-serif}.wrap{width:min(1180px,calc(100% - 40px));margin:auto}.header{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:22px 0}.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none}.brand img{width:44px;height:44px;border-radius:13px}.brand strong{display:block;font-size:18px;letter-spacing:-.06em;line-height:1}.brand strong span{color:#48a928}.brand small{display:block;color:var(--muted);font-size:9px;font-weight:900;letter-spacing:.18em}.back{color:var(--deep);font-weight:800;text-decoration:none}.hero{padding:48px 0 32px}.eyebrow{margin:0 0 12px;color:#4a8c2b;font-size:11px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}.hero h1{max-width:760px;margin:0;font-size:clamp(42px,7vw,76px);line-height:.94;letter-spacing:-.07em}.hero p{max-width:650px;margin:20px 0 0;color:var(--muted);font-size:18px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;padding-bottom:70px}.sticker-card{position:relative;display:flex;flex-direction:column;min-width:0;padding:10px;border:1px solid var(--line);border-radius:20px;background:#fff;color:var(--ink);text-decoration:none;box-shadow:0 12px 30px #19351b0b;transition:transform .18s ease,box-shadow .18s ease}.sticker-card:hover{transform:translateY(-3px);box-shadow:0 18px 36px #19351b18}.sticker-card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;background:#e9f1e4}.sticker-card__kind{align-self:flex-start;margin:10px 0 5px;padding:4px 7px;border-radius:999px;background:#e8f7d8;color:#3d7e2d;font-size:8px;font-weight:950;letter-spacing:.08em}.sticker-card strong{overflow:hidden;font-size:14px;text-overflow:ellipsis;white-space:nowrap}.sticker-card small{display:-webkit-box;overflow:hidden;margin-top:4px;color:var(--muted);font-size:11px;line-height:1.35;-webkit-box-orient:vertical;-webkit-line-clamp:2}.footer{padding:24px 0 50px;border-top:1px solid var(--line);color:var(--muted)}.footer a{color:var(--deep);font-weight:800}@media(max-width:820px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:560px){.wrap{width:calc(100% - 28px)}.header{align-items:flex-start;flex-direction:column}.hero{padding-top:28px}.hero h1{font-size:clamp(42px,14vw,68px)}.hero p{font-size:15px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sticker-card{padding:8px;border-radius:16px}.sticker-card strong{font-size:12px}.sticker-card small{font-size:10px}}`;

function stickerCardHtml(item) {
  const id = String(item.id);
  const name = cleanName(item.nome, 'Figurinha da Fabi Bot');
  const poster = posterUrl(item, id);
  return `<a class="sticker-card" href="${SITE}/figurinhas/${encodeURIComponent(id)}"><img src="${esc(poster)}" alt="Prévia da figurinha ${esc(name)}" width="180" height="180" loading="lazy"><span class="sticker-card__kind">${item.temAudio ? 'COM ÁUDIO' : 'SEM ÁUDIO'}</span><strong>${esc(name)}</strong><small>${esc(cleanPublicText(item.descricao || item.description) || 'Figurinha para WhatsApp')}</small></a>`;
}

// Página de coleção genérica (categoria, pack, oficial): mesmo cabeçalho,
// hero, grade e rodapé das páginas de categoria que já existiam.
function collectionPage({ canonical, title, description, eyebrow, heading, introHtml, gridLabel, cardsHtml, extraHtml, schema, indexable = true }) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow'}"><link rel="canonical" href="${esc(canonical)}"><link rel="icon" href="${SITE}/assets/fabi-favicon.png"><meta property="og:type" content="website"><meta property="og:site_name" content="Fabi Bot"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${SITE}/og-image.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Figurinhas para WhatsApp — Fabi Bot"><meta property="og:locale" content="pt_BR"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${SITE}/og-image.jpg"><meta name="twitter:image:alt" content="Figurinhas para WhatsApp — Fabi Bot"><script type="application/ld+json">${jsonLd(schema)}</script><style>${collectionCss}</style><link rel="stylesheet" href="/assets/fabi-figurinhas-nav.css?v=20261228afiliados1"><script defer src="/assets/fabi-figurinhas-nav.js?v=20261228afiliados1"></script><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head><body><header class="header wrap"><a class="brand" href="${SITE}/figurinhas"><img src="${SITE}/assets/fabi-favicon.png" alt="Fabi Bot" width="44" height="44"><span><strong>FABI<span>BOT</span></strong><small>FIGURINHAS</small></span></a><nav data-fabi-desktop-nav aria-label="Navegação de figurinhas"></nav><a class="back" href="${SITE}/figurinhas">← Voltar para a vitrine</a></header><main class="wrap"><section class="hero" aria-labelledby="category-title"><p class="eyebrow">${esc(eyebrow)}</p><h1 id="category-title">${esc(heading)}</h1><p>${introHtml}</p></section><section class="grid" aria-label="${esc(gridLabel)}">${cardsHtml}</section>${extraHtml || ''}</main><footer class="footer"><div class="wrap"><a href="${SITE}/criar-figurinha">Publicar e ganhar 80% no Fabi Creator</a> · <a href="${SITE}/figurinhas/criar-carta">Criar com minha foto · R$ 1,99</a> · <a href="${SITE}/grupos">Grupos de WhatsApp para entrar</a> · <a href="${SITE}/">Bot para grupos de WhatsApp</a><p>Fabi Bot · figurinhas com personalidade para suas conversas no WhatsApp.</p></div></footer></body></html>`;
}

function categoryPage(category) {
  const canonical = `${SITE}/figurinhas/categoria/${encodeURIComponent(category.slug)}`;
  const title = `Figurinhas de ${category.name} para WhatsApp | Fabi Bot`;
  const description = `Encontre figurinhas ${category.name.toLowerCase()} para WhatsApp na Fabi Bot. Veja prévias animadas${category.items.some(item => item.temAudio) ? ' e opções com áudio' : ''} e escolha sua reação.`.slice(0, 155);
  const itemList = category.items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: cleanName(item.nome, String(item.id)), url: `${SITE}/figurinhas/${encodeURIComponent(item.id)}` }));
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', name: title, description, url: canonical, isPartOf: { '@type': 'WebSite', name: 'Fabi Bot', url: `${SITE}/` } },
    { '@type': 'ItemList', name: `Figurinhas de ${category.name}`, numberOfItems: itemList.length, itemListElement: itemList }
  ] };
  return collectionPage({
    canonical, title, description,
    eyebrow: 'FABI BOT · CATEGORIA',
    heading: `Figurinhas de ${category.name} para WhatsApp.`,
    introHtml: `${esc(description)} Explore ${category.items.length} opções e abra qualquer figurinha para ver detalhes, preço e exemplo.`,
    gridLabel: `Figurinhas da categoria ${category.name}`,
    cardsHtml: category.items.filter(item => !isAdultItem(item)).map(stickerCardHtml).join(''),
    schema, indexable: !NOINDEX_CATEGORIES.has(category.slug)
  });
}

function formatBRL(cents) { return 'R$ ' + (cents / 100).toFixed(2).replace('.', ','); }

// Preço do pack: 15% off sobre a soma avulsa dos membros encontrados, mesmo
// cálculo do SPA (packPriceCents em assets/loja.js). Só contam membros que
// existem no catálogo carregado.
function packPriceCents(pack, rows) {
  const byId = new Map(rows.map(item => [String(item.id), item]));
  const singlesCents = pack.stickerIds.reduce((sum, id) => {
    const item = byId.get(String(id));
    return sum + (item ? Math.round(Number(price(item)) * 100) : 0);
  }, 0);
  return { singlesCents, packCents: Math.round(singlesCents * 0.85) };
}

// Um pack é um produto comprável (tem preço, disponibilidade e devolução
// como as figurinhas avulsas), por isso vai como Product com Offer; a
// composição vai num ItemList separado no mesmo @graph, para o Google
// enxergar as figurinhas do pack sem JS.
function packPage(pack, members, rows, reviews = {}) {
  const canonical = `${SITE}/figurinhas/pack/${encodeURIComponent(pack.id)}`;
  const { singlesCents, packCents } = packPriceCents(pack, rows);
  const priceText = (packCents / 100).toFixed(2);
  const name = cleanName(pack.name, 'Pack de figurinhas');
  const title = `${name} | Fabi Bot`;
  const description = wordTruncate(`${cleanPublicText(pack.description) || name + ' — pack de figurinhas para WhatsApp.'} ${members.length} figurinhas por ${formatBRL(packCents)} (15% off).`, 155);
  const cover = members.find(item => String(item.id) === String(pack.coverId)) || members[0];
  const coverImage = cover ? merchantImageUrl(cover, String(cover.id)) : '';
  const itemList = members.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: cleanName(item.nome, String(item.id)), url: `${SITE}/figurinhas/${encodeURIComponent(item.id)}` }));
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Product', name, description, category: String(pack.category || 'geral'), sku: pack.id, url: canonical, image: coverImage ? [coverImage] : [`${SITE}/assets/fabi-logo.webp`], ...ratingSchema(reviews[pack.id]), brand: { '@type': 'Brand', name: 'Fabi Bot', logo: `${SITE}/assets/fabi-logo.webp` }, offers: { '@type': 'Offer', price: priceText, priceCurrency: 'BRL', availability: 'https://schema.org/InStock', url: canonical, hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'BR', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7 }, seller: { '@type': 'Organization', name: 'Fabi Bot', url: SITE } } },
    { '@type': 'ItemList', name: `Figurinhas do pack ${name}`, numberOfItems: itemList.length, itemListElement: itemList },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Figurinhas', item: `${SITE}/figurinhas` }, { '@type': 'ListItem', position: 2, name, item: canonical }] }
  ] };
  const intro = `${esc(pack.description || name + ' — pack de figurinhas para WhatsApp.')} Pack com ${members.length} de ${pack.stickerIds.length} figurinhas por <b>${esc(formatBRL(packCents))}</b> — 15% menos que a soma avulsa de ${esc(formatBRL(singlesCents))}. Abra qualquer figurinha para ver detalhes, preço e exemplo.`;
  return collectionPage({
    canonical, title, description,
    eyebrow: 'FABI BOT · PACK',
    heading: `${name} para WhatsApp.`,
    introHtml: intro,
    gridLabel: `Figurinhas do pack ${name}`,
    cardsHtml: members.map(stickerCardHtml).join(''),
    extraHtml: reviewsSectionHtml(reviews[pack.id]) + `<p style="margin:0 0 26px"><a href="/figurinhas?pack=${encodeURIComponent(pack.id)}" style="display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 22px;border-radius:15px;background:linear-gradient(135deg,#c3ff69,#8fe63e);color:#101b0f;font-weight:1000;text-decoration:none;box-shadow:0 12px 28px #8fe63e30">🛒 Adquirir pack</a> · <a href="/figurinhas" style="color:#103b25;font-weight:800">Explorar avulsas</a></p>`,
    schema
  });
}

function officialPage(officials) {
  const canonical = `${SITE}/figurinhas/oficial`;
  const title = 'Figurinhas Fabi Oficial para WhatsApp | Fabi Bot';
  const description = `${officials.length} figurinhas oficiais da Fabi Bot para WhatsApp — todas com áudio, criadas pela Fabi. Veja prévias animadas e escolha sua reação.`.slice(0, 155);
  const itemList = officials.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: cleanName(item.nome, String(item.id)), url: `${SITE}/figurinhas/${encodeURIComponent(item.id)}` }));
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', name: title, description, url: canonical, isPartOf: { '@type': 'WebSite', name: 'Fabi Bot', url: `${SITE}/` } },
    { '@type': 'ItemList', name: 'Figurinhas Fabi Oficial', numberOfItems: itemList.length, itemListElement: itemList }
  ] };
  return collectionPage({
    canonical, title, description,
    eyebrow: 'FABI BOT · FABI OFICIAL',
    heading: 'Figurinhas Fabi Oficial para WhatsApp.',
    introHtml: `${esc(description)} Explore as ${officials.length} oficiais e abra qualquer figurinha para ver detalhes, preço e exemplo.`,
    gridLabel: 'Figurinhas Fabi Oficial',
    cardsHtml: officials.map(stickerCardHtml).join(''),
    extraHtml: `<p style="margin:0 0 26px"><a href="/figurinhas?origem=oficial" style="color:#103b25;font-weight:800">Ver na vitrine com a origem Fabi Oficial já selecionada ↗</a></p>`,
    schema
  });
}

async function loadPacks() {
  const response = await fetch(BACKEND.replace(/\/$/, '') + '/figurinhas_packs.json', { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('packs_http_' + response.status);
  const rows = await response.json();
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter(row => row && typeof row === 'object').map(row => {
    const id = slugId(row.id);
    const rawStickerIds = Array.isArray(row.stickerIds) ? row.stickerIds.map(value => String(value || '')) : [];
    const stickerIds = [...new Set(rawStickerIds.filter(value => slugId(value)))];
    if (!id || seen.has(id) || rawStickerIds.length < 2 || rawStickerIds.length > 30 || stickerIds.length !== rawStickerIds.length || row.published !== true) return null;
    seen.add(id);
    return { id, name: String(row.name || 'Pack de figurinhas'), baseName: String(row.baseName || row.name || 'Pack'), number: Math.max(0, Number(row.number) || 0), category: String(row.category || 'geral'), description: String(row.description || ''), coverId: stickerIds.includes(String(row.coverId || '')) ? String(row.coverId) : stickerIds[0], stickerIds, createdAt: String(row.createdAt || ''), publishedAt: String(row.publishedAt || ''), salesCount: Math.max(0, Number(row.salesCount) || 0) };
  }).filter(Boolean);
}


function sitemap(rows, packs) {
  const keep = indexableIds(rows);
  const urls = rows.filter(item => keep.has(String(item.id))).map(item => {
    const id = String(item.id);
    const pageUrl = `${SITE}/figurinhas/${encodeURIComponent(id)}`;
    const title = cleanName(item.nome || item.description, id);
    const poster = merchantImageUrl(item, id);
    const image = poster ? `<image:image><image:loc>${esc(poster)}</image:loc><image:title>${esc(title)}</image:title></image:image>` : '';
    const lastmod = esc(item.atualizadoEm || item.criadoEm || new Date().toISOString());
    return `<url><loc>${pageUrl}</loc><lastmod>${lastmod}</lastmod>${image}</url>`;
  }).join('');
  const categories = categoryRows(rows).filter(category => !NOINDEX_CATEGORIES.has(category.slug)).map(category => `<url><loc>${SITE}/figurinhas/categoria/${encodeURIComponent(category.slug)}</loc></url>`).join('');
  const official = `<url><loc>${SITE}/figurinhas/oficial</loc></url>`;
  const packUrls = (packs || []).map(pack => `<url><loc>${SITE}/figurinhas/pack/${encodeURIComponent(pack.id)}</loc></url>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>${SITE}/figurinhas</loc></url>${official}${packUrls}${categories}${urls}</urlset>`;
}

// Feed Google Merchant Center (TSV): SÓ figurinhas oficiais + packs
// (decisão do Gabriel 2026-12-26 — comunidade fora, ele controla qualidade
// e título do que assina no Shopping), mesmos filtros de qualidade do
// sitemap (sem adulto, sem título genérico, sem duplicada). Produto
// digital: frete zerado com rótulo digital, sem GTIN (identifier_exists=no).
// Marca própria/fabricante = lojista: brand + mpn próprio único (o código
// interno do produto/pack, igual ao id) + identifier_exists=no, sem GTIN
// inventado. Categoria Google 5032 = Software > Digital Goods & Currency
// ('Media > Digital Goods' não existe na taxonomia).
// merchantImageUrl definido junto aos helpers de texto/schema (1000x1000).
function merchantFeed(rows, packs) {
  const keep = indexableIds(rows);
  const clean = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  // Palavrão óbvio que o cleanPublicText não cobre, sanitizado SÓ no feed
  // (nome/descrição no site não mudam). Mapa conservador: só termos
  // inequívocos, sem apagar gíria/humor do meme.
  const cleanMerchantText = v => clean(v)
    .replace(/\bvai se (?:fuder|foder)\b/gi, 'vai se danar')
    .replace(/\bfilho da puta\b/gi, '')
    .replace(/\b(?:fuder|foder|fudendo|fodendo|fudeu|fodeu|fudido|fodido|fudida|fodida|puta|puto|cuzão|cuzao|arrombado|arrombada)\b/gi, '')
    .replace(/\s+([,.;:!?"])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const categoryLabels = { humor: 'Humor', romantica: 'Romântica', reacao: 'Reação', geral: 'Geral', cotidiano: 'Cotidiano', comemoracao: 'Comemoração', elogio: 'Elogio', amizade: 'Amizade', futebol: 'Futebol', fofura: 'Fofura', tristeza: 'Tristeza', musica: 'Música' };
  const lines = [['id','title','description','link','image_link','availability','price','brand','mpn','condition','google_product_category','product_type','identifier_exists','shipping','shipping_label','adult','included_destination','product_highlight'].join('\t')];
  const push = (id, title, description, link, image, priceText, category, highlights) => {
    if (!image) return;
    const categoryLabel = categoryLabels[clean(category || 'geral').toLowerCase()] || clean(category || 'geral');
    const highlightText = (highlights || []).map(h => `'${cleanMerchantText(h).replace(/'/g, '')}'`).join(',');
    lines.push([id, cleanMerchantText(title).slice(0,150), cleanMerchantText(description).slice(0,5000), link, image, 'in_stock', priceText + ' BRL', 'Fabi Bot', id, 'new', '5032', 'Figurinhas digitais > Figurinhas animadas para WhatsApp > ' + categoryLabel, 'no', 'BR:::0.00 BRL', 'digital', 'no', 'Free_listings', highlightText].join('\t'));
  };
  for (const item of rows) {
    if (item.source === 'community') continue;
    if (!keep.has(String(item.id))) continue;
    const name = cleanName(item.nome, String(item.id));
    const kind = `Figurinha animada ${item.temAudio ? 'com áudio ' : ''}para WhatsApp`;
    const title = /figurinha/i.test(name) ? `${name} | Fabi Bot` : `${name} — ${kind} | Fabi Bot`;
    const desc = `${kind} da Fabi Bot. ${cleanPublicText(item.descricao || item.description) || ''} Entrega digital: pague por PIX e resgate com código no privado de qualquer número conectado à Fabi Bot. Sem frete.`;
    push(String(item.id), title, desc, `${SITE}/figurinhas/${encodeURIComponent(item.id)}`, merchantImageUrl(item, String(item.id)), price(item), item.categoria, [
      item.temAudio ? 'Figurinha animada com áudio para WhatsApp' : 'Figurinha animada para WhatsApp',
      'Entrega digital por código após o Pix',
      'Sem frete e sem envio físico',
      'Resgate em qualquer número conectado à Fabi Bot'
    ]);
  }
  for (const pack of packs || []) {
    const members = pack.stickerIds.map(id => rows.find(r => String(r.id) === id)).filter(Boolean);
    if (!members.length || members.some(m => m.source === 'community') || members.some(isAdultItem)) continue;
    const { packCents } = packPriceCents(pack, rows);
    const cover = members.find(m => String(m.id) === String(pack.coverId)) || members[0];
    const withAudio = members.filter(m => m.temAudio).length;
    const packKind = withAudio === members.length ? 'figurinhas animadas com áudio para WhatsApp' : 'figurinhas animadas para WhatsApp';
    push(pack.id, `${cleanName(pack.name, pack.id)} — Pack com ${members.length} ${packKind} | Fabi Bot`, `Pack com ${members.length} ${packKind} da Fabi Bot, com 15% de desconto. ${cleanPublicText(pack.description) || ''} Entrega digital por PIX e resgate no WhatsApp. Sem frete.`, `${SITE}/figurinhas/pack/${encodeURIComponent(pack.id)}`, merchantImageUrl(cover, String(cover.id)), (packCents/100).toFixed(2), pack.category, [
      `Pack com ${members.length} figurinhas para WhatsApp`,
      withAudio === members.length ? 'Todas animadas e com áudio' : 'Figurinhas animadas para conversas',
      'Entrega digital por código após o Pix',
      'Sem frete e sem envio físico'
    ]);
  }
  return lines.join('\n') + '\n';
}

module.exports = async (req, res) => {
  try {
    const rows = await loadCatalog();
    if (String(req.query.mode || '') === 'sitemap') {
      const packs = await loadPacks().catch(() => []);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(sitemap(rows, packs));
    }
    if (String(req.query.mode || '') === 'merchant') {
      const packs = await loadPacks().catch(() => []);
      res.setHeader('Content-Type', 'text/tab-separated-values; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(merchantFeed(rows, packs));
    }
    if (String(req.query.mode || '') === 'pack') {
      const packs = await loadPacks().catch(() => []);
      const pack = packs.find(entry => entry.id === slugId(req.query.id));
      if (!pack) return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Pack não encontrado | Fabi Bot</title><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head><body><main><h1>Pack não encontrado</h1><a href="/figurinhas">Voltar para a loja</a></main></body></html>');
      const members = pack.stickerIds.map(id => rows.find(row => String(row.id) === id)).filter(Boolean);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(packPage(pack, members, rows, await loadReviews()));
    }
    if (String(req.query.mode || '') === 'official') {
      const officials = rows.filter(item => item && item.source !== 'community' && !isAdultItem(item));
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(officialPage(officials));
    }
    if (String(req.query.mode || '') === 'category') {
      const category = categoryRows(rows).find(entry => entry.slug === categorySlug(req.query.slug));
      if (!category) return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Categoria não encontrada | Fabi Bot</title><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head><body><main><h1>Categoria não encontrada</h1><a href="/figurinhas">Voltar para a loja</a></main></body></html>');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
      return res.status(200).send(categoryPage(category));
    }
    const id = slugId(req.query.id || String(req.url || '').split('/').filter(Boolean).pop());
    const item = rows.find(row => String(row.id) === id || String(row.slug || row.creatorSlug || '') === id);
    if (!item) return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Figurinha não encontrada | Fabi Bot</title><meta name="robots" content="noindex, nofollow"><link rel="icon" href="/assets/fabi-favicon.png"><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head><body><main><h1>Figurinha não encontrada</h1><p>Essa página não existe mais ou o código foi digitado incorretamente.</p><a href="/figurinhas">Voltar para a loja</a></main></body></html>');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=60');
    const boosts = await loadActiveBoosts();
    const recommendations = recommendedRows(rows, item, boosts);
    return res.status(200).send(page(item, recommendations, boosts, indexableIds(rows).has(String(item.id)), await loadReviews()));
  } catch (_) {
    return res.status(503).send('Catálogo temporariamente indisponível.');
  }
};
