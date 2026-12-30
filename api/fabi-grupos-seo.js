'use strict';
/** Fabi Grupos V49 — páginas públicas indexáveis + categorias + sitemap dinâmico.
 * Sem acesso ao banco privado, sem expor convites ou contatos.
 * Os registros são obtidos da rota /public, que só retorna grupos publicados/autorizados.
 */
const BASE='https://www.fabibot.com.br';
const CATALOG='/grupos';
const PATH='/grupos/g/';
const CATEGORY='/grupos/categoria/';
const API='/api/fabi-grupos';
const timeoutMs=12000;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=(s,n=280)=>String(s||'').replace(/[\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
// Lote SEO 2026-12-30: descricao publica sem codigo vazado nem convite cru.
const limparDescricao=s=>String(s||'').replace(/class="[^"]*">/g,'').replace(/https?:\/\/(chat\.whatsapp\.com|whatsapp\.com\/channel)\/\S+/g,'');
function slug(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,65).replace(/-+$/,'')||'grupo'}
function groupPath(g){return PATH+slug(g.name)+'--'+g.id}
function catPath(cat){return CATEGORY+slug(cat)}
const validId=s=>/^[a-f0-9]{24}$/.test(String(s||''));
const validJidDigits=s=>/^\d{15,24}$/.test(String(s||''));
const groupJidDigits=g=>String(g.groupJid||'').replace(/\D/g,'');
// Lote v53: o /g/ aceita os dois formatos de sufixo — id de catálogo
// (24-hex, o canônico) e dígitos do JID do grupo (os cards SSR antigos
// usam os dígitos). O JID só resolve quando o /public expuser groupJid.

// AdSense/qualidade: pagina de grupo so indexavel com conteudo real.
// Adulto/teste/desativado/sem descricao real = noindex + fora do sitemap
// (pagina continua acessivel; grupos bons mantem SEO intacto).
const ADULT_RE=/(bokep|swing|cuckold|troca de casais|menage|bacanal|voyeur|exibicionist|porn|nudes?|sexo|erotic|\+18|🔞)/i;
const THIN_NAME_RE=/^(grupo|teste|test|desativado|a|e|s|3|062|grupo novo)$/i;
function grupoAdulto(g){return g.adulto===true||g.adult===true||ADULT_RE.test(String(g.name||'')+' '+String(g.description||''))}
function grupoIndexavel(g){
  if(!g||grupoAdulto(g))return false;
  const nome=short(g.name,90),desc=short(g.description,2000);
  if(nome.length<4||THIN_NAME_RE.test(nome)||/(teste|testar|testes|desativado|\btest\b)/i.test(nome))return false;
  if(desc.length<80)return false;
  if(/^conhe[çc]a esta comunidade/i.test(desc))return false;
  if(/é uma comunidade de .* feita para quem procura/i.test(desc)&&desc.length<220)return false;
  return true;
}
function parseGroupRef(raw){const m=String(raw||'').match(/^(.{1,75})--([a-f0-9]{24}|\d{15,24})$/);if(!m)return null;return {slug:m[1],ref:m[2],kind:validId(m[2])?'id':'jid'}}
const validDate=d=>{const n=Date.parse(d||'');return Number.isFinite(n)?new Date(n).toISOString().slice(0,10):null};
// Aceita somente fotos do WhatsApp ou a rota pública própria de fotos do Fabi Grupos.
// URLs relativas são convertidas em absolutas para HTML, Open Graph e compartilhamento.
const validImg=u=>{
 try{
  if(typeof u!=='string'||!u.trim())return null;
  const raw=u.trim();
  const x=new URL(raw,BASE);
  if(x.protocol!=='https:'||x.username||x.password)return null;
  if(x.origin===BASE){
   if(x.pathname!=='/api/fabi-grupos-photo')return null;
   const name=x.searchParams.get('name');
   if(!name||!/^([a-zA-Z0-9_-]{1,120})\.(?:webp|png|jpg)$/.test(name))return null;
   return BASE+'/api/fabi-grupos-photo?name='+encodeURIComponent(name);
  }
  if(/(^|\.)whatsapp\.net$/i.test(x.hostname)){
   // URL assinada do pps vencida (oe= epoch hex no passado) nao entra:
   // a pagina mostra as iniciais em vez de imagem morta/quebrada.
   const oe=String(x.searchParams.get('oe')||'').trim();
   if(/^[0-9a-fA-F]+$/.test(oe)&&parseInt(oe,16)*1000<=Date.now())return null;
   return x.href;
  }
  return null;
 }catch{return null}
};
const jsonLd=v=>JSON.stringify(v).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
// Lote SEO /grupos: guias editoriais por categoria. Chave = slug da categoria.
// Cada guia tem título H2 e 2 parágrafos (o que são os grupos + como entrar;
// como escolher um bom grupo + cuidados). Textos originais do site — nunca
// atribuem descrições a grupos específicos.
const CATEGORY_GUIDES={
 'geral':{title:'Guia: grupos de Geral no WhatsApp',paragraphs:[
  'Os grupos de Geral são os mais variados do diretório: conversas do dia a dia, humor e assuntos que não cabem em uma só categoria. Para entrar, toque em “Entrar no grupo” no card da comunidade e confirme no WhatsApp.',
  'Antes de escolher, leia a descrição e as regras e repare se o grupo tem foto e movimento recente — grupos parados costumam ter pouca conversa. Nunca compartilhe endereço, documentos ou senhas com desconhecidos e saia sem culpa de qualquer grupo que não respeite você.']},
 'tecnologia':{title:'Guia: grupos de Tecnologia no WhatsApp',paragraphs:[
  'Nos grupos de Tecnologia você acompanha novidades sobre celulares, computadores e inteligência artificial e tira dúvidas do dia a dia. Para participar, toque em “Entrar no grupo” e confirme no WhatsApp.',
  'Prefira grupos com descrição clara, administradores presentes e regras contra spam — um bom sinal é ver membros respondendo dúvidas com paciência. Desconfie de links que prometem dinheiro fácil ou cursos milagrosos e nunca instale aplicativos indicados por desconhecidos.']},
 'relacionamentos':{title:'Guia: grupos de Relacionamentos no WhatsApp',paragraphs:[
  'Os grupos de Relacionamentos reúnem pessoas em busca de conversa, paquera e novos vínculos, com espaço para apresentações e troca de interesses. Para entrar, toque em “Entrar no grupo” e confirme no WhatsApp — e leia as regras antes da primeira mensagem.',
  'Escolha grupos com moderação ativa, foto e descrição que deixem claro o propósito da comunidade, e observe como os membros se tratam. Nunca envie fotos íntimas, dados pessoais ou dinheiro para alguém que você acabou de conhecer, e denuncie aos administradores qualquer abordagem desrespeitosa.']},
 'noticias':{title:'Guia: grupos de Notícias no WhatsApp',paragraphs:[
  'Nos grupos de Notícias chegam os principais acontecimentos do Brasil e do mundo, com links, vídeos e comentários de quem acompanha tudo em tempo real. Toque em “Entrar no grupo” e confirme no WhatsApp para receber as atualizações.',
  'Dê preferência a grupos que citam a fonte das informações e têm administradores que removem boatos. Antes de repassar qualquer notícia, confira em um veículo confiável — a desinformação se espalha rápido em grupos grandes.']},
 'negocios':{title:'Guia: grupos de Negócios no WhatsApp',paragraphs:[
  'Os grupos de Negócios conectam empreendedores, vendedores e profissionais em busca de parcerias, clientes e oportunidades. Para participar, toque em “Entrar no grupo” e confirme no WhatsApp, apresentando-se com o que você faz.',
  'Bons grupos têm regras claras sobre divulgação, horários para ofertas e moderação contra spam. Nunca pague antecipado por um produto ou serviço sem referências e desconfie de promessas de lucro garantido.']},
 'musica':{title:'Guia: grupos de Música no WhatsApp',paragraphs:[
  'Nos grupos de Música, fãs compartilham lançamentos, shows, playlists e indicações de artistas de todos os estilos. Toque em “Entrar no grupo” e confirme no WhatsApp para trocar recomendações com quem tem o mesmo gosto.',
  'Escolha grupos cuja descrição deixe claro o estilo musical e que tenham regras sobre divulgação. Respeite os direitos autorais: evite compartilhar músicas piratas e links de download ilegal.']},
 'educacao':{title:'Guia: grupos de Educação no WhatsApp',paragraphs:[
  'Os grupos de Educação reúnem estudantes, professores e concurseiros para trocar materiais, tirar dúvidas e organizar os estudos. Para entrar, toque em “Entrar no grupo” e confirme no WhatsApp.',
  'Prefira grupos com materiais organizados, administradores ativos e regras contra divulgação fora do tema. Desconfie de quem vende “gabaritos garantidos” ou cobra por materiais gratuitos disponíveis na internet.']},
 'automotivo':{title:'Guia: grupos de Automotivo no WhatsApp',paragraphs:[
  'Nos grupos de Automotivo, apaixonados por carros e motos trocam dicas de manutenção, peças, encontros e novidades do setor. Toque em “Entrar no grupo” e confirme no WhatsApp para participar.',
  'Bons grupos têm foto, descrição com o foco da comunidade e membros que respondem dúvidas com experiência própria. Nunca faça pagamentos por peças ou serviços sem verificar o vendedor e desconfie de ofertas muito abaixo do preço de mercado.']},
 'compra-e-venda':{title:'Guia: grupos de Compra e Venda no WhatsApp',paragraphs:[
  'Nos grupos de Compra e Venda você anuncia produtos, encontra ofertas perto de você e negocia direto com o vendedor. Para entrar, toque em “Entrar no grupo” no card da comunidade e confirme no WhatsApp.',
  'Antes de fechar negócio, peça fotos reais do produto, confira o perfil do vendedor e prefira encontros em locais públicos. Nunca pague antecipado para desconhecidos e desconfie de preços bons demais para ser verdade.']},
 'outros':{title:'Guia: outros grupos no WhatsApp',paragraphs:[
  'A categoria Outros reúne comunidades que não se encaixam nas demais — de hobbies específicos a conversas de bairro. Toque em “Entrar no grupo” e confirme no WhatsApp para conhecer cada uma.',
  'Como os temas variam muito, leia a descrição de cada grupo com atenção antes de entrar. Vale a mesma regra de sempre: não compartilhe dados pessoais e saia de grupos que não respeitem as próprias regras.']},
 'esportes':{title:'Guia: grupos de Esportes no WhatsApp',paragraphs:[
  'Nos grupos de Esportes, torcedores comentam jogos, resultados, contratações e tudo sobre o seu time. Toque em “Entrar no grupo” e confirme no WhatsApp para entrar na torcida.',
  'Escolha grupos com moderação que contenha provocações e evite brigas entre torcidas. Respeite rivais e denuncie ofensas aos administradores.']},
 'culinaria':{title:'Guia: grupos de Culinária no WhatsApp',paragraphs:[
  'Nos grupos de Culinária, cozinheiros amadores e profissionais compartilham receitas, dicas de preparo e fotos dos pratos. Toque em “Entrar no grupo” e confirme no WhatsApp para trocar receitas.',
  'Prefira grupos com receitas bem descritas e membros que respondem dúvidas. Cuidado com links de “cursos milagrosos” e nunca pague por receitas que você encontra de graça na internet.']},
 'jogos':{title:'Guia: grupos de Jogos no WhatsApp',paragraphs:[
  'Nos grupos de Jogos, jogadores combinam partidas, trocam dicas e falam sobre lançamentos. Toque em “Entrar no grupo” e confirme no WhatsApp para encontrar sua equipe.',
  'Escolha grupos com a descrição clara do jogo e regras de convivência. Nunca compartilhe sua conta ou senha com outros jogadores e desconfie de ofertas de itens raros por preços simbólicos.']},
 'amizade':{title:'Guia: grupos de Amizade no WhatsApp',paragraphs:[
  'Os grupos de Amizade são para quem quer conhecer pessoas novas, conversar sem compromisso e criar vínculos. Para entrar, toque em “Entrar no grupo” e confirme a entrada no WhatsApp.',
  'Prefira grupos com regras claras de respeito, foto e descrição que expliquem o clima da comunidade. Nunca compartilhe endereço, rotina ou fotos íntimas com quem você acabou de conhecer e combine encontros presenciais sempre em locais públicos e movimentados.']},
 'figurinhas-e-stickers':{title:'Guia: grupos de Figurinhas e Stickers no WhatsApp',paragraphs:[
  'Nos grupos de Figurinhas e Stickers você encontra pacotes novos todos os dias — de memes a figurinhas animadas para todas as ocasiões. Toque em “Entrar no grupo” e confirme no WhatsApp para baixar e compartilhar.',
  'Escolha grupos com organização por tema e regras contra spam de links. Evite baixar pacotes de fontes desconhecidas e nunca clique em links que prometem figurinhas “exclusivas” mediante pagamento.']},
 'games':{title:'Guia: grupos de Games no WhatsApp',paragraphs:[
  'Nos grupos de Games, jogadores se organizam em clãs, marcam partidas e trocam novidades sobre os jogos do momento. Toque em “Entrar no grupo” e confirme no WhatsApp para jogar junto.',
  'Prefira grupos com o jogo bem definido na descrição e administradores que mantêm o clima saudável. Nunca compartilhe login e senha da sua conta e desconfie de “sorteios” que pedem seus dados.']},
 'viagens':{title:'Guia: grupos de Viagens no WhatsApp',paragraphs:[
  'Nos grupos de Viagens, viajantes trocam roteiros, dicas de hospedagem, passagens baratas e relatos de estrada. Toque em “Entrar no grupo” e confirme no WhatsApp para planejar sua próxima viagem.',
  'Dê preferência a grupos com relatos reais e membros que respondem dúvidas sobre destinos. Desconfie de pacotes com preços irreais e nunca transfira dinheiro para “agências” sem CNPJ e referências verificáveis.']}
};
function categoryGuide(cat){const g=CATEGORY_GUIDES[slug(cat)];if(g)return g;const name=short(cat,55);return {title:`Guia: grupos de ${name} no WhatsApp`,paragraphs:[
 `Os grupos de ${name} reúnem pessoas com esse interesse em comum para trocar informações, dicas e conversas no WhatsApp. Para entrar, toque em “Entrar no grupo” no card da comunidade e confirme no WhatsApp.`,
 'Antes de escolher, leia a descrição e as regras do grupo e observe se há foto, administradores ativos e conversa recente. Nunca compartilhe dados pessoais com desconhecidos e desconfie de promessas de dinheiro fácil.']};}
function fitSentences(text,max){const parts=String(text).match(/[^.!?…]+[.!?…]+/g)||[String(text)];let out='';for(const p of parts){const t=(out?out+' ':'')+p.trim();if(t.length>max)break;out=t;}return out||short(text,max);}
function categoryMeta(name,guide){return fitSentences(guide.paragraphs[0]+' Confira no Fabi Grupos.',160);}
// Link cruzado entre categorias relacionadas: a página de Relacionamentos
// aponta para Amizade (categoria real, com grupos próprios) com âncora descritiva.
const CROSS_LINKS={'relacionamentos':{to:'amizade',anchor:'Procurando amizade? Veja os grupos de Amizade no WhatsApp'}};
function relatedCategories(cat,all){const bySlug=new Map();for(const g of all||[]){const c=g.category||'Outros';const s=slug(c);if(!bySlug.has(s))bySlug.set(s,{name:c,count:0});bySlug.get(s).count++;}
 const others=[...bySlug.values()].filter(x=>slug(x.name)!==slug(cat)).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'pt-BR'));
 const cross=CROSS_LINKS[slug(cat)];const crossTarget=cross?bySlug.get(cross.to):null;
 const crossHtml=crossTarget?`<p class="related-hint"><a href="${catPath(crossTarget.name)}">${esc(cross.anchor)}</a></p>`:'';
 return `<section class="panel related-cats" aria-label="Outras categorias"><h2>Explore outras categorias</h2>${crossHtml}<ul>${others.map(x=>`<li><a href="${catPath(x.name)}">${esc(x.name)} (${x.count} ${x.count===1?'grupo':'grupos'})</a></li>`).join('')}</ul><p class="related-all"><a href="${CATALOG}">Ver todos os grupos ↗</a></p></section>`;}
