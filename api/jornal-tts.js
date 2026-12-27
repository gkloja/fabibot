// Jornal da Fabi: voz da manchete editada/com nome.
// GET /api/jornal-tts?text=<manchete falada> -> MP3 pt-BR (voz feminina).
// Mesma voz dos stems embutidos das manchetes prontas, para o arquivo final
// (prévia, vídeo e figurinha paga) falar exatamente a manchete escolhida.
// Sem chaves: usa o TTS público do Google Translate no servidor (o navegador
// não pode buscar direto por CORS). Texto sanitizado e limitado; resposta
// cacheável na CDN por URL; rate-limit best-effort por IP nesta instância.

const MAX_TEXT = 110;
const hits = new Map(); // ip -> [timestamps]

function sanitize(raw) {
  return String(raw || '')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/\b\d[\d\s.()-]{7,}\d\b/g, '')
    .replace(/\b(porra|caralho|puta|viado|nazista|merda)\b/gi, '***')
    .replace(/[<>{}[\]\\^~`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT);
}

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 30; // 30 manchetes/min/IP (uso normal: 1-3)
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'metodo' });
    return;
  }
  const text = sanitize(req.query && req.query.text);
  if (text.length < 3) {
    res.status(400).json({ ok: false, error: 'texto-curto' });
    return;
  }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'sem-ip';
  if (rateLimited(ip)) {
    res.status(429).json({ ok: false, error: 'muitas-manchetes' });
    return;
  }
  const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=pt-BR&q='
    + encodeURIComponent(text);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    const upstream = await fetch(url, {
      signal: ctl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
        'Referer': 'https://translate.google.com/'
      }
    });
    clearTimeout(timer);
    if (!upstream.ok) throw new Error('tts-' + upstream.status);
    const buf = Buffer.from(await upstream.arrayBuffer());
    // MP3 válido começa com ID3 ou frame sync 0xFFEx
    const isMp3 = buf.length > 1000 && (buf.slice(0, 3).toString() === 'ID3'
      || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0));
    if (!isMp3) throw new Error('tts-invalido');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000, immutable');
    res.status(200).send(buf);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ ok: false, error: 'voz-indisponivel' });
  }
};
