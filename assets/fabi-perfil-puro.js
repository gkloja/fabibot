/* Fabi Grupos — Meu Perfil + Golds: lógica pura (sem DOM).
 * Carregado antes de fabi-grupos-v53.js; expõe window.FabiPerfilPuro no
 * navegador e module.exports no Node (testes em work/testes/).
 * Regras fixas (não inventar outras):
 * - R$ 1,00 = 1.000.000 Golds (taxa já existente no bot).
 * - Transferência: taxa 8%, mínimo 200 Golds, só entre os próprios grupos.
 * - Tigrinho: paytable 🐯18x · 🎰10x · 🃏6x · 🍊4x · 🍀3x · 🍒2x · 🍇1x,
 *   grade 3×3, aposta padrão 100.
 * - fabi_session.golds é snapshot do login: NUNCA é usado como saldo.
 * V2 (modal do perfil): resolução do avatar — fabi_session.avatar
 * (foto do registro, absoluta) primeiro, avatar do /meu-perfil (foto do
 * WhatsApp) depois, inicial só como último fallback — e corte da carteira
 * em 5 grupos + "Ver mais".
 * V4: resolverAvatar passa a consultar fotoPerfil (campo canônico do
 * bot/registro) na sessão e nos dados do /meu-perfil — antes, uma foto
 * guardada só sob fotoPerfil era invisível para o modal do perfil.
 */
'use strict';
(function (root) {
  var GOLDS_POR_REAL = 1000000;
  var GRUPOS_CARTEIRA_VISIVEIS = 5;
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

  // Resolve a foto do perfil para URL absoluta https, ou null.
  // - https absoluta: usa como está (foto do WhatsApp, Dropbox, proxy).
  // - '/flogo.jpg': não é foto da pessoa — descarta.
  // - caminho relativo ('/uploads/...') ou http do bot: só vira URL
  //   usável pelo resolverRelativa (o proxy do bot, https); sem ele,
  //   descarta — o safeUrl do v53 rejeitaria do mesmo jeito.
  function resolverFotoAbsoluta(url, resolverRelativa) {
    var u = String(url || '').trim();
    if (!u || u === '/flogo.jpg' || u === 'flogo.jpg') return null;
    if (/^https:\/\//i.test(u)) return u;
    if (typeof resolverRelativa === 'function') {
      try {
        var r = resolverRelativa(u);
        if (typeof r === 'string' && /^https:\/\//i.test(r.trim())) return r.trim();
      } catch (_) {}
    }
    return null;
  }

  // Ordem de fontes do avatar (v2, v4): foto do registro da Conta Fabi
  // (fabi_session.avatar, vinda do login / de /api/me) primeiro; campo
  // avatar do /meu-perfil (foto do WhatsApp, quase sempre null) depois;
  // null por último — quem chama cai no fallback de inicial.
  // v4: fotoPerfil entra na lista — é o campo canônico da foto no bot
  // (registro.json:fotoPerfil, /alterar-foto salva nele). Uma foto que
  // existe só sob fotoPerfil era invisível para o modal do perfil.
  function resolverAvatar(sessao, dados, resolverRelativa) {
    sessao = sessao || {};
    dados = dados || {};
    var candidatos = [sessao.avatar, sessao.foto, sessao.fotoPerfil, dados.avatar, dados.foto, dados.fotoPerfil];
    for (var i = 0; i < candidatos.length; i++) {
      var r = resolverFotoAbsoluta(candidatos[i], resolverRelativa);
      if (r) return r;
    }
    return null;
  }

  // V3 — sessão única: fabi_session é a fonte da identidade e
  // neconecta_user_session é o espelho. Quando as duas divergem (uma
  // escrita antiga só atualizou uma delas), junta as duas preenchendo
  // na principal o que falta com a secundária — nunca o contrário.
  // '/flogo.jpg' não conta como avatar (não é foto da pessoa).
  function avatarValido(url) {
    var u = String(url || '').trim();
    return Boolean(u) && u !== '/flogo.jpg' && u !== 'flogo.jpg';
  }
  function fundirSessoes(primaria, secundaria) {
    var a = (primaria && typeof primaria === 'object') ? primaria : {};
    var b = (secundaria && typeof secundaria === 'object') ? secundaria : {};
    if (a.logado === false) return null;
    if (a.logado !== true && b.logado === false) return null;
    var campos = ['id', 'nome', 'oneSignalExternalId', 'email', 'numero', 'avatar', 'foto', 'fotoPerfil', 'golds', 'rank', 'provider'];
    var out = {};
    for (var i = 0; i < campos.length; i++) {
      var c = campos[i];
      var va = a[c];
      var vb = b[c];
      if (c === 'avatar' || c === 'foto' || c === 'fotoPerfil') {
        out[c] = avatarValido(va) ? va : (avatarValido(vb) ? vb : null);
      } else {
        out[c] = (va !== undefined && va !== null && va !== '') ? va : vb;
      }
    }
    out.logado = true;
    if (a.at || b.at) out.at = a.at || b.at;
    if (!out.nome && !out.id && !out.numero) return null;
    return out;
  }

  // Carteira: 5 primeiros grupos + "Ver mais (N)" que expande o resto.
  function dividirCarteira(grupos, limite, expandido) {
    var lista = Array.isArray(grupos) ? grupos : [];
    var lim = Math.max(1, Math.floor(Number(limite) || GRUPOS_CARTEIRA_VISIVEIS));
    var visiveis = expandido ? lista.slice() : lista.slice(0, lim);
    var restantes = lista.length - visiveis.length;
    return { visiveis: visiveis, restantes: restantes, mostrarVerMais: restantes > 0 };
  }

  // Texto compacto do chip do cabeçalho: Golds totais + colocação do dia
  // (ou geral, se não estiver no Top 10 do dia).
  function textoChipPerfil(p) {
    if (!p || typeof p !== 'object') return null;
    var partes = ['💎 ' + formatarGolds(p.goldsTotal)];
    var pos = posicaoOuNull(p.posicaoDia) || posicaoOuNull(p.posicaoGeral);
    if (pos) partes.push('#' + pos);
    return partes.join(' · ');
  }

  // Normaliza a resposta do endpoint novo (/api/grupos/meu-perfil) ou do
  // fallback (wallet + check-user-golds + Top 10 por nome). Posição é
  // número ou null — nunca inventada.
  function normalizarPerfil(data, sessao, resolverRelativa) {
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
      avatar: resolverAvatar(sessao, data, resolverRelativa),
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
    GRUPOS_CARTEIRA_VISIVEIS: GRUPOS_CARTEIRA_VISIVEIS,
    resolverFotoAbsoluta: resolverFotoAbsoluta,
    resolverAvatar: resolverAvatar,
    avatarValido: avatarValido,
    fundirSessoes: fundirSessoes,
    dividirCarteira: dividirCarteira,
    textoChipPerfil: textoChipPerfil,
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