const css=`:root{color-scheme:light;--ink:#18172e;--muted:#5f6782;--violet:#6549ed;--stroke:#e7e7f2;--card:#fff;--bg:#f4f3fc}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6}a{color:inherit}button{font:inherit}a:focus-visible,button:focus-visible{outline:3px solid #f8bb42;outline-offset:4px}.wrap{max-width:1130px;margin:auto;padding:0 24px}.mast{border-bottom:1px solid var(--stroke);background:#fff}.mast .wrap{min-height:84px;display:flex;align-items:center;gap:24px;justify-content:space-between}.brand{display:inline-flex;align-items:center;gap:11px;font-size:25px;line-height:1;font-weight:900;letter-spacing:-1.3px;text-decoration:none}.brand i{font-style:normal;width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:#6549ed;color:#fff;font-size:23px}.brand em{color:var(--violet);font-style:normal}.nav{display:flex;align-items:center;gap:19px;font-size:14px;font-weight:750}.nav a{text-decoration:none}.nav a:hover{color:var(--violet)}.nav-cta{background:var(--violet);color:#fff!important;padding:11px 18px;border-radius:13px}.strip{background:#1e1945;color:#fff;font-size:13px;text-align:center;padding:10px 20px}.strip a{color:#f9d67a;font-weight:800}.crumbs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:25px 0;font-size:13px;color:var(--muted)}.crumbs a{text-decoration:none;color:var(--violet)}.hero{position:relative;overflow:hidden;background:linear-gradient(135deg,#f1ecff 0%,#f8f9ff 60%,#e6f5fa 100%);border:1px solid #e5e0fa;border-radius:30px;display:grid;grid-template-columns:minmax(0,1fr) 320px;min-height:340px}.hero:after{content:'✦';position:absolute;font-size:220px;color:rgba(102,73,237,.055);left:48%;top:-95px;pointer-events:none}.hero-copy{padding:48px 49px;position:relative;z-index:1}.eyebrow{display:inline-flex;align-items:center;gap:9px;background:#fff;border:1px solid #e8e2fb;color:#6244db;font-size:11px;letter-spacing:1.1px;font-weight:900;border-radius:999px;padding:9px 14px;text-transform:uppercase}.hero h1{font-size:clamp(32px,4.3vw,53px);line-height:1.13;letter-spacing:-2px;margin:22px 0 16px;max-width:680px;overflow-wrap:anywhere}.hero p{max-width:650px;color:#626783;font-size:16px;margin:0}.hero-pic{position:relative;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 60% 50%,#d1c6ff,transparent 62%)}.hero-pic img{display:block;width:min(235px,68%);height:235px;object-fit:cover;border-radius:35px;border:9px solid white;box-shadow:0 22px 45px #4d3c9b2d;position:relative;z-index:1}.avatar-fallback{display:grid;place-items:center;width:190px;height:190px;border-radius:44px;background:#6d50ed;color:white;font-size:93px;font-weight:900;border:9px solid white;box-shadow:0 22px 45px #4d3c9b2d}.main-layout{display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:24px;align-items:start;margin:28px 0 55px}.panel{background:var(--card);border:1px solid var(--stroke);border-radius:23px;box-shadow:0 14px 36px #25204b06;padding:30px}.panel h2{font-size:23px;letter-spacing:-.7px;margin:0 0 13px}.panel p{color:#5c6480}.description{white-space:pre-line;overflow-wrap:anywhere;line-height:1.82;font-size:16px}.primary-btn{display:flex;justify-content:center;align-items:center;gap:8px;padding:16px 19px;border-radius:15px;background:var(--violet);color:#fff;text-decoration:none;font-weight:850;text-align:center;transition:transform .2s,box-shadow .2s}.primary-btn:hover{transform:translateY(-2px);box-shadow:0 10px 24px #6549ed4c}.secondary-btn{display:flex;justify-content:center;padding:14px 18px;border:1px solid #dedbef;border-radius:15px;text-decoration:none;background:#fff;font-weight:750;cursor:pointer}.secondary-btn:hover{border-color:var(--violet);color:var(--violet)}.side .panel{padding:23px;margin-bottom:18px}.side h3{font-size:19px;margin:0 0 14px}.facts{display:grid;gap:16px}.fact{border-bottom:1px solid var(--stroke);padding-bottom:12px}.fact:last-child{border:0;padding:0}.fact small{display:block;color:var(--muted);font-size:12px}.fact strong{display:block;font-size:15px;margin-top:2px;overflow-wrap:anywhere}.tag{display:inline-flex;align-items:center;border-radius:999px;background:#f0ecff;color:#5c40d8;padding:5px 11px;font-weight:800;font-size:12px;margin-bottom:14px}.tag.good{background:#e5f9ec;color:#188653}.help{font-size:12px;line-height:1.6;color:var(--muted);margin:12px 0 0}.notice{background:#f9f6ff;border:1px solid #ece5ff;border-radius:16px;padding:17px 19px;color:#555371;margin-top:20px;font-size:14px}.rules-box{margin-top:20px;padding:18px 20px;border:1px solid #e7e7f2;border-radius:16px;background:#fbfaff}.rules-box h3{font-size:16px;letter-spacing:-.3px;margin:0 0 8px;color:#3d2d7d}.rules-box .description{font-size:14px;line-height:1.7}.notice b{color:#41338d}.section-title{display:flex;justify-content:space-between;align-items:center;gap:14px;margin:31px 0 15px}.section-title h2{margin:0;font-size:25px;letter-spacing:-.7px}.section-title a{color:var(--violet);text-decoration:none;font-size:14px;font-weight:800}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-bottom:46px}.group-tile{background:#fff;border:1px solid var(--stroke);border-radius:20px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 10px 27px #251b5408;text-decoration:none;transition:transform .2s}.group-tile:hover{transform:translateY(-4px)}.tile-art{height:145px;background:linear-gradient(135deg,#dad4ff,#edf6ff);display:grid;place-items:center;position:relative}.tile-art img{width:98px;height:98px;object-fit:cover;border-radius:25px;border:5px solid white;box-shadow:0 9px 27px #27187329}.tile-art span{font-size:58px;color:#674ce8}.tile-art img,.hero-pic img,.gp-hero-pic,.gp-sticky-pic{color:transparent;font-size:0}.tile-fallback{width:98px;height:98px;border-radius:25px;display:grid;place-items:center;background:linear-gradient(135deg,#6549ed,#9333ea 62%,#0f7a3e 135%);color:#fff;font-size:44px;font-weight:900;border:5px solid #fff;box-shadow:0 9px 27px #27187329}.tile-body{padding:20px}.tile-body small{font-size:11px;color:#7058d4;text-transform:uppercase;font-weight:850;letter-spacing:.8px}.tile-body h3{font-size:17px;line-height:1.3;letter-spacing:-.4px;margin:7px 0;overflow-wrap:anywhere}.tile-body p{color:var(--muted);font-size:13px;margin:0;line-height:1.55}.free-banner{background:#23194d;color:#fff;border-radius:25px;padding:28px 32px;display:flex;align-items:center;justify-content:space-between;gap:22px;margin-bottom:50px}.free-banner h2{font-size:23px;letter-spacing:-.7px;margin:0 0 5px}.free-banner p{color:#dbd6f0;margin:0}.free-banner a{background:#ffce5c;color:#271b54;white-space:nowrap;border-radius:14px;text-decoration:none;padding:14px 19px;font-weight:850}.footer{border-top:1px solid var(--stroke);padding:28px 0 40px;color:var(--muted);font-size:13px}.footer .wrap{display:flex;justify-content:space-between;gap:15px;flex-wrap:wrap}.footer a{color:var(--violet);text-decoration:none}.category-intro{background:#fff;padding:28px;border:1px solid var(--stroke);border-radius:20px;margin:26px 0;color:var(--muted)}.category-intro strong{color:var(--ink)}.category-guide{background:#fff;border:1px solid var(--stroke);border-radius:20px;padding:28px;margin:0 0 26px}.category-guide h2{font-size:23px;letter-spacing:-.7px;margin:0 0 12px}.category-guide p{color:#5c6480;margin:0 0 12px}.category-guide p:last-child{margin:0}.related-cats{margin:0 0 46px}.related-cats h2{font-size:23px;letter-spacing:-.7px;margin:0 0 6px}.related-cats ul{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:10px}.related-cats li a{display:inline-block;background:#f0ecff;color:#5c40d8;border:1px solid #e5e0fa;border-radius:999px;padding:8px 14px;font-weight:750;font-size:13px;text-decoration:none}.related-cats li a:hover{border-color:var(--violet);color:var(--violet)}.related-hint{margin:10px 0 0;color:#5c6480}.related-hint a{color:var(--violet);font-weight:800}.related-all{margin:18px 0 0}.related-all a{color:var(--violet);font-weight:800;text-decoration:none}html[data-theme="dark"]{color-scheme:dark;--ink:#f7f5ff;--muted:#b1b4cc;--stroke:#393451;--card:#211e35;--bg:#131223}
html[data-theme="dark"] .mast{background:#1b1930}
html[data-theme="dark"] .nav-cta{background:#795dfa}
html[data-theme="dark"] .hero{background:linear-gradient(135deg,#2b2054,#262344 62%,#213b4c);border-color:#413665}
html[data-theme="dark"] .hero p,html[data-theme="dark"] .panel p,html[data-theme="dark"] .description,html[data-theme="dark"] .tile-body p{color:#bfc0d7}
html[data-theme="dark"] .eyebrow{background:#372b64;border-color:#52427d;color:#e5dfff}
html[data-theme="dark"] .hero-pic{background:radial-gradient(circle,#433c86,transparent 67%)}
html[data-theme="dark"] .panel,html[data-theme="dark"] .group-tile,html[data-theme="dark"] .category-intro{background:#211e35}
html[data-theme="dark"] .tag{background:#403467;color:#d4c3ff}
html[data-theme="dark"] .tag.good{background:#183b32;color:#9debc6}
html[data-theme="dark"] .secondary-btn{background:#26223e;border-color:#443b62;color:#f7f5ff}
html[data-theme="dark"] .rules-box{background:#29233d;border-color:#443b62}
html[data-theme="dark"] .rules-box h3{color:#d8ccff}
html[data-theme="dark"] .notice{background:#302746;border-color:#473960;color:#ddd4ec}
html[data-theme="dark"] .notice b{color:#e3d6ff}
html[data-theme="dark"] .category-guide{background:#211e35}
html[data-theme="dark"] .category-guide p,html[data-theme="dark"] .related-hint{color:#bfc0d7}
html[data-theme="dark"] .related-cats li a{background:#403467;color:#d4c3ff;border-color:#52427d}
html[data-theme="dark"] .tile-art{background:linear-gradient(135deg,#43317b,#2b4a59)}
html[data-theme="dark"] .free-banner{background:#342566}
html[data-theme="dark"] .free-banner p{color:#ddd7f0}@media(max-width:850px){.hero{grid-template-columns:1fr 180px}.hero-copy{padding:32px}.hero-pic img{width:125px;height:125px;border-radius:28px}.avatar-fallback{width:130px;height:130px;font-size:70px}.main-layout{grid-template-columns:1fr}.side{display:grid;grid-template-columns:1fr 1fr;gap:15px}.side .panel{margin:0}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:590px){.wrap{padding:0 17px}.mast .wrap{min-height:70px}.brand{font-size:21px}.brand i{width:38px;height:38px}.nav a:not(.nav-cta){display:none}.nav-cta{font-size:12px;padding:10px 13px}.strip{font-size:11px}.crumbs{padding:16px 0}.hero{grid-template-columns:1fr;border-radius:24px}.hero-copy{padding:25px 23px 12px}.hero h1{font-size:34px;letter-spacing:-1.4px}.hero p{font-size:14px}.hero-pic{min-height:135px;background:transparent;place-items:start;padding:0 25px 23px}.hero-pic img{width:100px;height:100px;border-radius:22px;border-width:5px}.avatar-fallback{width:90px;height:90px;border-radius:21px;font-size:48px;border-width:5px}.main-layout{margin:18px 0 30px;gap:16px}.panel{padding:22px 20px;border-radius:20px}.panel h2{font-size:21px}.side{grid-template-columns:1fr}.grid{grid-template-columns:1fr;gap:13px}.group-tile{flex-direction:row}.tile-art{height:auto;min-height:130px;width:118px;flex:0 0 118px}.tile-art img{width:76px;height:76px;border-radius:19px}.tile-fallback{width:76px;height:76px;border-radius:19px;font-size:34px}.tile-body{padding:16px}.free-banner{flex-direction:column;align-items:stretch;text-align:center;padding:25px 21px}.free-banner a{white-space:normal}.section-title h2{font-size:21px}}.gp-theme-btn{flex:0 0 auto;width:44px;height:44px;min-width:44px;min-height:44px;display:grid;place-items:center;border-radius:13px;border:1px solid var(--stroke);background:var(--card);color:var(--ink);font-size:19px;cursor:pointer;line-height:1}.gp-theme-btn:hover{border-color:var(--violet);color:var(--violet)}html[data-theme="dark"] .gp-theme-btn{background:#26223e;border-color:#443b62;color:#f7f5ff}html[data-theme="dark"] .gp-theme-btn:hover{border-color:#795dfa;color:#c4b5fd}@media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important;scroll-behavior:auto!important}}`;
// Lote página do grupo (2026-12-12): redesign mobile-first da /grupos/g/.
// Helpers puros (testáveis via _test): número compacto pt-BR truncando
// (1234→"1,2 mil", 12345→"12 mil", 1234567→"1,2 mi"), data pt-BR sem
// depender de fuso (partes UTC), inicial do nome p/ fallback de foto e
// texto multilinha do usuário (preserva quebras, corta controles).
function compactNum(n){const v=Number(n);if(!Number.isFinite(v)||v<0)return null;const i=Math.floor(v);if(i<1000)return String(i);for(const[unit,suffix]of[[1e9,'bi'],[1e6,'mi'],[1e3,'mil']]){if(i>=unit){const x=i/unit;if(x<10){const t=Math.floor(x*10)/10;return (Number.isInteger(t)?String(t):String(t).replace('.',','))+' '+suffix}return Math.floor(x)+' '+suffix}}return String(i)}
const MESES_PT=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function dataPtBr(d){const t=Date.parse(d||'');if(!Number.isFinite(t))return null;const x=new Date(t);return x.getUTCDate()+' de '+MESES_PT[x.getUTCMonth()]+' de '+x.getUTCFullYear()}
function inicialNome(name){const m=String(name||'').match(/[\p{L}\p{N}]/u);return m?m[0].toUpperCase():'G'}
// Lote fotos/links: foto que falha (URL assinada expirada etc.) nunca vira
// imagem quebrada nem alt visível — o onerror troca a <img> pelo fallback
// degradê+inicial já usado sem foto, no mesmo espaço reservado. O handler
// inline abaixo é definido no <head> (head()) antes de qualquer <img>.
// Relacionados: foto presente primeiro; dentro disso, managed/verificado
// primeiro; sem foto só entra se faltar opção (ordem original preservada
// dentro de cada faixa — sort estável com índice).
function grupoVerificado(g){return Boolean(g&&(g.autoPublished||g.verifiedBy==='fabi'||g.verifiedAt))}
function pontuacaoRelacionado(g){return (validImg(g&&g.photo)?2:0)+((g&&g.managed===true)||grupoVerificado(g)?1:0)}
function ordenarRelacionados(lista,limite=6){return (Array.isArray(lista)?lista:[]).map((g,i)=>({g,i,s:pontuacaoRelacionado(g)})).sort((a,b)=>b.s-a.s||a.i-b.i).slice(0,limite).map(x=>x.g)}
function iniciaisNome(name){const partes=String(name||'').trim().split(/\s+/).filter(x=>/[\p{L}]/u.test(x));if(!partes.length)return inicialNome(name);const a=inicialNome(partes[0]);const b=partes.length>1?inicialNome(partes[partes.length-1]):'';return a+(b&&b!==a?b:'')}
function fotoImgHtml(img,altClass,name,extra=''){const inicial=esc(altClass.startsWith('gp-top-pic')?iniciaisNome(name):inicialNome(name));return `<img class="${altClass}" src="${esc(img)}" alt="" data-inicial="${inicial}" data-fallback-class="${altClass==='gp-hero-pic'?'gp-hero-fallback':altClass==='gp-sticky-pic'?'gp-sticky-fallback':altClass.startsWith('gp-top-pic')?'gp-top-fallback '+altClass.replace('gp-top-pic','gp-top-fb'):'tile-fallback'}" onerror="window.__fabiFotoErro&&window.__fabiFotoErro(this)" ${extra} referrerpolicy="no-referrer">`}
function textoMultilinha(s,max){return String(s||'').replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').replace(/\n{3,}/g,'\n\n').trim().slice(0,max).trim()}
const groupCss=`
.gp-sticky{position:sticky;top:10px;z-index:60;display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.94);backdrop-filter:blur(10px);border:1px solid var(--stroke);border-radius:18px;box-shadow:0 14px 34px rgba(37,32,75,.16);padding:9px 10px;margin:14px 0 4px}
.gp-sticky-pic{flex:0 0 42px;width:42px;height:42px;border-radius:13px;object-fit:cover;display:block}
.gp-sticky-fallback{flex:0 0 42px;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#6549ed,#8b5cf6);color:#fff;font-weight:900;font-size:19px}
.gp-sticky-name{flex:1 1 auto;min-width:0;font-weight:850;font-size:14px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gp-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:52px;padding:13px 20px;border-radius:15px;font-weight:850;font-size:15px;text-decoration:none;text-align:center;transition:transform .18s,box-shadow .18s}
.gp-btn:hover{transform:translateY(-2px)}
.gp-btn-entrar{background:#0f7a3e;color:#fff;box-shadow:0 10px 24px rgba(15,122,62,.32)}
.gp-btn-turbinar{background:#5b3df5;color:#fff;box-shadow:0 10px 24px rgba(91,61,245,.34)}
.gp-sticky .gp-btn{min-height:44px;padding:10px 15px;font-size:13.5px;border-radius:12px;flex:0 0 auto}
.gp-hero{position:relative;overflow:hidden;background:linear-gradient(135deg,#efe9ff 0%,#f8f9ff 58%,#e2f4ec 100%);border:1px solid #e5e0fa;border-radius:28px;padding:30px 26px 26px}
.gp-hero:after{content:'✦';position:absolute;font-size:200px;line-height:1;color:rgba(102,73,237,.06);right:-18px;top:-64px;pointer-events:none}
.gp-hero-top{display:flex;gap:20px;align-items:center;position:relative;z-index:1}
.gp-hero-pic{flex:0 0 auto;width:128px;height:128px;border-radius:30px;object-fit:cover;border:5px solid #fff;box-shadow:0 18px 38px rgba(77,60,155,.28);display:block;background:#e9e4ff}
.gp-hero-fallback{flex:0 0 auto;width:128px;height:128px;border-radius:30px;display:grid;place-items:center;background:linear-gradient(135deg,#6549ed,#9333ea 62%,#0f7a3e 135%);color:#fff;font-size:58px;font-weight:900;border:5px solid #fff;box-shadow:0 18px 38px rgba(77,60,155,.28)}
.gp-badges{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 10px}
.gp-badge{display:inline-flex;align-items:center;gap:5px;border-radius:999px;background:#fff;border:1px solid #e8e2fb;color:#4c2fd6;padding:5px 11px;font-weight:800;font-size:12px;text-decoration:none}
a.gp-badge:hover{border-color:#6549ed}
.gp-badge-ok{background:#e5f9ec;border-color:#bfe9d2;color:#0f6b3c}
.gp-badge-boost{background:#fff3d6;border-color:#ffe1a1;color:#7a5200}
.gp-hero h1{font-size:clamp(27px,5.4vw,44px);line-height:1.16;letter-spacing:-1.2px;margin:0;overflow-wrap:anywhere}
.gp-hero-desc{position:relative;z-index:1;color:#4d5470;font-size:15px;margin:16px 0 0;max-width:720px;overflow-wrap:anywhere}
.gp-actions{display:flex;gap:11px;margin-top:20px;position:relative;z-index:1}
.gp-actions .gp-btn{flex:1 1 0}
.gp-actions-note{position:relative;z-index:1;margin:11px 0 0;font-size:12.5px;color:#565d78;text-align:center}
.gp-actions-note a{color:#4c2fd6;font-weight:800}
.gp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:12px;margin:18px 0 4px}
.gp-stat{background:var(--card);border:1px solid var(--stroke);border-radius:19px;padding:16px 15px;box-shadow:0 10px 26px rgba(37,32,75,.05)}
.gp-stat small{display:block;color:#565d78;font-size:11.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase}
.gp-stat strong{display:block;font-size:21px;letter-spacing:-.5px;margin-top:4px;overflow-wrap:anywhere}
.gp-stat strong a{color:#4c2fd6;text-decoration:none}
.gp-stat em{display:block;font-style:normal;color:#0f6b3c;font-weight:800;font-size:12.5px;margin-top:2px}
.gp-panel{background:var(--card);border:1px solid var(--stroke);border-radius:23px;box-shadow:0 14px 36px rgba(37,32,75,.04);padding:26px;margin:18px 0}
.gp-panel h2{font-size:22px;letter-spacing:-.6px;margin:0 0 12px}
.gp-text{white-space:pre-line;overflow-wrap:anywhere;line-height:1.82;font-size:15.5px;color:#3f4560;margin:0}
.gp-rules{margin-top:20px;padding:18px 20px;border:1px solid var(--stroke);border-radius:17px;background:#fbfaff}
.gp-rules h3{font-size:16px;margin:0 0 8px;color:#3d2d7d}
.gp-notice{background:#f9f6ff;border:1px solid #ece5ff;border-radius:16px;padding:16px 18px;color:#4d5470;margin-top:20px;font-size:14px}
.gp-notice b{color:#41338d}
.gp-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:6px}
.gp-step{border:1px solid var(--stroke);border-radius:18px;padding:17px 16px;background:#fbfaff}
.gp-step span{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:#f0ecff;color:#4c2fd6;font-weight:900;margin-bottom:10px}
.gp-step h3{font-size:15px;margin:0 0 5px}
.gp-step p{margin:0;font-size:13.5px;color:#565d78;line-height:1.6}
.gp-share{display:flex;flex-wrap:wrap;gap:11px;align-items:center;margin-top:16px}
.gp-share .secondary-btn{min-height:48px}
.gp-cta{background:linear-gradient(135deg,#23194d,#3b2a86 65%,#0f5c34 140%);color:#fff;border-radius:26px;padding:30px 26px;margin:26px 0 8px;text-align:center}
.gp-cta h2{font-size:25px;letter-spacing:-.7px;margin:0 0 7px;overflow-wrap:anywhere}
.gp-cta p{color:#e3def7;margin:0 auto;max-width:560px;font-size:14.5px}
.gp-cta .gp-actions{max-width:560px;margin:20px auto 0}
html[data-theme="dark"] .gp-sticky{background:rgba(27,25,48,.94)}
html[data-theme="dark"] .gp-hero{background:linear-gradient(135deg,#2b2054,#262344 62%,#173d2c);border-color:#413665}
html[data-theme="dark"] .gp-hero-desc,html[data-theme="dark"] .gp-text{color:#c9cbe0}
html[data-theme="dark"] .gp-badge{background:#372b64;border-color:#52427d;color:#e5dfff}
html[data-theme="dark"] .gp-badge-ok{background:#183b32;border-color:#245c4c;color:#9debc6}
html[data-theme="dark"] .gp-badge-boost{background:#4a3a12;border-color:#6e571c;color:#ffd97a}
html[data-theme="dark"] .gp-stat small,html[data-theme="dark"] .gp-step p,html[data-theme="dark"] .gp-actions-note{color:#b1b4cc}
html[data-theme="dark"] .gp-stat strong a,html[data-theme="dark"] .gp-actions-note a{color:#c4b5fd}
html[data-theme="dark"] .gp-stat em{color:#9debc6}
html[data-theme="dark"] .gp-rules,html[data-theme="dark"] .gp-step{background:#29233d}
html[data-theme="dark"] .gp-rules h3{color:#d8ccff}
html[data-theme="dark"] .gp-step span{background:#403467;color:#d4c3ff}
html[data-theme="dark"] .gp-notice{background:#302746;border-color:#473960;color:#ddd4ec}
html[data-theme="dark"] .gp-notice b{color:#e3d6ff}
html[data-theme="dark"] .gp-hero-pic,html[data-theme="dark"] .gp-hero-fallback{border-color:#393451}
@media(max-width:590px){
.gp-sticky{top:8px;border-radius:16px;gap:8px;padding:8px}
.gp-sticky-pic,.gp-sticky-fallback{flex-basis:38px;width:38px;height:38px;border-radius:11px}
.gp-sticky-name{font-size:13px}
.gp-sticky .gp-btn{padding:10px 12px;font-size:13px}
.gp-hero{border-radius:24px;padding:22px 18px 20px}
.gp-hero-top{gap:15px}
.gp-hero-pic,.gp-hero-fallback{width:92px;height:92px;border-radius:24px;border-width:4px}
.gp-hero-fallback{font-size:42px}
.gp-hero h1{font-size:27px;letter-spacing:-.8px}
.gp-actions{gap:9px}
.gp-actions .gp-btn{padding:13px 10px;font-size:14.5px}
.gp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
.gp-panel{padding:21px 18px;border-radius:20px}
.gp-steps{grid-template-columns:1fr}
.gp-cta{padding:25px 18px}
.gp-cta .gp-actions{flex-direction:column}
}
/* Lote estatísticas do grupo (2026-12-12): seção #estatisticas. */
#estatisticas{scroll-margin-top:96px}
.gp-est-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;margin-bottom:4px}
.gp-est-head h2{margin:0}
.gp-est-updated{color:#565d78;font-size:12.5px;font-weight:700}
.gp-est-intro{color:#4d5470;font-size:14.5px;margin:0 0 16px;max-width:680px}
.gp-est-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:12px;margin:0 0 18px}
.gp-est-chart{border:1px solid var(--stroke);border-radius:19px;padding:18px 16px 12px;background:#fbfaff}
.gp-est-chart h3,.gp-est-bans h3{font-size:15px;margin:0 0 4px;color:#3d2d7d}
.gp-est-chart p,.gp-est-bans p{margin:0 0 14px;font-size:13px;color:#565d78}
.gp-est-bars{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end}
.gp-est-col{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
.gp-est-val{font-size:12px;font-weight:850;color:#4c2fd6;white-space:nowrap}
.gp-est-track{width:100%;max-width:52px;height:118px;display:flex;align-items:flex-end;background:linear-gradient(180deg,rgba(101,73,237,.05),rgba(101,73,237,.02));border-radius:10px}
.gp-est-bar{width:100%;border-radius:10px 10px 4px 4px;background:linear-gradient(180deg,#a78bfa,#6549ed);min-height:3px}
.gp-est-col.hoje .gp-est-bar{background:linear-gradient(180deg,#34c759,#0f7a3e)}
.gp-est-col.hoje .gp-est-val{color:#0f6b3c}
.gp-est-day{font-size:11.5px;font-weight:800;color:#565d78;text-transform:capitalize;white-space:nowrap}
.gp-est-col.hoje .gp-est-day{color:#0f6b3c}
.gp-est-bans{margin-top:18px}
.gp-est-ban-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:9px 0;border-bottom:1px solid var(--stroke)}
.gp-est-ban-row:last-child{border-bottom:0}
.gp-est-ban-label{font-size:14px;font-weight:750;overflow-wrap:anywhere}
.gp-est-ban-count{font-size:14px;font-weight:900;color:#b3261e;white-space:nowrap}
.gp-est-ban-track{grid-column:1/-1;height:9px;border-radius:999px;background:rgba(179,38,30,.10);overflow:hidden}
.gp-est-ban-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#f2b8b5,#d93025)}
.gp-est-empty{text-align:center;padding:10px 6px 4px}
.gp-est-empty .gp-est-emoji{font-size:38px;line-height:1;display:block;margin-bottom:10px}
.gp-est-empty p{color:#4d5470;font-size:15px;margin:0 auto;max-width:520px}
.gp-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
html[data-theme="dark"] .gp-est-updated,html[data-theme="dark"] .gp-est-day,html[data-theme="dark"] .gp-est-chart p,html[data-theme="dark"] .gp-est-bans p{color:#b1b4cc}
html[data-theme="dark"] .gp-est-intro,html[data-theme="dark"] .gp-est-empty p{color:#c9cbe0}
html[data-theme="dark"] .gp-est-chart{background:#29233d}
html[data-theme="dark"] .gp-est-chart h3,html[data-theme="dark"] .gp-est-bans h3{color:#d8ccff}
html[data-theme="dark"] .gp-est-val{color:#c4b5fd}
html[data-theme="dark"] .gp-est-col.hoje .gp-est-val,html[data-theme="dark"] .gp-est-col.hoje .gp-est-day{color:#9debc6}
html[data-theme="dark"] .gp-est-ban-count{color:#f2b8b5}
html[data-theme="dark"] .gp-est-ban-track{background:rgba(242,184,181,.14)}
@media(max-width:590px){
#estatisticas{scroll-margin-top:84px}
.gp-est-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
.gp-est-bars{gap:5px}
.gp-est-track{height:96px}
.gp-est-val{font-size:11px}
.gp-est-day{font-size:10.5px}
}
/* Lote top3-grupo-canal Frente 1 (2026-12-13): pódio Top 3 mais ativos. */
#top-ativos{scroll-margin-top:96px}
.gp-top-intro{color:#4d5470;font-size:14.5px;margin:0 0 18px;max-width:680px}
.gp-top-podio{display:flex;align-items:flex-end;justify-content:center;gap:14px;max-width:560px;margin:6px auto 0}
.gp-top-item{flex:1 1 0;min-width:0;max-width:170px;display:flex;flex-direction:column;align-items:center;text-align:center}
.gp-top-item.pos1{order:2}.gp-top-item.pos2{order:1}.gp-top-item.pos3{order:3}
.gp-top-medal{font-size:26px;line-height:1;margin-bottom:8px}
.gp-top-item.pos1 .gp-top-medal{font-size:34px}
.gp-top-pic,.gp-top-fallback{width:72px;height:72px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:linear-gradient(135deg,#6549ed,#9333ea 62%,#0f7a3e 135%);color:#fff;font-weight:900;font-size:26px;border:4px solid #c0c6d4;box-shadow:0 12px 26px rgba(37,32,75,.16);color:transparent;font-size:0}
.gp-top-fallback{color:#fff;font-size:26px}
.gp-top-item.pos1 .gp-top-pic,.gp-top-item.pos1 .gp-top-fallback{width:96px;height:96px;font-size:34px;border-color:#f5b301;box-shadow:0 16px 34px rgba(245,179,1,.35)}
.gp-top-item.pos1 .gp-top-pic{font-size:0}
.gp-top-item.pos3 .gp-top-pic,.gp-top-item.pos3 .gp-top-fallback{border-color:#cd7f32}
.gp-top-name{font-weight:850;font-size:15px;line-height:1.3;margin-top:10px;max-width:100%;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.gp-top-item.pos1 .gp-top-name{font-size:17px}
.gp-top-msgs{color:#565d78;font-size:12.5px;font-weight:750;margin-top:2px}
.gp-top-base{width:100%;margin-top:12px;border-radius:12px 12px 0 0;background:linear-gradient(180deg,#efe9ff,#e2d9ff);color:#4c2fd6;font-weight:900;display:grid;place-items:center}
.gp-top-item.pos1 .gp-top-base{height:52px;font-size:20px;background:linear-gradient(180deg,#fff3d6,#ffe1a1);color:#7a5200}
.gp-top-item.pos2 .gp-top-base{height:36px;font-size:16px}
.gp-top-item.pos3 .gp-top-base{height:26px;font-size:14px;background:linear-gradient(180deg,#fbe9dc,#f3d3b8);color:#8a4b16}
.gp-top-note{color:#565d78;font-size:12.5px;text-align:center;margin:14px 0 0}
html[data-theme="dark"] .gp-top-intro{color:#c9cbe0}
html[data-theme="dark"] .gp-top-msgs,html[data-theme="dark"] .gp-top-note{color:#b1b4cc}
html[data-theme="dark"] .gp-top-pic,html[data-theme="dark"] .gp-top-fallback{border-color:#4a4568}
html[data-theme="dark"] .gp-top-item.pos1 .gp-top-pic,html[data-theme="dark"] .gp-top-item.pos1 .gp-top-fallback{border-color:#f5b301}
html[data-theme="dark"] .gp-top-item.pos3 .gp-top-pic,html[data-theme="dark"] .gp-top-item.pos3 .gp-top-fallback{border-color:#cd7f32}
html[data-theme="dark"] .gp-top-base{background:linear-gradient(180deg,#372b64,#2c2452);color:#d4c3ff}
html[data-theme="dark"] .gp-top-item.pos1 .gp-top-base{background:linear-gradient(180deg,#4a3a12,#3d2f0e);color:#ffd97a}
html[data-theme="dark"] .gp-top-item.pos3 .gp-top-base{background:linear-gradient(180deg,#45301c,#38271a);color:#f0c297}
@media(max-width:590px){
#top-ativos{scroll-margin-top:84px}
.gp-top-podio{gap:8px}
.gp-top-pic,.gp-top-fallback{width:60px;height:60px;font-size:22px;border-width:3px}
.gp-top-item.pos1 .gp-top-pic,.gp-top-item.pos1 .gp-top-fallback{width:80px;height:80px;font-size:28px}
.gp-top-item.pos1 .gp-top-pic{font-size:0}
.gp-top-name{font-size:13.5px}
.gp-top-item.pos1 .gp-top-name{font-size:15px}
.gp-top-medal{font-size:22px}
.gp-top-item.pos1 .gp-top-medal{font-size:28px}
}
`;
// Lote estatísticas do grupo (2026-12-12): seção #estatisticas da página
// /grupos/g/. Contrato do bot: GET /api/fabi-grupos/stats/<id> ->
// {ok,updatedAt,messages:{today,yesterday,last7,series:[{day,count}]},
//  activePeople7d,bans:{periodDays,total,byReason:[{reason,label,count}]},
//  joins7d,leaves7d,members,views,clicks}. Consumo DEFENSIVO: todo campo
// pode faltar/null; 404/erro/timeout/endpoint ainda inativo (antes do
// restart do bot) viram estado honesto — a página nunca quebra e nenhum
// número é inventado. Zero vindo do bot é dado real e aparece como 0.
const numStat=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0?Math.floor(n):null};
const DIAS_PT=['dom','seg','ter','qua','qui','sex','sáb'];
function diaSemanaPt(day){const m=String(day||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12));return Number.isFinite(d.getTime())?DIAS_PT[d.getUTCDay()]:null}
function serieValida(series){if(!Array.isArray(series))return[];return series.map(p=>({day:String(p&&p.day||''),count:numStat(p&&p.count)})).filter(p=>p.count!==null&&diaSemanaPt(p.day)!==null).slice(-7)}
function motivosValidos(bans){const list=bans&&Array.isArray(bans.byReason)?bans.byReason:[];return list.map(r=>({label:short(r&&(r.label||r.reason),60)||'Outro motivo',count:numStat(r&&r.count)})).filter(r=>r.count!==null&&r.count>0).sort((a,b)=>b.count-a.count).slice(0,8)}
function estatisticasHtml(stats,isChannel){
 const tipo=isChannel?'do canal':'do grupo';
 const head=`<div class="gp-est-head"><h2 id="estatisticas-titulo">📊 Estatísticas ${tipo}</h2>`;
 const vazio=`<section class="gp-panel" id="estatisticas" aria-labelledby="estatisticas-titulo">${head}</div><div class="gp-est-empty"><span class="gp-est-emoji" aria-hidden="true">📊</span><p>As estatísticas ${tipo} começam a aparecer conforme ele movimenta. Volte em breve para ver mensagens, pessoas ativas e a moderação em ação.</p></div></section>`;
 if(!stats||typeof stats!=='object'||stats.ok!==true)return vazio;
 const msg=stats.messages&&typeof stats.messages==='object'?stats.messages:{};
 const hoje=numStat(msg.today),ontem=numStat(msg.yesterday),semana=numStat(msg.last7);
 const ativas=numStat(stats.activePeople7d),entradas=numStat(stats.joins7d),saidas=numStat(stats.leaves7d);
 const bans=stats.bans&&typeof stats.bans==='object'?stats.bans:null;
 const banTotal=bans?numStat(bans.total):null,banDias=bans?numStat(bans.periodDays):null;
 const serie=serieValida(msg.series),motivos=motivosValidos(bans);
 const temDado=[hoje,semana,ativas,entradas,saidas,banTotal].some(v=>v!==null)||serie.length>0||motivos.length>0;
 if(!temDado)return vazio;
 const atualizado=dataPtBr(stats.updatedAt);
 const cards=[
  hoje!==null?`<div class="gp-stat"><small>💬 Mensagens hoje</small><strong>${compactNum(hoje)}</strong>${ontem!==null?`<em>${compactNum(ontem)} ontem</em>`:''}</div>`:'',
  semana!==null?`<div class="gp-stat"><small>🗓️ Mensagens em 7 dias</small><strong>${compactNum(semana)}</strong></div>`:'',
  ativas!==null?`<div class="gp-stat"><small>🙋 Pessoas ativas na semana</small><strong>${compactNum(ativas)}</strong></div>`:'',
  banTotal!==null?`<div class="gp-stat"><small>🛡️ Banimentos${banDias?` em ${banDias} dias`:''}</small><strong>${compactNum(banTotal)}</strong>${banTotal===0?'<em>nenhum no período 🎉</em>':''}</div>`:'',
  entradas!==null?`<div class="gp-stat"><small>🚪 Entradas na semana</small><strong>${compactNum(entradas)}</strong></div>`:'',
  saidas!==null?`<div class="gp-stat"><small>👋 Saídas na semana</small><strong>${compactNum(saidas)}</strong></div>`:''
 ].filter(Boolean).join('');
 let grafico='';
 if(serie.length>=2){
  const max=Math.max(...serie.map(p=>p.count),1);
  const cols=serie.map((p,i)=>{const ehHoje=i===serie.length-1;const pct=p.count===0?2:Math.max(6,Math.round(p.count/max*100));const dia=diaSemanaPt(p.day);const rotulo=`${dia}${ehHoje?' (hoje)':''}: ${p.count.toLocaleString('pt-BR')} ${p.count===1?'mensagem':'mensagens'}`;return `<div class="gp-est-col${ehHoje?' hoje':''}" title="${esc(rotulo)}"><span class="gp-est-val" aria-hidden="true">${compactNum(p.count)}</span><div class="gp-est-track"><div class="gp-est-bar" style="height:${pct}%"></div></div><span class="gp-est-day" aria-hidden="true">${ehHoje?'hoje':dia}</span><span class="gp-sr-only">${esc(rotulo)}</span></div>`}).join('');
  grafico=`<div class="gp-est-chart"><h3>💬 Mensagens por dia</h3><p>Últimos ${serie.length} dias — hoje em verde.</p><div class="gp-est-bars" role="img" aria-label="Gráfico de barras: mensagens por dia nos últimos ${serie.length} dias">${cols}</div></div>`;
 }
 let motivosHtml='';
 if(motivos.length){
  const max=motivos[0].count;
  const rows=motivos.map(r=>`<div class="gp-est-ban-row"><span class="gp-est-ban-label">${esc(r.label)}</span><span class="gp-est-ban-count">${r.count.toLocaleString('pt-BR')}</span><div class="gp-est-ban-track" aria-hidden="true"><div class="gp-est-ban-fill" style="width:${Math.max(4,Math.round(r.count/max*100))}%"></div></div></div>`).join('');
  motivosHtml=`<div class="gp-est-bans"><h3>🛡️ Motivos de banimento${banDias?` (últimos ${banDias} dias)`:''}</h3><p>São apenas contagens por motivo, para mostrar a moderação em ação — ninguém é identificado aqui.</p>${rows}</div>`;
 }
 return `<section class="gp-panel" id="estatisticas" aria-labelledby="estatisticas-titulo">${head}${atualizado?`<span class="gp-est-updated">Atualizado em ${esc(atualizado)}</span>`:''}</div><p class="gp-est-intro">O movimento real ${tipo} nos últimos dias: conversa, gente ativa e moderação trabalhando.</p>${cards?`<div class="gp-est-cards">${cards}</div>`:''}${grafico}${motivosHtml}</section>`;
}
// Lote top3-grupo-canal Frente 1 (2026-12-13): Top 3 pessoas mais ativas
// do grupo, vindo de stats.topAtivos {periodDays,people:[{position,name,
// photo,messages}]}. Consumo DEFENSIVO + privacidade em profundidade: nome
// que pareça telefone/@lid é descartado aqui também (vira "Participante"),
// foto só via validImg (whatsapp.net), sem foto -> iniciais, foto que
// falha -> onerror troca pelas iniciais (nunca imagem quebrada/alt visível).
// Campo ausente (bot ainda sem o lote) -> seção omitida, sem estado falso;
// presente e vazio -> estado honesto. Canal não tem pódio de atividade.
function pessoasTopValidas(stats){
 if(!stats||typeof stats!=='object'||stats.ok!==true)return null;
 const top=stats.topAtivos;
 if(!top||typeof top!=='object'||!Array.isArray(top.people))return null;
 const dias=numStat(top.periodDays);
 const vistos=new Set();
 const people=top.people.map(p=>{
  const position=numStat(p&&p.position),messages=numStat(p&&p.messages);
  if(!position||position<1||position>3||!messages||messages<=0||vistos.has(position))return null;
  vistos.add(position);
  let name=short(p&&p.name,60);
  if(!name||name.includes('@')||/^[\d\s()+.-]+$/.test(name)||!/\p{L}/u.test(name))name=null;
  return {position,name,photo:validImg(p&&p.photo),messages};
 }).filter(Boolean).sort((a,b)=>a.position-b.position).slice(0,3);
 return {periodDays:dias&&dias>0?dias:7,people};
}
function topAtivosHtml(stats,isChannel){
 if(isChannel)return '';
 const top=pessoasTopValidas(stats);
 if(!top)return '';
 const periodo=top.periodDays===1?'no último dia':`nos últimos ${top.periodDays} dias`;
 const head=`<div class="gp-est-head"><h2 id="top-ativos-titulo">🏆 Top 3 mais ativos do grupo</h2></div>`;
 if(!top.people.length)return `<section class="gp-panel" id="top-ativos" aria-labelledby="top-ativos-titulo">${head}<div class="gp-est-empty"><span class="gp-est-emoji" aria-hidden="true">🏆</span><p>Ainda sem atividade registrada ${periodo}. Assim que a conversa movimentar, as pessoas mais ativas do grupo aparecem aqui.</p></div></section>`;
 const medalhas={1:'🥇',2:'🥈',3:'🥉'};
 const itens=top.people.map(p=>{
  const nome=p.name||'Participante';
  const avatar=p.photo?fotoImgHtml(p.photo,'gp-top-pic pos'+p.position,nome,'width="192" height="192" loading="lazy" decoding="async"'):`<div class="gp-top-fallback" aria-hidden="true">${esc(iniciaisNome(nome))}</div>`;
  const rotulo=`${p.position}º lugar: ${nome}, ${p.messages.toLocaleString('pt-BR')} ${p.messages===1?'mensagem':'mensagens'} ${periodo}`;
  return `<div class="gp-top-item pos${p.position}" role="listitem" aria-label="${esc(rotulo)}"><span class="gp-top-medal" aria-hidden="true">${medalhas[p.position]}</span>${avatar}<span class="gp-top-name" title="${esc(nome)}">${esc(nome)}</span><span class="gp-top-msgs">${p.messages.toLocaleString('pt-BR')} ${p.messages===1?'mensagem':'mensagens'}</span><span class="gp-top-base" aria-hidden="true">${p.position}º</span></div>`;
 }).join('');
 return `<section class="gp-panel" id="top-ativos" aria-labelledby="top-ativos-titulo">${head}<p class="gp-top-intro">Quem mais movimentou a conversa ${periodo} — mensagens, figurinhas e comandos contam como atividade.</p><div class="gp-top-podio" role="list" aria-label="Pódio das 3 pessoas mais ativas do grupo ${periodo}">${itens}</div><p class="gp-top-note">O pódio é atualizado conforme o grupo conversa. Participe para aparecer aqui! 💬</p></section>`;
}
// Busca server-side das estatísticas no mesmo backend do /public, com
// timeout curto e tolerância total: qualquer falha vira null (estado
// honesto na página), nunca erro.
async function getGroupStats(id,timeout=2500){
 if(!validId(id))return null;
 const raw=String(process.env.FABI_GRUPOS_BACKEND_ORIGIN||'http://br2.bronxyshost.com:4009').trim();
 let origin;try{origin=new URL(raw);if(!['https:','http:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'&&origin.pathname!==''||(origin.protocol==='http:'&&origin.host!=='br2.bronxyshost.com:4009'))return null}catch{return null}
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const target=new URL('/api/fabi-grupos/stats/'+encodeURIComponent(id),origin);
  const response=await fetch(target,{headers:{accept:'application/json'},signal:controller.signal});
  if(!response.ok)return null;
  const body=await response.json();
  return body&&typeof body==='object'&&body.ok===true?body:null;
 }catch{return null}finally{clearTimeout(timer)}
}
function head({title,description,canonical,image,ld,robots='index,follow',extraCss=''}){
 const pic=validImg(image)||BASE+'/og-image.jpg';
 return `<!doctype html><html lang="pt-BR" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" id="themeMeta" content="#f4f3fc"><script>(function(){try{var t=localStorage.getItem("fabi-grupos-theme");if(t!=="light"&&t!=="dark")t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){var d=localStorage.getItem("darkMode");if(d==="false")t="light";else if(d==="true")t="dark"}if(t!=="light"&&t!=="dark")t=(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light";document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t;var m=document.getElementById("themeMeta");if(m)m.content=t==="dark"?"#131223":"#f4f3fc"}catch(e){}})();</script><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${robots}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="Fabi Grupos"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(pic)}"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/favicon-32x32.png"><script>window.__fabiFotoErro=function(img){try{var d=document.createElement('div');d.className=img.dataset.fallbackClass||'tile-fallback';d.textContent=img.dataset.inicial||'G';d.setAttribute('aria-hidden','true');img.replaceWith(d)}catch(e){img.remove()}};</script><script type="application/ld+json">${jsonLd(ld)}</script><style>${css}${extraCss}</style><script defer src="/assets/fabi-analytics.js?v=20261228ga1"></script></head>`;
}
function layoutStart(){return `<body><a href="#conteudo" style="position:absolute;left:-9999px;top:0" onfocus="this.style.left='10px'" onblur="this.style.left='-9999px'">Ir ao conteúdo</a><div class="strip">✦ Divulgue seu grupo de graça e solicite a Fabi Free. <a href="${CATALOG}#como-ganhar">Conheça os benefícios</a></div><header class="mast"><div class="wrap"><a class="brand" href="${CATALOG}"><i aria-hidden="true">F</i><span>fabi<em>grupos</em></span></a><nav class="nav" aria-label="Menu"><a href="${CATALOG}#explorar">Explorar grupos</a><a href="${CATALOG}#campeoes">Pódio</a><a href="${CATALOG}?admin=1">Painel</a><button type="button" class="gp-theme-btn" id="gpThemeToggle" title="Alternar tema" aria-label="Alternar tema"><span id="gpThemeIcon" aria-hidden="true">☾</span></button><a class="nav-cta" href="${CATALOG}#como-ganhar">Divulgar grátis ↗</a></nav></div></header><main class="wrap" id="conteudo">`}
function layoutEnd(){return `<script>(function(){var b=document.getElementById("gpThemeToggle"),i=document.getElementById("gpThemeIcon");function sync(){var t=document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light";if(i)i.textContent=t==="light"?"☾":"☀";if(b){b.setAttribute("aria-label",t==="light"?"Ativar modo escuro":"Ativar modo claro");b.title=t==="light"?"Ativar modo escuro":"Ativar modo claro"}}sync();if(b)b.addEventListener("click",function(){var next=document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("data-theme",next);document.documentElement.style.colorScheme=next;var m=document.getElementById("themeMeta");if(m)m.content=next==="dark"?"#131223":"#f4f3fc";try{localStorage.setItem("fabi-grupos-theme",next);localStorage.setItem("theme",next);localStorage.setItem("darkMode",next==="dark"?"true":"false")}catch(e){}sync()})})();</script></main><footer class="footer"><div class="wrap"><span>© Fabi Bot · Diretório de comunidades do WhatsApp</span><span><a href="${CATALOG}">Catálogo</a> · <a href="/blog/">Blog</a> · <a href="/sobre">Sobre</a> · <a href="/contato">Contato</a> · <a href="/privacidade">Privacidade</a> · <a href="/termos">Termos</a></span></div></footer></body></html>`}
function crumb(items){return `<nav class="crumbs" aria-label="Navegação estrutural">${items.map((item,i)=>i===items.length-1?`<span aria-current="page">${esc(item.name)}</span>`:`<a href="${esc(item.href)}">${esc(item.name)}</a><span aria-hidden="true">›</span>`).join('')}</nav>`}
function breadcrumbs(items){return {'@type':'BreadcrumbList',itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,name:item.name,item:BASE+item.href}))}}
function tiles(groups){groups=groups.filter(x=>!grupoAdulto(x)&&!/(teste|testar|testes|desativado|\btest\b)/i.test(String(x.name||'')));{const seen=new Map();for(const g of groups){const k=short(g.name,90).toLowerCase();if(!seen.has(k)||(Number(g.members)||0)>(Number(seen.get(k).members)||0))seen.set(k,g)}groups=[...seen.values()]}return `<div class="grid">${groups.map(g=>{const img=validImg(g.photo);return `<a class="group-tile" href="${groupPath(g)}"><div class="tile-art">${img?fotoImgHtml(img,'tile-pic',g.name,'width="196" height="196" loading="lazy" decoding="async"'):`<div class="tile-fallback" aria-hidden="true">${esc(inicialNome(g.name))}</div>`}</div><div class="tile-body"><small>${esc(short(g.category||'Comunidade',45))}</small><h3>${esc(short(g.name,90))}</h3><p>${esc(short(limparDescricao(g.description),125)||'Conheça este grupo no Fabi Grupos.')}</p></div></a>`}).join('')}</div>`}
function freeBanner(){return `<section class="free-banner"><div><h2>Quer divulgar seu grupo ou canal?</h2><p>Cadastre gratuitamente seu grupo ou canal. A Fabi Free está disponível apenas para grupos elegíveis.</p></div><a href="${CATALOG}#como-ganhar">Quero divulgar grátis ↗</a></section>`}
function groupHtml(g,groups,groupStats){const isChannel=g.type==='channel',typeName=isChannel?'Canal':'Grupo';const path=groupPath(g),canonical=BASE+path,name=short(g.name,90),cat=short(g.category||'Comunidades',50),hasCat=Boolean(short(g.category,50)),isManaged=g.managed===true;
// Descrição/regras: texto do usuário com quebras preservadas (escape total
// na renderização; URLs nunca viram link). Meta/hero usam versão curta.
const adulto=grupoAdulto(g);const description=adulto?'Conteúdo +18 oculto. Ative “Mostrar +18” no catálogo para ver os detalhes deste grupo.':textoMultilinha(limparDescricao(g.description),2000),descriptionShort=adulto?'Grupo +18 no Fabi Grupos.':short(limparDescricao(g.description),500);
const verified=Boolean(g.autoPublished||g.verifiedBy==='fabi'||g.verifiedAt);
const boosted=Number.isFinite(Date.parse(g.boostUntil||''))&&Date.parse(g.boostUntil)>Date.now();
const rules=adulto?'':textoMultilinha(g.rules,1400);const image=adulto?null:validImg(g.photo);
const num=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.floor(n):null};
const memberCount=isChannel?null:num(g.members),views=num(g.views),viewsToday=num(g.viewsToday),clicks=num(g.clicks);
const created=dataPtBr(g.createdAt),updated=validDate(g.updatedAt);
const title=`${name} — ${typeName} de WhatsApp | Fabi Grupos`;
const meta=short(`Conheça ${name}, ${typeName.toLowerCase()} de WhatsApp sobre ${cat}. ${descriptionShort}`,160);
const items=[{name:'Início',href:'/'},{name:'Grupos',href:CATALOG},{name:cat,href:catPath(cat)},{name,href:path}];
const ld={'@context':'https://schema.org','@graph':[{'@type':'WebPage','@id':canonical,name:title,description:meta,url:canonical,inLanguage:'pt-BR',image:image||undefined,dateModified:updated||undefined,isPartOf:{'@type':'WebSite',name:'Fabi Bot',url:BASE}},breadcrumbs(items)]};
// Relacionados: mesma categoria, da lista pública já buscada pelo handler
// (sem chamada extra). Sem nenhum da categoria, mostra outras comunidades.
const sameCat=groups.filter(x=>x.id!==g.id&&slug(x.category||'')===slug(g.category||''));
const related=sameCat.length?ordenarRelacionados(sameCat,6):ordenarRelacionados(groups.filter(x=>x.id!==g.id),6);
const relatedTitle=sameCat.length?`Mais ${isChannel?'canais':'grupos'} de ${cat}`:'Descubra outras comunidades';
// URLs de ação idênticas às de antes: Entrar conta clique em /r/<id>;
// Turbinar abre o fluxo de destaque do catálogo via ?patrocinar=<id>.
const joinUrl=`${API}/r/${encodeURIComponent(g.id)}`,boostUrl=`${CATALOG}?patrocinar=${encodeURIComponent(g.id)}#explorar`;
const joinLabel=isChannel?'Seguir canal':'Entrar no grupo';
const btnEntrar=(cls)=>`<a class="gp-btn gp-btn-entrar ${cls||''}" href="${joinUrl}" target="_blank" rel="noopener noreferrer nofollow" aria-label="${joinLabel}: ${esc(name)} (abre o WhatsApp)">${joinLabel} <span aria-hidden="true">↗</span></a>`;
const btnTurbinar=(cls)=>`<a class="gp-btn gp-btn-turbinar ${cls||''}" href="${boostUrl}" aria-label="Turbinar ${esc(name)}: destacar no catálogo Fabi Grupos">✦ Turbinar</a>`;
const btnEntrarCurto=`<a class="gp-btn gp-btn-entrar" href="${joinUrl}" target="_blank" rel="noopener noreferrer nofollow" aria-label="${joinLabel}: ${esc(name)} (abre o WhatsApp)">${isChannel?'Seguir':'Entrar'} <span aria-hidden="true">↗</span></a>`;
const inicial=esc(inicialNome(name));
const heroPic=image?fotoImgHtml(image,'gp-hero-pic',name,'width="256" height="256" loading="eager" fetchpriority="high" decoding="async"'):`<div class="gp-hero-fallback" role="img" aria-label="Sem foto: inicial ${inicial} de ${esc(name)}">${inicial}</div>`;
const miniPic=image?fotoImgHtml(image,'gp-sticky-pic',name,'width="84" height="84" loading="lazy" decoding="async"'):`<div class="gp-sticky-fallback" aria-hidden="true">${inicial}</div>`;
const badges=`<div class="gp-badges"><span class="gp-badge">${isChannel?'📢 Canal':'👥 Grupo'} de WhatsApp</span>${hasCat?`<a class="gp-badge" href="${catPath(cat)}">${esc(cat)}</a>`:''}${verified?'<span class="gp-badge gp-badge-ok">✓ Verificado pela Fabi</span>':''}${boosted?'<span class="gp-badge gp-badge-boost">🚀 Turbinado</span>':''}${isManaged&&g.plan?`<span class="gp-badge ${g.plan==='free'?'gp-badge-ok':''}">${g.plan==='free'?'🛡️ Fabi Free':'💎 Fabi Pro'}</span>`:''}</div>`;
// Estatísticas: só números reais da API — campo ausente/zero vira cartão
// omitido, nunca número inventado.
const stats=[
 memberCount?`<div class="gp-stat"><small>👥 Membros</small><strong>${compactNum(memberCount)}</strong><em>${memberCount.toLocaleString('pt-BR')} no grupo</em></div>`:'',
 views?`<div class="gp-stat"><small>👀 Visualizações</small><strong>${compactNum(views)}</strong>${viewsToday?`<em>🔥 ${compactNum(viewsToday)} hoje</em>`:''}</div>`:'',
 clicks?`<div class="gp-stat"><small>🖱️ Cliques p/ entrar</small><strong>${compactNum(clicks)}</strong></div>`:'',
 hasCat?`<div class="gp-stat"><small>🏷️ Categoria</small><strong><a href="${catPath(cat)}">${esc(cat)}</a></strong></div>`:'',
 created?`<div class="gp-stat"><small>📅 No catálogo desde</small><strong style="font-size:16px;line-height:1.35">${esc(created)}</strong></div>`:''
].filter(Boolean).join('');
const about=description?`<p class="gp-text">${esc(description)}</p>`:`<p class="gp-text">Conheça ${isChannel?'este canal':'este grupo'} divulgado no Fabi Grupos e participe pelo WhatsApp.</p>`;
return head({title,description:meta,canonical,image,ld,robots:grupoIndexavel(g)?'index,follow':'noindex,follow',extraCss:groupCss})+layoutStart()+crumb(items)
+`<section class="gp-hero"><div class="gp-hero-top">${heroPic}<div>${badges}<h1>${esc(name)}</h1></div></div>${descriptionShort?`<p class="gp-hero-desc">${esc(descriptionShort.slice(0,230))}</p>`:''}<div class="gp-actions">${btnEntrar()}${btnTurbinar()}</div><p class="gp-actions-note">${isChannel?'Seguir é grátis pelo WhatsApp.':'Entrar é grátis pelo WhatsApp.'} Turbinar destaca ${isChannel?'o canal':'o grupo'} no <a href="${CATALOG}">catálogo /grupos</a> · <a href="${CATALOG}#explorar">Ver no catálogo ↗</a> · <a href="#estatisticas">📊 Ver estatísticas</a>${!isChannel&&pessoasTopValidas(groupStats)?' · <a href="#top-ativos">🏆 Top 3 ativos</a>':''}</p></section>`
// Barra grudada: entra logo após o hero e fixa no topo ao rolar, com
// Entrar/Turbinar sempre visíveis (sem duplicar os botões no 1º viewport).
+`<div class="gp-sticky">${miniPic}<span class="gp-sticky-name" title="${esc(name)}">${esc(name)}</span>${btnEntrarCurto}${btnTurbinar()}</div>`
+(stats?`<section class="gp-stats" aria-label="Estatísticas ${isChannel?'do canal':'do grupo'}">${stats}</section>`:'')
+`<article class="gp-panel"><h2>Sobre ${isChannel?'o canal':'o grupo'}</h2>${about}${rules?`<div class="gp-rules"><h3>📋 Regras ${isChannel?'do canal':'do grupo'}</h3><p class="gp-text">${esc(rules)}</p></div>`:''}<div class="gp-notice"><b>Antes de participar:</b> ${isChannel?'acompanhe as atualizações e respeite as diretrizes do canal.':'leia as regras compartilhadas pelos administradores, respeite os demais participantes e evite mensagens indesejadas.'} O Fabi Grupos divulga comunidades; a entrada ocorre pelo WhatsApp.</div><div class="gp-share"><button class="secondary-btn" id="copyPage" type="button" data-url="${canonical}">🔗 Copiar link desta página</button><p class="help" id="copyStatus" role="status" aria-live="polite" style="margin:0">Compartilhe a página pública sem expor contatos de administradores.</p></div></article>`
+`<section class="gp-panel" aria-label="Como funciona"><h2>Como funciona</h2><div class="gp-steps"><div class="gp-step"><span aria-hidden="true">1</span><h3>${isChannel?'Siga grátis':'Entre grátis'}</h3><p>Toque em “${joinLabel}” e confirme no WhatsApp. Não precisa pagar nada para participar.</p></div><div class="gp-step"><span aria-hidden="true">2</span><h3>Respeite a comunidade</h3><p>Leia a descrição${rules?' e as regras':''} acima e siga as orientações dos administradores.</p></div><div class="gp-step"><span aria-hidden="true">3</span><h3>Quer destacar?</h3><p>Com o Turbinar, ${isChannel?'o canal':'o grupo'} ganha destaque no catálogo <a href="${CATALOG}" style="color:#4c2fd6;font-weight:800">/grupos</a> e recebe mais visitas.</p></div></div></section>`
+estatisticasHtml(groupStats,isChannel)
+topAtivosHtml(groupStats,isChannel)
+(related.length?`<div class="section-title"><h2>${esc(relatedTitle)}</h2><a href="${hasCat?catPath(cat):CATALOG+'#explorar'}">${hasCat?'Ver categoria ↗':'Ver catálogo ↗'}</a></div>${tiles(related)}`:'')
+`<section class="gp-cta"><h2>${isChannel?'Pronto para acompanhar':'Pronto para entrar'} em ${esc(name)}?</h2><p>${isChannel?'Siga o canal grátis pelo WhatsApp ou turbine para ele aparecer em destaque no catálogo.':'Entre grátis pelo WhatsApp ou turbine o grupo para ele aparecer em destaque no catálogo.'}</p><div class="gp-actions">${btnEntrar()}${btnTurbinar()}</div></section>`
+freeBanner()
+`<script>document.getElementById('copyPage')?.addEventListener('click',async e=>{try{await navigator.clipboard.writeText(e.currentTarget.dataset.url);document.getElementById('copyStatus').textContent='Link copiado!'}catch{document.getElementById('copyStatus').textContent='Copie o endereço desta página pelo navegador.'}})</script><script>(function(){try{var k='fabi-view-'+${JSON.stringify(g.id)};if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');fetch('/api/fabi-grupos/view/'+encodeURIComponent(${JSON.stringify(g.id)}),{method:'POST',keepalive:true}).catch(function(){})}catch(e){}})()</script><!-- Lote v53: a view desta página conta 1x por sessão (mesma regra do detalhe no catálogo). Depende do proxy /api/fabi-grupos liberar POST /view/<id> — hoje o whitelist dele não inclui 'view' e o POST volta 404. -->`
+layoutEnd();}

