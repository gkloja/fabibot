// Imagem do feed do Google Merchant Center em 1000x1000.
//
// Os posters da loja têm 480x480 (ou ~360px nas mais antigas) e o Merchant
// Center passou a exigir pelo menos 500x500 — após 31/01/2027 produtos
// abaixo disso deixam de ser exibidos. Este endpoint gera a versão Merchant
// a partir do poster original, sem distorcer: amplia com Lanczos, preserva
// a proporção e centraliza sobre fundo branco. Como é gerado por id, toda
// figurinha oficial nova já entra no feed no tamanho certo, sem passo manual.
//
// URL pública (rewrite no vercel.json):
//   /figurinhas_media_merchant/<id>-poster-1000.webp

const crypto = require('crypto');
const sharp = require('sharp');

const BACKEND = process.env.FABI_STICKERS_PUBLIC_URL || 'http://br2.bronxyshost.com:4009';
const SIZE = 1000;

function parseId(req) {
  const query = (req && req.query) || {};
  const fromFile = /^([a-zA-Z0-9_-]{1,80})-poster-1000\.webp$/i.exec(String(query.file || ''));
  if (fromFile) return fromFile[1];
  const id = String(query.id || '');
  return /^[a-zA-Z0-9_-]{1,80}$/.test(id) ? id : '';
}

async function fetchPoster(id) {
  const url = `${BACKEND}/figurinhas_media/${encodeURIComponent(id)}-poster.webp`;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'FabiBot-Merchant-Image/1.0' },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`poster HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > 10 * 1024 * 1024) throw new Error('poster inválido');
      return buffer;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('poster indisponível');
}

module.exports = async (req, res) => {
  const id = parseId(req);
  if (!id) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).send('Imagem inválida.');
  }
  try {
    const poster = await fetchPoster(id);
    if (!poster) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
      return res.status(404).send('Imagem não encontrada.');
    }
    const image = await sharp(poster)
      .resize(SIZE, SIZE, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 },
        kernel: 'lanczos3',
      })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .webp({ quality: 88, effort: 4 })
      .toBuffer();
    const etag = `"${crypto.createHash('sha1').update(image).digest('hex').slice(0, 20)}"`;
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Content-Length', String(image.length));
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400');
    if (String(req.headers['if-none-match'] || '') === etag) return res.status(304).end();
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(image);
  } catch (_) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).send('Imagem temporariamente indisponível.');
  }
};
