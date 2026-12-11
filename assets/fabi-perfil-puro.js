/* Fabi Grupos — Meu Perfil + Golds: lógica pura (sem DOM).
 * Carregado antes de fabi-grupos-v53.js; expõe window.FabiPerfilPuro no
 * navegador e module.exports no Node (testes em work/testes/).
 * Regras fixas (não inventar outras):
 * - R$ 1,00 = 1.000.000 Golds (taxa já existente no bot).
 * - Transferência: taxa 8%, mínimo 200 Golds, só entre os próprios grupos.
 * - Tigrinho: paytable 🐯18x · 🎰10x · 🃏6x · 🍊4x · 🍀3x · 🍒2x · 🍇1x,
 *   grade 3×3, aposta padrão 100.
 * - fabi_session.golds é snapshot do login: NUNCA é usado como saldo.
 */
'use strict';
(function (root) {
  var GOLDS_POR_REAL = 1000000;
  var PACOTES_MILHOES = [1, 2, 5, 10, 20, 50];
  var TAXA_TRANSFERENCIA_PCT = 8;
  var TRANSFERENCIA_MINIMA = 200;
  var APOSTA_PADRAO = 100;
  var TIGRINHO_SIMBOLOS = ['🎰', '🍒', '🍊', '🃏', '🐯', '🍀', '🍇'];
  var TIGRINHO_PAYTABLE = { '🐯': 18, '🎰': 10, '🃏': 6, '🍊': 4, '🍀': 3, '🍒': 2, '🍇': 1 };

  function numeroOuNull(v) {
    var n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function inteiroOuNull(v) {
    var n = Number(v);
    return Number.isFinite(n) && Math.floor(n) === n ? n : null;
  }
  function posicaoOuNull(v) {
    var n = inteiroOuNull(v);
    return n !== null && n >= 1 ? n : null;
  }
  function formatarGolds(n) {
    return Number(n || 0).toLocaleString('pt-BR');
  }
  function normalizarNome(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  }
  function precoPacote(milhoes) {
    // R$ 1,00 = 1.000.000 Golds. O pacote é vendido em milhões de Golds.
    return Number(milhoes || 0);
  }
  function pacotes() {
    return PACOTES_MILHOES.map(function (m) {
      return { milhoes: m, golds: m * GOLDS_POR_REAL, precoReais: precoPacote(m) };
    });
  }

  // Total da carteira pública (/api/golds/wallet/:userId). O formato exato
  // de publicPayload vive no bot (lib ausente localmente), por isso aceita
  // os campos prováveis e, em último caso, soma os grupos devolvidos.
  function extrairTotalWallet(data) {
    if (!data || typeof data !== 'object') return null;
    var campos = ['goldsTotal', 'total', 'totalGolds', 'golds', 'balance', 'saldo'];
    for (var i = 0; i < campos.length; i++) {
      var v = numeroOuNull(data[campos[i]]);
      if (v !== null) return v;
    }
    var lista = Array.isArray(data.grupos) ? data.grupos : Array.isArray(data.porGrupo) ? data.porGrupo : null;
    if (lista) {
      return lista.reduce(function (acc, g) {
        return acc + (numeroOuNull(g && (g.golds !== undefined ? g.golds : g.saldo)) || 0);
      }, 0);
    }
    return null;
  }

  // Normaliza a resposta do endpoint novo (/api/grupos/meu-perfil) ou do
  // fallback (wallet + check-user-golds + Top 10 por nome). Posição é
  // número ou null — nunca inventada.
  function normalizarPerfil(data, sessao) {
    data = data || {};
    sessao = sessao || {};
    var gruposBrutos = Array.isArray(data.grupos) ? data.grupos
      : Array.isArray(data.porGrupo) ? data.porGrupo : [];
    var grupos = gruposBrutos.filter(Boolean).map(function (g) {
      return {
        grupoId: String(g.grupoId || g.grupo || g.id || ''),
        nome: String(g.nome || g.name || g.grupoNome || '').trim() || null,
        golds: numeroOuNull(g.golds !== undefined ? g.golds : g.saldo) || 0
      };
    }).filter(function (g) { return g.grupoId; });
    var somaGrupos = grupos.reduce(function (acc, g) { return acc + g.golds; }, 0);
    var total = numeroOuNull(data.goldsTotal !== undefined ? data.goldsTotal : data.total);
    if (total === null) total = somaGrupos;
    return {
      ok: true,
      nome: String(data.nome || data.name || sessao.nome || sessao.id || '').trim() || 'Você',
      numero: String(data.numero || data.phoneNumber || sessao.numero || '').replace(/\D/g, ''),
      avatar: String(data.avatar || data.foto || sessao.avatar || sessao.foto || '').trim() || null,
      goldsTotal: total,
      grupos: grupos,
      posicaoDia: posicaoOuNull(data.posicaoDia),
      posicaoGeral: posicaoOuNull(data.posicaoGeral)
    };
  }

  // Fallback de posição: o /api/top-pessoas não devolve telefone — a única
  // junção disponível é o nome. Devolve a posição ou null (fora do Top 10).
  function posicaoTop10PorNome(nome, pessoas) {
    if (!nome || !Array.isArray(pessoas)) return null;
    var alvo = normalizarNome(nome);
    if (!alvo) return null;
    for (var i = 0; i < pessoas.length; i++) {
      var p = pessoas[i] || {};
      if (normalizarNome(p.nome) === alvo) return posicaoOuNull(p.posicao);
    }
    return null;
  }
  function textoPosicaoDia(posicaoDia) {
    return posicaoDia ? 'Top 10 do dia · #' + posicaoDia : 'fora do Top 10 do dia';
  }
  function textoPosicaoGeral(posicaoGeral) {
    return posicaoGeral ? '#' + posicaoGeral + ' no geral' : 'posição geral indisponível';
  }

  // Prévia da transferência (estimativa no cliente; o valor final é o do
  // servidor em /game/transfer/preview). Taxa arredondada para baixo.
  function previaTransferencia(amount) {
    var bruto = Math.max(0, Math.floor(Number(amount) || 0));
    var taxa = Math.floor(bruto * TAXA_TRANSFERENCIA_PCT / 100);
    return { bruto: bruto, taxa: taxa, liquido: bruto - taxa, feePct: TAXA_TRANSFERENCIA_PCT };
  }
  function validarTransferencia(op) {
    op = op || {};
    if (!op.from || !op.to) return 'Escolha o grupo de origem e o de destino.';
    if (String(op.from) === String(op.to)) return 'Origem e destino precisam ser grupos diferentes.';
    var amount = Math.floor(Number(op.amount) || 0);
    if (amount < TRANSFERENCIA_MINIMA) return 'Mínimo de 200 Golds por remessa.';
    if (op.saldoOrigem !== undefined && op.saldoOrigem !== null && amount > Number(op.saldoOrigem)) {
      return 'Valor maior que o saldo do grupo de origem.';
    }
    return null;
  }

  function clampBet(bet, golds) {
    var saldo = Math.max(0, Math.floor(Number(golds) || 0));
    var v = Math.floor(Number(bet) || 0);
    if (!v || v < 1) v = APOSTA_PADRAO;
    if (saldo > 0 && v > saldo) v = Math.max(1, saldo);
    return v;
  }

  // Junta listas de grupos (meu-perfil, grupos-usuario-comprar,
  // meus-grupos) por grupoId, sem duplicar; prefere nome e saldo conhecidos.
  function juntarGrupos() {
    var mapa = new Map();
    for (var i = 0; i < arguments.length; i++) {
      var lista = arguments[i];
      if (!Array.isArray(lista)) continue;
      for (var j = 0; j < lista.length; j++) {
        var g = lista[j] || {};
        var id = String(g.grupoId || g.grupo || g.id || '').trim();
        if (!id) continue;
        var atual = mapa.get(id) || { grupoId: id, nome: null, golds: null };
        var nome = String(g.nome || g.name || g.grupoNome || '').trim();
        if (nome) atual.nome = nome;
        var golds = numeroOuNull(g.golds !== undefined ? g.golds : g.goldsAtuais);
        if (golds !== null) atual.golds = golds;
        mapa.set(id, atual);
      }
    }
    return Array.from(mapa.values());
  }

  // Resolve um grupo (JID do ledger ou id do catálogo) para o catálogo
  // público, para linkar "ver grupo". Sem correspondência, devolve null
  // (o nome é exibido sem link — nunca um link inventado).
  function resolverLinkCatalogo(grupoId, gruposCatalogo) {
    if (!grupoId || !Array.isArray(gruposCatalogo)) return null;
    var id = String(grupoId).trim();
    for (var i = 0; i < gruposCatalogo.length; i++) {
      var g = gruposCatalogo[i] || {};
      if (String(g.id || '') === id || String(g.groupId || '') === id) return g;
    }
    return null;
  }

  var api = {
    GOLDS_POR_REAL: GOLDS_POR_REAL,
    PACOTES_MILHOES: PACOTES_MILHOES,
    TAXA_TRANSFERENCIA_PCT: TAXA_TRANSFERENCIA_PCT,
    TRANSFERENCIA_MINIMA: TRANSFERENCIA_MINIMA,
    APOSTA_PADRAO: APOSTA_PADRAO,
    TIGRINHO_SIMBOLOS: TIGRINHO_SIMBOLOS,
    TIGRINHO_PAYTABLE: TIGRINHO_PAYTABLE,
    formatarGolds: formatarGolds,
    normalizarNome: normalizarNome,
    precoPacote: precoPacote,
    pacotes: pacotes,
    extrairTotalWallet: extrairTotalWallet,
    normalizarPerfil: normalizarPerfil,
    posicaoTop10PorNome: posicaoTop10PorNome,
    textoPosicaoDia: textoPosicaoDia,
    textoPosicaoGeral: textoPosicaoGeral,
    previaTransferencia: previaTransferencia,
    validarTransferencia: validarTransferencia,
    clampBet: clampBet,
    juntarGrupos: juntarGrupos,
    resolverLinkCatalogo: resolverLinkCatalogo
  };
  root.FabiPerfilPuro = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
