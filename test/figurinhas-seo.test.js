const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.FABI_STICKERS_PUBLIC_URL = 'https://mock.example.test';
const handler = require('../api/figurinhas-seo');

const item = {
  id: 'fig_test_01',
  nome: 'Teste <img src=x onerror=alert(1)>',
  descricao: 'Figurinha de teste para entrega digital.',
  categoria: 'teste',
  tags: ['teste', 'digital'],
  arquivo: 'fig_test_01.webp',
  temAudio: false
};

function mockFetch() {
  global.fetch = async url => {
    const value = String(url);
    if (value.endsWith('/figurinhas_loja.json')) {
      return { ok: true, json: async () => ({ figurinhas: [item] }) };
    }
    if (value.includes('/api/creator/creations?limit=60')) {
      return { ok: true, json: async () => ({ creations: [] }) };
    }
    if (value.endsWith('/api/figurinhas/boosts')) {
      return { ok: true, json: async () => ({ boosts: [] }) };
    }
    throw new Error(`Unexpected mocked request: ${value}`);
  };
}

async function invoke(query) {
  const res = {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; return this; }
  };
  await handler({ query, url: '' }, res);
  return res;
}

function readJsonLd(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>(.*?)<\/script\s*>/gis)]
    .map(match => JSON.parse(match[1]));
}

test('offers include free same-day digital delivery and the real seven-day return policy', async () => {
  mockFetch();
  const res = await invoke({ id: item.id });
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /Entrega digital gratuita no mesmo dia, após a confirmação do PIX/);
  const product = readJsonLd(res.body).find(schema => schema['@type'] === 'Product');
  assert.ok(product, 'Product JSON-LD must be present');
  const offer = product.offers;
  assert.equal(offer.priceCurrency, 'BRL');
  assert.equal(offer.shippingDetails['@type'], 'OfferShippingDetails');
  assert.deepEqual(offer.shippingDetails.shippingRate, {
    '@type': 'MonetaryAmount', value: '0.00', currency: 'BRL'
  });
  assert.deepEqual(offer.shippingDetails.shippingDestination, {
    '@type': 'DefinedRegion', addressCountry: 'BR'
  });
  assert.equal(offer.shippingDetails.deliveryTime.handlingTime.minValue, 0);
  assert.equal(offer.shippingDetails.deliveryTime.handlingTime.maxValue, 0);
  assert.equal(offer.shippingDetails.deliveryTime.handlingTime.unitCode, 'DAY');
  assert.equal(offer.shippingDetails.deliveryTime.transitTime.minValue, 0);
  assert.equal(offer.shippingDetails.deliveryTime.transitTime.maxValue, 0);
  assert.equal(offer.hasMerchantReturnPolicy.merchantReturnDays, 7);
  assert.equal(offer.hasMerchantReturnPolicy.applicableCountry, 'BR');
});

test('dynamic content remains escaped in HTML and valid JSON-LD', async () => {
  mockFetch();
  const res = await invoke({ id: item.id });
  assert.equal(res.statusCode, 200);
  assert.ok(readJsonLd(res.body).length >= 2, 'all JSON-LD blocks should parse');
  assert.doesNotMatch(res.body, /<img src=x onerror=alert\(1\)>/i);
  assert.match(res.body, /&lt;img src=x onerror=alert\(1\)&gt;/i);
});

test('unknown figurine remains a real noindex 404 without Product markup', async () => {
  mockFetch();
  const res = await invoke({ id: 'does_not_exist' });
  assert.equal(res.statusCode, 404);
  assert.match(res.body, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(res.body, /application\/ld\+json|"@type"\s*:\s*"Product"/);
});