function categoryHtml(cat,groups,all,robots='index,follow'){const path=catPath(cat),canonical=BASE+path,name=short(cat,55),guide=categoryGuide(cat),title=`Grupos de ${name} no WhatsApp | Fabi Grupos`,description=categoryMeta(name,guide),items=[{name:'Início',href:'/'},{name:'Grupos',href:CATALOG},{name,href:path}];const ld={'@context':'https://schema.org','@graph':[{'@type':'CollectionPage',name:title,url:canonical,description,inLanguage:'pt-BR'},breadcrumbs(items)]};const guideHtml=`<section class="category-guide" aria-label="Guia da categoria"><h2>${esc(guide.title)}</h2>${guide.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}</section>`;const relatedHtml=relatedCategories(cat,all);return head({title,description,canonical,ld,robots})+layoutStart()+crumb(items)+`<section class="hero"><div class="hero-copy"><span class="eyebrow">✦ Comunidades por interesse</span><h1>Grupos de ${esc(name)} no WhatsApp</h1><p>Explore as comunidades de ${esc(name)} cadastradas e publicadas no Fabi Grupos. Compare descrições antes de participar.</p></div><div class="hero-pic"><div class="avatar-fallback" aria-hidden="true">✳</div></div></section><p class="category-intro"><strong>${groups.length} ${groups.length===1?'grupo disponível':'grupos disponíveis'}</strong> nesta categoria. A listagem inclui somente comunidades aprovadas para divulgação. Fotos, informações e convites podem ser atualizados pelos administradores.</p>${guideHtml}${tiles(groups)}${relatedHtml}${freeBanner()}`+layoutEnd()}
async function getPublicGroups(){const raw=String(process.env.FABI_GRUPOS_BACKEND_ORIGIN||'http://br2.bronxyshost.com:4009').trim();let origin;try{origin=new URL(raw);if(!['https:','http:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'&&origin.pathname!==''||(origin.protocol==='http:'&&origin.host!=='br2.bronxyshost.com:4009'))throw Error('backend invalid');}catch{throw new Error('Backend não configurado')};const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);try{const target=new URL('/api/fabi-grupos/public',origin);const response=await fetch(target,{headers:{accept:'application/json'},signal:controller.signal});if(!response.ok)throw new Error('Catálogo indisponível');const body=await response.json();if(!Array.isArray(body.groups))throw new Error('Catálogo inválido');return body.groups.filter(g=>g&&(validId(g.id)||validJidDigits(g.id))&&short(g.name,90).length>=3).slice(0,5000)}finally{clearTimeout(timer)}}
const xml=s=>esc(s);
// Lote SEO /grupos: o sitemap inclui /grupos, as categorias com 3+ grupos
// (Amizade tem exatamente 3 e entra) e as páginas de grupo com lastmod.
// Categorias com 1–2 grupos ficam fora: podem sumir do catálogo amanhã e
// uma URL que some vira 404 indexado. A página da categoria continua
// existindo (200 com noindex,follow quando tem menos de 3 grupos).
function sitemap(groups){groups=groups.filter(grupoIndexavel);const cats=[...new Map(groups.map(g=>[slug(g.category||'Outros'),g.category||'Outros'])).values()].filter(cat=>groups.filter(g=>slug(g.category||'Outros')===slug(cat)).length>=3);const entries=[{url:BASE+CATALOG},...cats.map(c=>({url:BASE+catPath(c)})),...groups.map(g=>({url:BASE+groupPath(g),lastmod:validDate(g.updatedAt)}))];return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+entries.map(e=>`<url><loc>${xml(e.url)}</loc>${e.lastmod?`<lastmod>${e.lastmod}</lastmod>`:''}</url>`).join('\n')+'\n</urlset>'}
function write(res,status,body,type='text/html; charset=utf-8',cache='public, max-age=0, s-maxage=180, stale-while-revalidate=300'){res.statusCode=status;res.setHeader('Content-Type',type);res.setHeader('Cache-Control',cache);res.setHeader('X-Content-Type-Options','nosniff');return res.end(body)}
module.exports=async function handler(req,res){if(req.method!=='GET'&&req.method!=='HEAD')return write(res,405,'Método não permitido','text/plain; charset=utf-8','no-store');const mode=String(req.query.mode||'');const raw=String(req.query.slug||'');if(mode!=='sitemap'&&mode!=='group'&&mode!=='category')return write(res,404,'Página não encontrada','text/plain; charset=utf-8','no-store');if(raw.length>170)return write(res,404,'Página não encontrada','text/plain; charset=utf-8','no-store');// Lote estatísticas: com o id já na URL, a busca das estatísticas roda
// em paralelo com a do catálogo (timeout curto, falha vira null).
const parsedEarly=mode==='group'?parseGroupRef(raw):null;
const statsPromise=parsedEarly&&parsedEarly.kind==='id'&&req.method==='GET'?getGroupStats(parsedEarly.ref):null;
let groups;try{groups=await getPublicGroups()}catch(e){res.setHeader('X-Robots-Tag','noindex');return write(res,503,'Serviço temporariamente indisponível','text/plain; charset=utf-8','no-store')}
if(mode==='sitemap'){return write(res,200,req.method==='HEAD'?'':sitemap(groups),'application/xml; charset=utf-8','public, max-age=0, s-maxage=300, stale-while-revalidate=600')}
if(mode==='category'){const cat=[...new Set(groups.map(g=>g.category||'Outros'))].find(c=>slug(c)===raw);const subset=cat?groups.filter(g=>slug(g.category||'Outros')===raw):[];if(!cat||!subset.length){res.setHeader('X-Robots-Tag','noindex');return write(res,404,'Categoria não encontrada','text/plain; charset=utf-8','no-store')}if(subset.length<3)res.setHeader('X-Robots-Tag','noindex, follow');return write(res,200,req.method==='HEAD'?'':categoryHtml(cat,subset.slice(0,100),groups,subset.length<3?'noindex,follow':'index,follow'))}
const parsed=parseGroupRef(raw);let g=null;if(parsed){g=parsed.kind==='id'?groups.find(x=>x.id===parsed.ref):groups.find(x=>groupJidDigits(x)===parsed.ref||String(x.id||'').replace(/\D/g,'')===parsed.ref)}
if(!g){if(parsed&&parsed.kind==='jid'){res.statusCode=302;res.setHeader('Location',CATALOG+'#explorar');res.setHeader('Cache-Control','no-store');return res.end()}res.setHeader('X-Robots-Tag','noindex');return write(res,404,'Grupo não encontrado ou não publicado','text/plain; charset=utf-8','no-store')}
const canonical=groupPath(g);if('/grupos/g/'+raw!==canonical){res.statusCode=308;res.setHeader('Location',canonical);res.setHeader('Cache-Control','public, max-age=0, s-maxage=300');return res.end()}
const groupStats=req.method==='HEAD'?null:(statsPromise?await statsPromise:await getGroupStats(g.id));
return write(res,200,req.method==='HEAD'?'':groupHtml(g,groups,groupStats));};
module.exports._test={grupoAdulto,grupoIndexavel,limparDescricao,slug,groupPath,tiles,ordenarRelacionados,pontuacaoRelacionado,fotoImgHtml,sitemap,groupHtml,categoryHtml,validImg,catPath,validId,validJidDigits,parseGroupRef,categoryGuide,categoryMeta,relatedCategories,CATEGORY_GUIDES,compactNum,dataPtBr,inicialNome,textoMultilinha,estatisticasHtml,topAtivosHtml,pessoasTopValidas,iniciaisNome,getGroupStats,numStat,serieValida,motivosValidos};
