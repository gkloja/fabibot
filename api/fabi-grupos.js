'use strict';
const crypto=require('node:crypto');
/** Vercel flat proxy for Fabi Grupos V44. Env optional: FABI_GRUPOS_BACKEND_ORIGIN. Default points to the configured Bronxy host.
 * No credentials embedded in frontend; no arbitrary upstream URLs accepted.
 */
module.exports=async function handler(req,res){
  const originRaw=String(process.env.FABI_GRUPOS_BACKEND_ORIGIN||'http://br2.bronxyshost.com:4009').trim();
  let origin;try{origin=new URL(originRaw);if(!['http:','https:'].includes(origin.protocol)||origin.pathname!=='/'&&origin.pathname!=='')throw Error('invalid');if(origin.protocol==='http:'&&origin.host!=='br2.bronxyshost.com:4009')throw Error('insecure origin not allowed')}catch{return res.status(503).json({error:'Servidor Fabi Grupos não configurado na Vercel. Verifique FABI_GRUPOS_BACKEND_ORIGIN e a conectividade do backend.'})}
  if(origin.host===req.headers.host)return res.status(503).json({error:'A origem do backend não pode apontar para a própria Vercel (loop de proxy).'});
  const method=String(req.method||'GET').toUpperCase();if(!['GET','POST'].includes(method))return res.status(405).json({error:'Método não permitido'});
  const raw=String(req.url||'');const url=new URL(raw,'https://vercel.local');
  // /api/fabi-grupos/:endpoint* is rewritten to this flat serverless function.
  // This avoids creating any new folder inside the public GitHub repository.
  const rewriteValue=url.searchParams.get('endpoint');
  const tail=rewriteValue!==null?'/'+rewriteValue.replace(/^\/+/, ''):url.pathname.replace(/^\/api\/fabi-grupos/,'');
  url.searchParams.delete('endpoint');
  if(!/^\/(?:public|preview|submit|lookup|boost(?:\/pix|\/golds|\/free|\/status\/[a-f0-9]{24})?|r\/[A-Za-z0-9_-]+|mp\/webhook|podium|live-ranking|resumo-semana|top-pessoas|admin(?:\/[A-Za-z0-9_\/-]+)?|meu-perfil|comprar-golds-site|verificar-pagamento\/[A-Za-z0-9_-]+|grupos-usuario-comprar\/[0-9]+|check-user-golds|view\/[a-f0-9]{24}|views|stats\/[a-f0-9]{24}|golds\/wallet\/[A-Za-z0-9@._%-]+|game\/(?:tigrinho|transfer(?:\/preview)?|me)|free-capacity|solicitar-vaga|minha-vaga)$/.test(tail))return res.status(404).json({error:'Rota desconhecida'});
  if(tail==='/boost/pix'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote catálogo v4: /boost/free NÃO passava no regex (404 "Rota
  // desconhecida" confirmado ao vivo antes desta mudança) — o botão ↟
  // do catálogo estava morto no proxy. Liberado junto, só POST, para
  // a aba Grátis do Turbinar continuar existindo de verdade.
  if(tail==='/boost/free'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote catálogo v4: Turbinar com Golds (POST /boost/golds -> bot /api/boost-group).
  if(tail==='/boost/golds'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote lista única (v53): POST /view/<id> conta 1 visualização do grupo
  // (detalhe do catálogo e página /g/). Sem esta linha o POST caía no 404
  // "Rota desconhecida" do whitelist e nenhuma view era contada.
  if(tail.startsWith('/view/')&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote views (2026-12-12): POST /views conta impressões do catálogo em
  // lote ({ids:[...]}, máx. 60 no backend). Só POST, mesmo padrão do /view.
  if(tail==='/views'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote estatísticas do grupo (2026-12-12): GET /stats/<id> alimenta a
  // seção #estatisticas da página /grupos/g/. Só leitura, só GET; o
  // upstream segue o padrão /api/fabi-grupos/stats/<id> no bot.
  if(tail.startsWith('/stats/')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  if(tail.startsWith('/boost/status/')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  // Pódio/rankings existentes no index.html; nenhuma outra origem ou caminho arbitrário.
  if((tail==='/podium'||tail==='/live-ranking'||tail==='/resumo-semana'||tail==='/top-pessoas')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  // Lote Meu Perfil + Golds (v20): só os endpoints que o /grupos chama.
  if(tail==='/meu-perfil'&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  if(tail==='/comprar-golds-site'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  if(tail.startsWith('/verificar-pagamento/')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  if(tail.startsWith('/grupos-usuario-comprar/')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  if(tail==='/check-user-golds'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  if(tail.startsWith('/golds/wallet/')&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  if(tail.startsWith('/game/')&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  // Lote vaga Fabi Free (2026-12-13): capacidade das vagas Free para o
  // /grupos (gancho + celebração/fila). Só leitura, só GET; o upstream é
  // o mesmo /api/fabi-free/capacity que o /conectar já consulta no bot.
  // (Antes o /grupos chamava /api/fabi-free/capacity relativo, sem rota
  // na Vercel — a consulta caía e a vaga nunca era confirmada.)
  if(tail==='/free-capacity'&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  // Integração vaga Fabi Free: solicitar RESERVA a vaga (48h) ou entra na
  // fila no bot — só POST e só logado (token repassado abaixo). Minha-vaga
  // é a consulta da mesma reserva/fila, só GET. Sem estas rotas o site só
  // lia a capacidade e nenhuma reserva/fila era criada ao publicar.
  if(tail==='/solicitar-vaga'&&method!=='POST')return res.status(405).json({error:'Método não permitido'});
  if(tail==='/minha-vaga'&&method!=='GET')return res.status(405).json({error:'Método não permitido'});
  // Caminhos fixos no bot. Os endpoints do jogo vivem em /cliente06/game/*
  // no bot (mesmo caminho que o golds.html antigo usava via worker); o
  // front chama o atalho /game/* pelo proxy.
  const FIXED={
    '/podium':'/api/top3-medalhistas',
    '/live-ranking':'/api/ranking-live',
    '/resumo-semana':'/resumo-semana.json',
    '/top-pessoas':'/api/top-pessoas',
    '/meu-perfil':'/api/grupos/meu-perfil',
    '/boost/golds':'/api/boost-group',
    '/comprar-golds-site':'/comprar-golds-site',
    '/check-user-golds':'/api/check-user-golds',
    '/free-capacity':'/api/fabi-free/capacity',
    '/solicitar-vaga':'/api/fabi-free/solicitar-vaga',
    '/minha-vaga':'/api/fabi-free/minha-vaga',
    '/game/tigrinho':'/cliente06/game/tigrinho',
    '/game/transfer/preview':'/cliente06/game/transfer/preview',
    '/game/transfer':'/cliente06/game/transfer',
    '/game/me':'/cliente06/game/me'
  };
  let fixedRankPath=FIXED[tail]||null;
  if(!fixedRankPath&&tail.startsWith('/verificar-pagamento/'))fixedRankPath='/verificar-pagamento/'+tail.split('/')[2];
  if(!fixedRankPath&&tail.startsWith('/grupos-usuario-comprar/'))fixedRankPath='/grupos-usuario-comprar/'+tail.split('/')[2];
  if(!fixedRankPath&&tail.startsWith('/golds/wallet/')){try{fixedRankPath='/api/golds/wallet/'+decodeURIComponent(tail.slice('/golds/wallet/'.length))}catch{fixedRankPath='/api/golds/wallet/'+tail.slice('/golds/wallet/'.length)}}
  const upstream=new URL((fixedRankPath||'/api/fabi-grupos'+tail)+(fixedRankPath?'':url.search),origin);
  const headers={'accept':'application/json'};
  // O token de grupo só é repassado aos endpoints autenticados do Meu
  // Perfil, do Turbinar com Golds e da vaga Fabi Free; nenhum outro
  // endpoint do lote o recebe. Na vaga, um Authorization: Bearer <token>
  // também é aceito e traduzido para o header que o bot valida
  // (x-fabi-grupo-token); o Authorization só segue nestas duas rotas.
  if(tail==='/meu-perfil'||tail==='/boost/golds'||tail==='/solicitar-vaga'||tail==='/minha-vaga'){
    let t=String(req.headers['x-fabi-grupo-token']||'').slice(0,2048);
    const auth=String(req.headers['authorization']||'').slice(0,2055);
    if(!t&&/^Bearer\s+/i.test(auth))t=auth.replace(/^Bearer\s+/i,'').trim().slice(0,2048);
    if(t)headers['x-fabi-grupo-token']=t;
    if((tail==='/solicitar-vaga'||tail==='/minha-vaga')&&auth)headers['authorization']=auth;
  }
  let body;
  if(method==='POST'&&tail==='/solicitar-vaga'){
    // Whitelist do corpo: só o grupoId opcional (máx. 80, como no bot).
    // Qualquer outro campo do navegador é descartado aqui, não repassado.
    let entrada=req.body;
    if(typeof entrada==='string'){try{entrada=JSON.parse(entrada||'{}')}catch{return res.status(400).json({error:'Corpo inválido'})}}
    const grupoId=entrada&&typeof entrada==='object'?String(entrada.grupoId||'').slice(0,80):'';
    body=JSON.stringify(grupoId?{grupoId}:{});
    headers['content-type']='application/json';
  }else if(method==='POST'){
    body=typeof req.body==='string'?req.body:JSON.stringify(req.body||{});
    if(Buffer.byteLength(body,'utf8')>120000)return res.status(413).json({error:'Conteúdo muito grande'});
    headers['content-type']='application/json';
  }
  // Nunca encaminhar a senha do painel ao backend HTTP em texto puro.
  // A Vercel recebe a senha por HTTPS e envia uma prova HMAC assinada e temporária.
  // A assinatura inclui o corpo para impedir mudanças de ação no caminho.
  if(tail.startsWith('/admin')){
    const key=String(req.headers['x-fabi-admin-key']||'');
    if(!key||key.length>256)return res.status(401).json({error:'Senha administrativa necessária'});
    const ts=String(Date.now()),nonce=crypto.randomBytes(16).toString('hex');
    const digest=crypto.createHash('sha256').update(body||'').digest('hex');
    const canonical=[ts,nonce,method,upstream.pathname+upstream.search,digest].join('\n');
    headers['x-fabi-proof-timestamp']=ts;
    headers['x-fabi-proof-nonce']=nonce;
    headers['x-fabi-proof-signature']=crypto.createHmac('sha256',key).update(canonical).digest('hex');
  }
  const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),18000);
  try{
    const result=await fetch(upstream,{method,headers,body,redirect:'manual',signal:abort.signal});
    res.status(result.status);
    res.setHeader('Cache-Control','no-store');
    if(result.status>=300&&result.status<400){const location=result.headers.get('location');if(location){let dest;try{dest=new URL(location,origin);
      // Lote canal-seguir-502 (2026-12-13): o redirect de seguir canal vai
      // para whatsapp.com/channel/<codigo>, mas a validacao antiga so
      // aceitava chat.whatsapp.com (grupo) e devolvia 502
      // "Redirecionamento invalido" para todo canal do catalogo.
      // Aceita os dois destinos oficiais, com caminho estrito e sem
      // credenciais/porta/query; qualquer outro destino segue recusado.
      const host=dest.hostname.toLowerCase();
      const grupoOk=host==='chat.whatsapp.com'&&/^\/[A-Za-z0-9_-]{12,64}\/?$/.test(dest.pathname);
      const canalOk=(host==='whatsapp.com'||host==='www.whatsapp.com')&&/^\/channel\/[A-Za-z0-9]{12,80}\/?$/.test(dest.pathname);
      if(dest.protocol!=='https:'||dest.username||dest.password||dest.port||dest.search||dest.hash||(!grupoOk&&!canalOk))throw Error('invalid redirect');
      if(canalOk)dest=new URL('https://whatsapp.com'+dest.pathname.replace(/\/$/,''));
     }catch{return res.status(502).json({error:'Redirecionamento inválido'})}res.setHeader('Location',dest.href)}return res.end()}
    const type=result.headers.get('content-type')||'';
    if(!type.includes('application/json'))return res.status(502).json({error:'Backend retornou formato inesperado'});
    const json=await result.json();return res.json(json);
  }catch(error){return res.status(502).json({error:error.name==='AbortError'?'O backend demorou para responder.':'Não foi possível conectar ao servidor Fabi.'})}
  finally{clearTimeout(timer)}
};
