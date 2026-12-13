/* Fabi Vaga Free — lógica pura (sem DOM, sem rede), testável em Node.
   Usada pelo /grupos para:
   1) decidir se o anúncio de avisos (push) aparece: dispensado volta só
      depois de 7 dias (timestamp em localStorage); quem já ativou
      notificações ou negou a permissão não vê;
   2) interpretar o estado das vagas da Fabi Free vindo do bot
      (resposta do cadastro e/ou GET de capacidade), sem prometer vaga
      quando a resposta não confirma.
   Contrato do bot (integração 2026-12-13, RELATORIO-BOT.md):
   - POST /api/fabi-grupos/solicitar-vaga (proxy do site para
     /api/fabi-free/solicitar-vaga no bot; login, token do /grupos;
     body {grupoId?}) RESERVA a vaga por 48h ou entra na fila:
     200 {success, vaga, reservaExpiraEm?, posicaoFila?, totalFila?,
          pausado?, jaTinha?, jaTemSessaoFree?, titulo, mensagem,
          linkConectar, linkVideo, proximosPassos[],
          freeSlot:{status:'granted'|'waitlist'|'paused', position?,
                    connectUrl?}};
     401 {precisaLogin:true} sem login (nenhuma reserva criada);
     503 {code:'VAGA_FREE_DESLIGADO'} com o fluxo desligado.
     GET /api/fabi-grupos/minha-vaga devolve o mesmo formato sem criar
     nada (+ {semSolicitacao:true} se nunca pediu).
   - GET /api/fabi-grupos/free-capacity (proxy para
     /api/fabi-free/capacity) devolve {available, paused, remaining,
     limit, used, reservadas?, fila?, vagasReservaveis?} — é só PRÉVIA:
     capacidade disponível NÃO é reserva nem garantia de vaga.
   Sem resposta confiável, o estado é 'unknown' e a interface é honesta:
   nunca celebra sem a confirmação do solicitar-vaga. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FabiVagaFree = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var PUSH_DISPENSA_MS = 7 * 24 * 60 * 60 * 1000;
  var PUSH_DISMISSED_AT_KEY = 'fabi_grupos_push_dismissed_at';
  var PUSH_DISMISSED_LEGACY_KEY = 'fabi_grupos_push_dismissed';
  var PUSH_ATIVO_KEY = 'fabi_grupos_push_ativo';

  /* entrada: {agora, dispensadoEm (ms|0), dispensadoLegado (bool),
               ativado (bool), permissao ('granted'|'denied'|'default'|''),
               optedIn (bool)}
     saída: {mostrar, motivo, registrarDispensaLegada}
     registrarDispensaLegada=true quando só existe a dispensa antiga sem
     timestamp: a interface grava o timestamp agora (começa a contar os
     7 dias) e mantém o anúncio oculto, em vez de reaparecer de surpresa
     para quem já tinha dispensado. */
  function decidirAnuncioPush(entrada) {
    var e = entrada || {};
    var agora = Number(e.agora) || Date.now();
    if (e.ativado || e.optedIn || e.permissao === 'granted') {
      return { mostrar: false, motivo: 'ja-ativado', registrarDispensaLegada: false };
    }
    if (e.permissao === 'denied') {
      return { mostrar: false, motivo: 'permissao-negada', registrarDispensaLegada: false };
    }
    var dispensadoEm = Number(e.dispensadoEm) || 0;
    if (dispensadoEm > 0) {
      if (agora - dispensadoEm < PUSH_DISPENSA_MS) {
        return { mostrar: false, motivo: 'dispensado-recente', registrarDispensaLegada: false };
      }
      return { mostrar: true, motivo: 'dispensa-expirada', registrarDispensaLegada: false };
    }
    if (e.dispensadoLegado) {
      return { mostrar: false, motivo: 'dispensado-legado', registrarDispensaLegada: true };
    }
    return { mostrar: true, motivo: 'nunca-dispensado', registrarDispensaLegada: false };
  }

  function numeroOuNull(v) {
    var n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  /* Normaliza qualquer resposta do bot para um estado único:
     {estado, restantes, posicao, totalFila, garantida, reservaExpiraEm,
      jaTinha}
     - 'granted'       : vaga RESERVADA para esta conta (solicitar-vaga).
     - 'available'     : há vaga agora (só prévia de capacidade, sem
                         reserva — nunca tratar como garantia).
     - 'waitlist'      : sem vaga agora; entrou na fila (posição real).
     - 'paused'        : conexões Free pausadas (pode já estar na fila).
     - 'precisa-login' : 401/precisaLogin — nada foi reservado.
     - 'desligado'     : 503/VAGA_FREE_DESLIGADO — nada foi reservado.
     - 'ja-tem-free'   : a conta já tem sessão Free (1 por conta).
     - 'sem-solicitacao': minha-vaga de quem nunca pediu.
     - 'unknown'       : sem resposta confiável — nunca celebrar.
     httpStatus é opcional (status da resposta do solicitar/minha-vaga). */
  function interpretarVaga(fonte, httpStatus) {
    var d = (fonte && typeof fonte === 'object') ? fonte : {};
    var slot = (d.freeSlot && typeof d.freeSlot === 'object') ? d.freeSlot
      : (d.vagaFree && typeof d.vagaFree === 'object') ? d.vagaFree
      : null;
    var base = slot || d;
    var statusHttp = Number(httpStatus) || 0;
    // vagasReservaveis (capacidade líquida das reservas) manda na prévia:
    // available=true com tudo reservado para a fila não é vaga nova.
    var restantes = numeroOuNull(d.vagasReservaveis != null ? d.vagasReservaveis
      : (base.remaining != null ? base.remaining : d.remaining));
    var posicao = numeroOuNull(d.posicaoFila != null ? d.posicaoFila
      : (base.position != null ? base.position
        : (base.posicao != null ? base.posicao : d.position)));
    var totalFila = numeroOuNull(d.totalFila);
    var reservaExpiraEm = (typeof d.reservaExpiraEm === 'string' && d.reservaExpiraEm)
      ? d.reservaExpiraEm : null;
    var comum = { restantes: restantes, posicao: posicao, totalFila: totalFila,
      reservaExpiraEm: reservaExpiraEm, jaTinha: d.jaTinha === true };
    function estado(nome, garantida, ajustes) {
      var out = { estado: nome, garantida: garantida };
      for (var k in comum) out[k] = comum[k];
      if (ajustes) for (var a in ajustes) out[a] = ajustes[a];
      return out;
    }
    var status = String(base.status || '').toLowerCase();

    if (d.precisaLogin === true || statusHttp === 401) {
      return estado('precisa-login', false, { restantes: null, posicao: null });
    }
    if (d.code === 'VAGA_FREE_DESLIGADO' || statusHttp === 503) {
      return estado('desligado', false, { restantes: null, posicao: null });
    }
    if (d.jaTemSessaoFree === true) {
      return estado('ja-tem-free', false, { posicao: null });
    }
    if (d.semSolicitacao === true) {
      return estado('sem-solicitacao', false, { posicao: null });
    }
    if (d.vaga === true || status === 'granted' || status === 'garantida' || base.granted === true) {
      // Só celebra com success explícito ou freeSlot granted: um vaga:true
      // solto numa resposta de erro não é reserva confirmada.
      if (d.success === false) return estado('unknown', false, { restantes: null, posicao: null });
      return estado('granted', true, { posicao: null });
    }
    if (status === 'paused' || status === 'pausado' || d.pausado === true
        || base.paused === true || d.paused === true) {
      return estado('paused', false, {});
    }
    if (d.vaga === false && d.success === true) {
      return estado('waitlist', false, { restantes: 0 });
    }
    if (status === 'waitlist' || status === 'fila' || base.waitlist === true) {
      return estado('waitlist', false, { restantes: 0 });
    }
    if (status === 'available' || status === 'disponivel' || base.available === true || d.available === true) {
      if (restantes === 0) {
        return estado('waitlist', false, { restantes: 0 });
      }
      return estado('available', false, { posicao: null });
    }
    if (base.available === false || d.available === false) {
      return estado('waitlist', false, { restantes: 0 });
    }
    return estado('unknown', false, { restantes: null, posicao: null });
  }

  /* Atalho para a resposta do solicitar-vaga/minha-vaga: o status HTTP
     decide 401/503 mesmo se o corpo vier vazio ou inesperado. */
  function interpretarRespostaVaga(httpStatus, dados) {
    return interpretarVaga(dados, httpStatus);
  }

  /* Prazo da reserva em texto amigável, ex.:
     "Sua vaga fica reservada até 15/12 às 12:00 (cerca de 2 dias) —
     conecte dentro do prazo para não perder a vaga."
     Retorna null sem data válida ou já expirada (nunca promete prazo
     vencido). agora é opcional (ms), para teste. */
  function textoPrazoReserva(reservaExpiraEm, agora) {
    var fim = Date.parse(reservaExpiraEm || '');
    if (!Number.isFinite(fim)) return null;
    var ref = Number(agora) || Date.now();
    var faltaMs = fim - ref;
    if (faltaMs <= 0) return null;
    var d = new Date(fim);
    var dd = ('0' + d.getDate()).slice(-2);
    var mm = ('0' + (d.getMonth() + 1)).slice(-2);
    var hh = ('0' + d.getHours()).slice(-2);
    var mi = ('0' + d.getMinutes()).slice(-2);
    var horas = faltaMs / (60 * 60 * 1000);
    var relativo;
    if (horas >= 36) relativo = 'cerca de ' + Math.round(horas / 24) + ' dias';
    else if (horas >= 1.5) relativo = 'cerca de ' + Math.round(horas) + ' horas';
    else if (horas >= 1) relativo = 'cerca de 1 hora';
    else relativo = 'menos de 1 hora';
    return 'Sua vaga fica reservada até ' + dd + '/' + mm + ' às ' + hh + ':' + mi
      + ' (' + relativo + ') — conecte dentro do prazo para não perder a vaga.';
  }

  /* Texto curto e honesto da vaga para o gancho do catálogo.
     Retorna null quando não há dado confiável (não inventa escassez). */
  function textoVagaCatalogo(vaga) {
    if (!vaga) return null;
    if (vaga.estado === 'available' || vaga.estado === 'granted') {
      if (vaga.restantes === 1) return '🟢 Resta 1 vaga Free agora';
      if (vaga.restantes > 1) return '🟢 ' + vaga.restantes + ' vagas Free agora';
      return '🟢 Há vaga Free agora';
    }
    if (vaga.estado === 'waitlist') return '🟠 Vagas Free esgotadas — entre na fila';
    if (vaga.estado === 'paused') return '⏸️ Conexões Free pausadas no momento';
    return null;
  }

  return {
    PUSH_DISPENSA_MS: PUSH_DISPENSA_MS,
    PUSH_DISMISSED_AT_KEY: PUSH_DISMISSED_AT_KEY,
    PUSH_DISMISSED_LEGACY_KEY: PUSH_DISMISSED_LEGACY_KEY,
    PUSH_ATIVO_KEY: PUSH_ATIVO_KEY,
    decidirAnuncioPush: decidirAnuncioPush,
    interpretarVaga: interpretarVaga,
    interpretarRespostaVaga: interpretarRespostaVaga,
    textoPrazoReserva: textoPrazoReserva,
    textoVagaCatalogo: textoVagaCatalogo
  };
});
