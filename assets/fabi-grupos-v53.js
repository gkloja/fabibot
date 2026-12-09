/* Fabi Grupos V53 — diretório + prévia automática da Fabi. */
'use strict';
(() => {
  const API = '/api/fabi-grupos';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = String(text); return node; };
  const safeUrl = (url) => { try { const u = new URL(String(url || '').trim()); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
  const niceInt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const CAT_ICONS = [
    [/figurinha|sticker/i, '✨'], [/jogo|game|gamer|pok[eé]mon/i, '🎮'], [/estud|escola|curso|concurso/i, '📚'],
    [/amiz|social|comunidade/i, '💬'], [/futebol|esporte/i, '⚽'], [/m[uú]sica|playlist|funk|rap/i, '🎵'],
    [/tecnolog|programa|dev|ia\b/i, '💻'], [/not[ií]cia|news/i, '📰'], [/neg[oó]cio|empreend|marketing/i, '💼'],
    [/compra|venda|oferta|promo/i, '🛍️'], [/religi|gospel|f[eé]\b/i, '🙏'], [/filme|s[eé]rie|anime/i, '🎬'],
    [/viagem|turismo/i, '✈️'], [/receita|cozinha|comida/i, '🍳'], [/relacion|namoro/i, '💘']
  ];
  const catIcon = (cat) => { for (const [re, icon] of CAT_ICONS) if (re.test(String(cat || ''))) return icon; return '✳'; };
  const themeIcon = (cat) => { const n = String(cat || '').toLowerCase(); if (/jog|game|pok/.test(n)) return '🎮'; if (/estud|escola|curso/.test(n)) return '📚'; if (/fut|esport/.test(n)) return '⚽'; if (/mús|art|filme|série/.test(n)) return '🎵'; if (/amiz|namoro|social|comunid/.test(n)) return '💬'; if (/figurinha|sticker/.test(n)) return '✨'; if (/compra|venda|oferta/.test(n)) return '🛍️'; if (/tecnolog|programa|dev/.test(n)) return '💻'; return '✳'; };
  const debounce = (fn, wait) => { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); }; };
  const toast = (message, error = false, target = 'fg53InlineToast') => { const node = $(target); if (!node) return; node.textContent = message; node.className = (target === 'modalToast' ? 'toast ' : 'fg53-inline-toast ') + 'show' + (error ? (target === 'modalToast' ? ' error' : ' is-error') : ''); };

  let publicGroups = [];
  let liveFeatured = null;
  let liveFeaturedLoading = false;
  let lastAnalyzedInvite = '';
  let analyzing = false;
  let preview = null;

  function normalizeInvite(value) {
    try {
      const u = new URL(String(value || '').trim());
      if (u.protocol !== 'https:') return null;
      if (u.hostname === 'chat.whatsapp.com' && /^\/[A-Za-z0-9]{12,64}\/?$/.test(u.pathname)) return { type: 'group', url: u.href };
      if (['whatsapp.com', 'www.whatsapp.com'].includes(u.hostname) && /^\/channel\/[A-Za-z0-9]{12,80}\/?$/.test(u.pathname)) return { type: 'channel', url: u.href };
    } catch {}
    return null;
  }

  function updateHero(groups) {
    publicGroups = groups || [];
    const count = $('fg53HeroGroups');
    if (count) count.textContent = niceInt(publicGroups.length);
    const catCount = $('fg53CatCount');
    if (catCount) catCount.textContent = new Set(publicGroups.map(g => g.category || 'Outros')).size + ' categorias';
    renderFeaturedTop();
    renderRecentTop();
    renderTrending();
    renderCategories();
    loadLiveFeatured();
  }

  function featuredPair() {
    // Os selos gratuitos representam o ranking do dia. Enquanto a fonte
    // oficial não responder, não exibir grupos escolhidos por dados antigos.
    return Array.isArray(liveFeatured) ? liveFeatured : [];
  }
  async function loadLiveFeatured() {
    if (liveFeaturedLoading || Array.isArray(liveFeatured)) return;
    liveFeaturedLoading = true;
    try {
      const response = await fetch('/api/fabi-grupos/live-ranking', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      // Lote /grupos: expõe o ranking completo para o catálogo (selos nos cards, ordenação).
      window.__fabiLiveRanking = {
        ativos: Array.isArray(data.ativos) ? data.ativos : [],
        golds: Array.isArray(data.golds) ? data.golds : [],
        atualizadoEm: data.atualizadoEm || null
      };
      window.dispatchEvent(new CustomEvent('fabi-live-ranking', { detail: window.__fabiLiveRanking }));
      const rich = Array.isArray(data.golds) ? data.golds[0] : null;
      // O mesmo grupo pode liderar as duas categorias. Não descarte o #1
      // ativo só porque ele também é o #1 em Golds.
      const active = Array.isArray(data.ativos) ? data.ativos[0] : null;
      const byId = new Map(publicGroups.map(g => [String(g.id||g.groupId||'').trim(), g]).filter(([key]) => key));
      const byLink = new Map(publicGroups.map(g => [String(g.link||'').trim(), g]).filter(([key]) => key));
      const byName = new Map(publicGroups.map(g => [String(g.name||g.nome||'').trim(), g]).filter(([key]) => key));
      const adapt = (row, label) => {
        if (!row) return null;
        const catalog = byId.get(String(row.grupoId||row.id||'').trim()) || byLink.get(String(row.link||'').trim()) || byName.get(String(row.nome||'').trim());
        return catalog ? {...catalog, freeHighlight: label} : {
          id: row.grupoId || row.link || row.nome,
          name: row.nome || 'Comunidade', photo: row.imagem || null, link: row.link || null,
          category: row.categoria || 'Comunidade', type: 'group', description: 'Destaque oficial do ranking da Fabi.',
          members: Number(row.participantes||0), views: 0, clicks: 0, _rankOnly: true, freeHighlight: label
        };
      };
      const pair = [adapt(rich, 'Mais rico'), adapt(active, 'Mais ativo hoje')].filter(Boolean);
      // Preserve as duas posições mesmo quando pertencem ao mesmo grupo:
      // cada cartão exibe o selo e a categoria corretos.
      liveFeatured = pair;
      renderFeaturedTop(); renderRecentTop(); renderTrending();
    } catch (_) {
      liveFeatured = [];
      window.__fabiLiveRanking = { ativos: [], golds: [], atualizadoEm: null };
      window.dispatchEvent(new CustomEvent('fabi-live-ranking', { detail: window.__fabiLiveRanking }));
    } finally { liveFeaturedLoading = false; }
  }
  // origem: de onde veio o clique (UTM interno do joinUrl no detalhe).
  const openFeatured = (g, origem = 'detalhe') => {
    if (g?._rankOnly && g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
    else window.FabiGruposPublic?.openDetails?.(g?.id, false, origem);
  };
  function renderHeroFeatured(pair) {
    const root=$('fg53HeroFeatured'); if(!root)return; root.replaceChildren();
    if(!pair.length){root.append(el('div','fg53-hero-featured-empty','Os destaques de hoje estão sendo preparados.'));return;}
    pair.forEach((g,index)=>{
      const card=el('article','fg53-hero-featured-card');
      const media=el('div','fg53-hero-featured-media');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();media.append(img)}
      const isRich = g.freeHighlight === 'Mais rico';
      media.append(el('span','fg53-hero-featured-symbol',isRich?'★':'⚡'));
      const copy=el('div','fg53-hero-featured-copy');copy.append(el('span','fg53-hero-featured-kind',isRich?'MAIS RICO':'MAIS ATIVO HOJE'),el('strong','',g.name||'Comunidade'));
      const line=el('div','fg53-hero-featured-line');line.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));copy.append(line);
      card.append(media,copy);card.addEventListener('click',()=>openFeatured(g,'ranking'));root.append(card);
    });
  }
  function renderFeaturedTop() {
    const root=$('fg53FeaturedTop'); if(!root)return;
    const pair=featuredPair(); root.replaceChildren();
    renderHeroFeatured(pair);
    if(!pair.length){root.append(el('div','fg53-featured-empty','Os destaques gratuitos aparecem assim que houver grupos publicados.'));return;}
    pair.forEach((g,index)=>{
      const card=el('article','fg53-featured-card');
      const photo=el('div','fg53-featured-photo');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();photo.append(img)}
      const isRich = g.freeHighlight === 'Mais rico';
      photo.append(el('span','fg53-featured-star',isRich?'★':'⚡'));
      const copy=el('div','fg53-featured-copy');copy.append(el('span','fg53-featured-label',isRich?'★ MAIS RICO':'⚡ MAIS ATIVO HOJE'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-featured-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members)+' membros':'👥 Comunidade ativa'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));
      copy.append(meta,el('p','',String(g.description||'Conheça esta comunidade.').slice(0,120)));
      const link=el('button','fg53-featured-link','Conhecer grupo ↗');link.type='button';link.onclick=()=>openFeatured(g,'ranking');copy.append(link);card.append(photo,copy);root.append(card);
    });
  }
  function renderRecentTop() {
    const root=$('fg53RecentTop'); if(!root)return; const pair=featuredPair();
    const recent=[...publicGroups].filter(g=>!pair.some(x=>String(x.id)===String(g.id))).sort((a,b)=>Date.parse(b.freeBumpAt||b.updatedAt||0)-Date.parse(a.freeBumpAt||a.updatedAt||0)).slice(0,6);
    root.replaceChildren();
    if(!recent.length){root.append(el('div','fg53-recent-empty','Novos grupos publicados aparecerão aqui.'));return;}
    recent.forEach(g=>{
      const card=el('article','fg53-recent-card');const media=el('div','fg53-recent-photo');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();media.append(img)}
      const copy=el('div','fg53-recent-copy');copy.append(el('span','fg53-recent-tag','NOVO NO CATÁLOGO'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-recent-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));copy.append(meta);
      card.append(media,copy);card.addEventListener('click',()=>openFeatured(g));root.append(card);
    });
  }
  function renderTrending() {
    const root = $('fg53Trending'); if (!root) return;
    const pair=featuredPair();
    const freeBump=g=>Date.parse(g.freeBumpUntil||0)>Date.now()?Date.parse(g.freeBumpAt||0):0;
    const sorted = [...publicGroups].filter(g=>!pair.some(x=>String(x.id)===String(g.id))).sort((a,b) => Number(Boolean(b.boostUntil))-Number(Boolean(a.boostUntil)) || Number(freeBump(b)>0)-Number(freeBump(a)>0) || freeBump(b)-freeBump(a) || Number(b.members||0)-Number(a.members||0) || Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)).slice(0, 8);
    root.replaceChildren();
    if (!sorted.length) { root.append(el('div','fg53-trend-card','Mais comunidades chegando em breve.')); return; }
    sorted.forEach((g,index) => {
      const card = el('article', 'fg53-trend-card'); const cover = el('div', 'fg53-trend-cover'); const photo = safeUrl(g.photo);
      if (photo) { const img = document.createElement('img'); img.src = photo; img.alt = ''; img.loading = 'lazy'; img.onerror = () => img.remove(); cover.append(img); }
      cover.append(el('span','fg53-trend-badge',themeIcon(g.category)+' '+(g.category||'Comunidade').toUpperCase()),el('span','fg53-trend-rank','#'+String(index+1).padStart(2,'0')));
      const info=el('div','fg53-trend-info');info.append(el('strong','',g.name||'Comunidade'));const line=el('span','');line.append(el('span','',g.members>0?'👥 '+niceInt(g.members)+' membros':'👥 Comunidade ativa'),el('b','','Ver grupo ↗'));info.append(line);card.append(cover,info);card.addEventListener('click',()=>openFeatured(g,'em-alta'));root.append(card);
    });
  }

  function renderCategories() {
    const root = $('fg53CategoryGrid'); if (!root) return;
    const counts = new Map();
    for (const g of publicGroups) { const cat = g.category || 'Outros'; counts.set(cat, (counts.get(cat) || 0) + 1); }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 8);
    root.replaceChildren();
    for (const [cat, count] of top) {
      const card = el('button', 'fg53-cat-card'); card.type = 'button';
      card.append(el('span', 'fg53-cat-icon', catIcon(cat)));
      const copy = el('span', 'fg53-cat-copy'); copy.append(el('strong', '', cat), el('span', '', count + (count === 1 ? ' comunidade' : ' comunidades')));
      card.append(copy, el('span', 'fg53-cat-arrow', '→'));
      card.addEventListener('click', () => filterCategory(cat));
      root.append(card);
    }
    if (!top.length) {
      const card = el('div', 'fg53-cat-card'); card.append(el('span', 'fg53-cat-icon', '✨'));
      const copy = el('span', 'fg53-cat-copy'); copy.append(el('strong', '', 'Seja o primeiro'), el('span', '', 'Divulgue sua comunidade gratuitamente'));
      card.append(copy); root.append(card);
    }
  }

  function filterCategory(cat) {
    const select = $('category'); if (!select) return;
    if (![...select.options].some(o => o.value === cat)) select.add(new Option(cat, cat));
    select.value = cat;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    $('explorar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function searchDirectory(query) {
    const input = $('search'); if (!input) return;
    input.value = String(query || '').trim();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    $('explorar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function bindDirectory() {
    $('heroSearchForm')?.addEventListener('submit', (e) => { e.preventDefault(); searchDirectory($('heroSearch')?.value || ''); });
    document.querySelectorAll('[data-fg53-cat]').forEach(btn => btn.addEventListener('click', () => filterCategory(btn.dataset.fg53Cat)));
  }

  function resetPreview(clearFields = false) {
    preview = null; lastAnalyzedInvite = '';
    $('fg53Preview')?.classList.add('hidden');
    if ($('fg53PreviewToken')) $('fg53PreviewToken').value = '';
    if ($('fg53PublishNow')) $('fg53PublishNow').value = 'false';
    if (clearFields) { if ($('fg53Rules')) $('fg53Rules').value = ''; }
    setPublishState(false);
    setStep(1);
  }

  function setStep(step) {
    document.querySelectorAll('.fg53-steps span[data-step]').forEach(node => node.classList.toggle('is-active', Number(node.dataset.step) <= step));
  }

  function setPublishState(auto) {
    const btn = $('submitBtn'), box = $('fg53PublishBox'), hidden = $('fg53PublishNow');
    if (hidden) hidden.value = auto ? 'true' : 'false';
    if (btn) { const label = btn.querySelector('span:first-child'); if (label) label.textContent = auto ? 'Publicar grupo agora' : 'Enviar para revisão'; }
    if (box) {
      box.classList.toggle('is-review', !auto);
      const title = box.querySelector('strong'), note = box.querySelector('small');
      if (title) title.textContent = auto ? 'Publicação automática disponível' : 'Revisão humana necessária';
      if (note) note.textContent = auto ? 'A Fabi confirmou a foto e os dados. Seu grupo entra no catálogo assim que você publicar.' : 'Não foi possível confirmar a foto automaticamente. A equipe vai revisar antes de publicar.';
    }
  }

  function renderPreview(data) {
    preview = data;
    const box = $('fg53Preview'); if (!box) return;
    box.classList.remove('hidden');
    const cover = $('fg53PreviewCover');
    if (cover) {
      cover.replaceChildren();
      const photo = String(data.photoData || '');
      if (/^data:image\//i.test(photo)) { const img = document.createElement('img'); img.src = photo; img.alt = 'Foto do grupo'; cover.append(img); }
      else { const ph = el('div', 'fg53-preview-placeholder', data.type === 'channel' ? '📢' : '🖼️'); cover.append(ph); }
      const status = el('span', 'fg53-preview-status' + (data.canAutoPublish ? ' is-auto' : ''), data.canAutoPublish ? '✓ Foto detectada' : 'Sem foto confirmada');
      cover.append(status);
    }
    if ($('fg53PreviewKind')) $('fg53PreviewKind').textContent = data.type === 'channel' ? 'CANAL DO WHATSAPP' : 'GRUPO DO WHATSAPP';
    if ($('fg53PreviewName')) $('fg53PreviewName').textContent = data.name || 'Nome ainda não detectado';
    if ($('fg53PreviewMembers')) $('fg53PreviewMembers').textContent = Number(data.members) > 0 ? '👥 ' + niceInt(data.members) + ' membros' : '👥 Membros não informados';
    if ($('fg53PreviewDesc')) $('fg53PreviewDesc').textContent = data.description || 'A Fabi vai sugerir uma descrição a partir do grupo.';
    if ($('fg53PreviewRules')) $('fg53PreviewRules').textContent = data.rules || 'As regras sugeridas aparecerão aqui.';
    if ($('fg53PreviewNote')) $('fg53PreviewNote').textContent = data.message || 'Revise os dados abaixo antes de publicar.';
    if ($('fg53Name') && data.name) $('fg53Name').value = data.name;
    if ($('fg53Description') && data.description) $('fg53Description').value = data.description;
    if ($('fg53Rules') && data.rules) $('fg53Rules').value = data.rules;
    if (data.category && $('submitCategory')) {
      const select = $('submitCategory');
      if (![...select.options].some(o => o.value === data.category)) select.add(new Option(data.category, data.category));
      select.value = data.category;
    }
    if ($('fg53PreviewToken')) $('fg53PreviewToken').value = data.previewToken || '';
    updateDescriptionCount();
    setPublishState(Boolean(data.canAutoPublish));
    setStep(2);
  }

  async function analyzeInvite(force = false) {
    const input = $('inviteWhatsApp'); if (!input) return;
    const value = input.value.trim();
    const invite = normalizeInvite(value);
    if (!invite) { if (force) toast('Cole um link oficial de grupo ou canal do WhatsApp.', true); return; }
    if (analyzing || (!force && value === lastAnalyzedInvite)) return;
    if ($('submitBtn')?.disabled && !force) return; // duplicado já identificado pelo V51
    analyzing = true; lastAnalyzedInvite = value;
    const btn = $('fg53Analyze');
    if (btn) { btn.classList.add('is-loading'); btn.innerHTML = '<span class="fg53-analyze-icon" aria-hidden="true">◌</span><span>Lendo o grupo…</span>'; }
    toast('A Fabi está lendo a foto e os dados públicos do grupo. Isso pode levar alguns segundos…');
    try {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 28000);
      let response;
      try {
        response = await fetch(API + '/preview', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ invite: value }), signal: controller.signal });
      } finally { clearTimeout(timer); }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Não foi possível analisar o grupo agora.');
      renderPreview(data);
      if (data.canAutoPublish) toast('✓ Foto e dados detectados! Revise a prévia e publique seu grupo.');
      else toast('Dados detectados. Como a foto não foi confirmada, seu grupo será enviado para revisão.');
    } catch (error) {
      resetPreview(false);
      toast(error.name === 'AbortError' ? 'A leitura demorou mais que o esperado. Tente novamente ou envie para revisão.' : error.message, true);
    } finally {
      analyzing = false;
      if (btn) { btn.classList.remove('is-loading'); btn.innerHTML = '<span class="fg53-analyze-icon" aria-hidden="true">✦</span><span>Analisar com a Fabi</span>'; }
    }
  }

  function updateDescriptionCount() {
    const value = String($('fg53Description')?.value || '');
    if ($('fg53DescCount')) $('fg53DescCount').textContent = String(value.length);
    if ($('fg53PreviewName') && $('fg53Name')?.value.trim()) $('fg53PreviewName').textContent = $('fg53Name').value.trim();
    if ($('fg53PreviewDesc') && $('fg53Description')?.value.trim()) $('fg53PreviewDesc').textContent = $('fg53Description').value.trim();
  }

  function setBusy(busy, message) {
    const btn = $('submitBtn'); if (!btn) return;
    btn.disabled = busy;
    const label = btn.querySelector('span:first-child');
    if (label) label.textContent = message || (busy ? 'Publicando…' : (preview?.canAutoPublish ? 'Publicar grupo agora' : 'Enviar para revisão'));
  }

  async function submitGroup(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const form = event.currentTarget;
    const btn = $('submitBtn');
    if (btn?.disabled) return;
    const invite = normalizeInvite($('inviteWhatsApp')?.value || '');
    if (!invite) { toast('Cole um convite válido de grupo ou canal do WhatsApp.', true); return; }
    if (!form.reportValidity()) return;
    const body = Object.fromEntries(new FormData(form));
    delete body.photoManual;
    const photoFile = $('fg53ManualPhoto')?.files?.[0];
    if (invite.type === 'group' && !preview?.canAutoPublish && !photoFile) {
      throw new Error('A foto do grupo é obrigatória. Envie uma imagem para publicar.');
    }
    if (photoFile) {
      if (photoFile.size > 4 * 1024 * 1024) throw new Error('A foto deve ter no máximo 4 MB.');
      body.photoData = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('Não foi possível ler a foto enviada.')); reader.readAsDataURL(photoFile); });
    }
    body.requestFree = invite.type === 'group' && Boolean(form.querySelector('[name=requestFree]')?.checked);
    body.publishNow = invite.type === 'group' && (Boolean(preview?.canAutoPublish) || Boolean(body.photoData));
    const digits = String(body.contact || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (!/^[1-9][1-9](?:9\d{8}|[2-9]\d{7})$/.test(digits)) { toast('Digite um WhatsApp válido com DDD, por exemplo (92) 99999-9999.', true); return; }
    body.contact = '+55' + digits;
    setBusy(true, body.publishNow ? 'Publicando…' : 'Enviando…');
    try {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 25000);
      let response;
      try {
        response = await fetch(API + '/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      } finally { clearTimeout(timer); }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Não foi possível publicar o grupo agora.');
      const name = String($('fg53Name')?.value || body.name || '').trim();
      window.fabiLastSubmission = { kind: invite.type, name, free: body.requestFree, autoPublished: Boolean(data.autoPublished), status: data.status || '', existing: Boolean(data.existing) };
      if (data.existing) { toast(data.message || 'Esta comunidade já está cadastrada.', false, 'modalToast'); setBusy(false); return; }
      toast(data.message || (data.autoPublished ? 'Grupo publicado automaticamente!' : 'Cadastro enviado para análise.'), false, 'modalToast');
      form.reset();
      if ($('fg53ManualPhoto')) $('fg53ManualPhoto').value = '';
      resetPreview(true);
      updateDescriptionCount();
      if (window.FabiGruposPublic?.reload) setTimeout(() => window.FabiGruposPublic.reload().catch(() => {}), 900);
      if (window.FabiGruposPublic?.showToast) window.FabiGruposPublic.showToast(data.autoPublished ? 'Seu grupo já está no catálogo. Que comece a chegar gente!' : 'Recebemos seu grupo. A equipe Fabi vai revisar em breve.');
    } catch (error) {
      toast(error.name === 'AbortError' ? 'O envio demorou mais que o esperado. Tente novamente.' : error.message, true, 'modalToast');
    } finally {
      if (!window.fabiLastSubmission?.autoPublished) setBusy(false);
      else setBusy(false, 'Publicar grupo agora');
    }
  }

  function bindPreview() {
    const input = $('inviteWhatsApp'); if (!input) return;
    const form = $('submitForm');
    form?.addEventListener('submit', submitGroup, true);
    $('fg53Analyze')?.addEventListener('click', () => analyzeInvite(true));
    input.addEventListener('paste', () => setTimeout(() => analyzeInvite(false), 500));
    input.addEventListener('blur', () => { if (normalizeInvite(input.value) && input.value.trim() !== lastAnalyzedInvite) analyzeInvite(false); });
    input.addEventListener('input', () => {
      if (preview && input.value.trim() !== lastAnalyzedInvite) resetPreview(false);
      if (!input.value.trim()) resetPreview(true);
    });
    $('fg53Name')?.addEventListener('input', updateDescriptionCount);
    $('fg53Description')?.addEventListener('input', updateDescriptionCount);
    $('closeModal')?.addEventListener('click', () => setTimeout(() => { if (!$('modal')?.classList.contains('show')) { resetPreview(true); updateDescriptionCount(); } }, 80));
    document.querySelectorAll('[data-modal="submit"]').forEach(btn => btn.addEventListener('click', () => setStep(1)));
    updateDescriptionCount();
  }

  /* ---------- Destaque da Semana (lote /grupos) ---------- */
  async function loadResumoSemana() {
    const section = $('semana-destaque');
    if (!section) return; // marcação ainda não criada no HTML
    section.hidden = false; // a seção nasce oculta; o fallback já é o conteúdo padrão enquanto carrega
    const fields = ['semanaCampeaoNome', 'semanaCampeaoMeta', 'semanaMvpNome', 'semanaMvpMeta', 'semanaPeriodo', 'semanaCampeaoLink'];
    const showFallback = () => {
      const fallback = $('semanaFallback');
      if (fallback) { fallback.hidden = false; fallback.style.display = ''; }
      // Os textos "Aguardando o resultado" SÃO o conteúdo do fallback: não
      // escondê-los (antes, escondia tudo e sobravam só os rótulos em barras
      // finas). Só o link fica oculto, pois sem campeão ele não leva a nada.
      const link = $('semanaCampeaoLink');
      if (link) link.hidden = true;
    };
    const showContent = () => {
      const fallback = $('semanaFallback');
      if (fallback) fallback.hidden = true;
      for (const id of fields) { const node = $(id); if (node) node.hidden = false; }
    };
    try {
      const response = await fetch('/api/fabi-grupos/resumo-semana', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      const campeao = data && data.campeaoAtivos;
      if (!campeao || !campeao.nome) throw new Error('sem campeão');
      const periodo = [data.segundaBR, data.domingoBR].filter(Boolean).join(' a ') || String(data.semana || '');
      const setText = (id, text) => { const node = $(id); if (node) node.textContent = text; };
      setText('semanaCampeaoNome', campeao.nome);
      setText('semanaCampeaoMeta', niceInt(campeao.atividade) + ' interações na semana · ' + periodo);
      setText('semanaPeriodo', periodo);
      if (data.mvp && data.mvp.nome) {
        setText('semanaMvpNome', data.mvp.nome);
        setText('semanaMvpMeta', niceInt(data.mvp.atividade) + ' interações na semana' + (data.mvp.grupoNome ? ' · ' + data.mvp.grupoNome : ''));
      }
      const link = $('semanaCampeaoLink');
      if (link) {
        let href = null;
        if (campeao.grupoId) {
          href = window.FabiGruposPublic?.joinUrl
            ? window.FabiGruposPublic.joinUrl({ id: campeao.grupoId }, 'semana')
            : API + '/r/' + encodeURIComponent(campeao.grupoId) + '?src=semana';
        }
        if (!href) href = safeUrl(campeao.link);
        if (href) link.href = href;
      }
      showContent();
    } catch (_) {
      showFallback();
    }
  }

  function init() {
    bindDirectory(); bindPreview();
    loadResumoSemana();
    const start = () => {
      const groups = window.FabiGruposPublic?.groups;
      if (Array.isArray(groups) && groups.length) updateHero(groups);
      else if (window.FabiGruposPublic) updateHero(groups || []);
      else setTimeout(start, 160);
    };
    start();
    // O V51 carrega os grupos de forma assíncrona; observa a contagem para atualizar os módulos.
    const total = $('totalGroups');
    if (total && 'MutationObserver' in window) {
      let last = '';
      new MutationObserver(() => {
        const value = total.textContent;
        if (value !== last && value && value !== '—') { last = value; const groups = window.FabiGruposPublic?.groups; if (Array.isArray(groups)) updateHero(groups); }
      }).observe(total, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
