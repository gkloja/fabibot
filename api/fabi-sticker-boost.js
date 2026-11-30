'use strict';

const UUID_RE = /^[a-f0-9-]{36}$/i;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const route = String(req.query && req.query.route || '');
  const routes = {
    active: { method: 'GET', path: '/api/figurinhas/boosts' },
    create: { method: 'POST', path: '/api/figurinhas/boost/gerar-pix' },
    verify: { method: 'GET', path: '/api/figurinhas/boost/verificar-pagamento/' },
    webhook: { method: null, path: '/api/figurinhas/boost/webhook' }
  };
  const target = routes[route];
  if (!target) return res.status(404).json({ error: 'Rota de promoção desconhecida.' });

  const method = String(req.method || 'GET').toUpperCase();
  if (route === 'webhook' ? !['GET', 'POST'].includes(method) : method !== target.method) {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  let suffix = '';
  if (route === 'verify') {
    const orderId = String(req.query && req.query.orderId || '');
    if (!UUID_RE.test(orderId)) return res.status(400).json({ error: 'Identificador da promoção inválido.' });
    suffix = encodeURIComponent(orderId);
  }
  if (route === 'create') {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const clean = {
      stickerId: String(body.stickerId || ''),
      durationDays: Number(body.durationDays),
      payerEmail: String(body.payerEmail || '').trim(),
      requestId: String(body.requestId || '')
    };
    if (Buffer.byteLength(JSON.stringify(clean), 'utf8') > 2048) return res.status(413).json({ error: 'Solicitação muito grande.' });
    req._boostBody = clean;
  }

  const originRaw = String(process.env.FABI_STICKER_BOOST_BACKEND_ORIGIN || 'http://br2.bronxyshost.com:4009').trim();
  let origin;
  try {
    origin = new URL(originRaw);
    if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.search || origin.hash || (origin.pathname !== '/' && origin.pathname !== '')) throw new Error('invalid origin');
    if (origin.hostname !== 'br2.bronxyshost.com' || (origin.protocol === 'http:' && origin.port !== '4009') || (origin.protocol === 'https:' && origin.port && !['443', '4009'].includes(origin.port))) throw new Error('backend origin not allowed');
  } catch (_) {
    return res.status(503).json({ error: 'Backend de promoções não configurado.' });
  }

  const query = route === 'webhook' ? new URLSearchParams(req.url.split('?')[1] || '') : null;
  const upstream = new URL(target.path + suffix, origin);
  if (route === 'webhook' && query) {
    const dataId = query.get('data.id') || query.get('id');
    if (dataId && /^\d{1,32}$/.test(dataId)) upstream.searchParams.set('data.id', dataId);
  }

  const headers = { accept: 'application/json' };
  let body;
  if (route === 'create') {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(req._boostBody);
  } else if (route === 'webhook' && method === 'POST') {
    const event = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    body = JSON.stringify({ type: String(event.type || ''), action: String(event.action || ''), data: { id: String(event.data && event.data.id || '') }, id: String(event.id || '') });
    if (Buffer.byteLength(body, 'utf8') > 2048) return res.status(413).json({ error: 'Notificação muito grande.' });
    headers['content-type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const upstreamResponse = await fetch(upstream.href, { method, headers, ...(body ? { body } : {}), redirect: 'manual', signal: controller.signal });
    const type = upstreamResponse.headers.get('content-type') || '';
    if (!type.includes('application/json')) return res.status(502).json({ error: 'Backend de promoções retornou uma resposta inválida.' });
    const payload = await upstreamResponse.json();
    return res.status(upstreamResponse.status).json(payload);
  } catch (error) {
    return res.status(502).json({ error: error.name === 'AbortError' ? 'O backend demorou para responder.' : 'Não foi possível conectar ao backend de promoções.' });
  } finally {
    clearTimeout(timer);
  }
};
