/* Fabi Grupos V53 | Lista única (cadastrados + ADM), modal novo, deep-link por ID ou JID. */
'use strict';
(()=>{
const API='/api/fabi-grupos';
const $=id=>document.getElementById(id);
const el=(tag,cl,content)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(content!==undefined)e.textContent=String(content);return e};
let groups=[],boostId=null,detailId=null,detailReturnUrl=null,page=1,adminKey='',requests=[],sessions=[],inventory=[],lastFocus=null,onlyFavorites=false,typeFilter='';
const viewedDetails=new Set();
const favoriteKey='fabi-grupos-favorites-v1';
let favorites=new Set();try{favorites=new Set(JSON.parse(localStorage.getItem(favoriteKey)||'[]').filter(x=>typeof x==='string').slice(0,500))}catch{}
function saveFavorites(){try{localStorage.setItem(favoriteKey,JSON.stringify([...favorites]))}catch{};$('favoritesCount').textContent=String(favorites.size)}
function isFavorite(id){return favorites.has(String(id))}
function toggleFavorite(id){const key=String(id);if(isFavorite(key))favorites.delete(key);else favorites.add(key);saveFavorites();if(detailId===id)updateDetailFavorite();render()}
function updateDetailFavorite(){if($('detailsFavorite'))$('detailsFavorite').textContent=isFavorite(detailId)?'♥ Salvo nos favoritos':'♡ Salvar nos favoritos'}
// Lote fotos/links: link de grupo específico é SEMPRE a página completa
// /grupos/g/<slug>--<id> (mesmo slug do SEO/bot: NFD sem acento, minúsculas,
// não-alfanumérico vira '-', máx. 65). Sem o grupo na lista, o slug cai
// para o nome informado ou 'grupo' e a página /g/ redireciona (308) para o
// slug canônico — nunca mais /grupos?grupo=<id> gerado. Id inválido (nem
// 24-hex nem dígitos de JID) não inventa link: volta ao catálogo.
// [fg-link-helpers:inicio]
function slugify(name){return String(name||'grupo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,65).replace(/-+$/,'')||'grupo'}
function fgGrupoPath(name,id){const ref=String(id||'').trim().toLowerCase();if(!/^[a-f0-9]{24}$/.test(ref)&&!/^\d{15,24}$/.test(ref))return null;return '/grupos/g/'+slugify(name)+'--'+ref}
function fgRefDaUrlGrupo(pathname){const m=String(pathname||'').match(/^\/grupos\/g\/.{1,75}--([a-f0-9]{24}|\d{15,24})\/?$/);return m?m[1]:null}
// Compatibilidade ?grupo=<id> (link antigo): redireciona (replace, sem
// prender o voltar) para a página completa — URL canônica única p/ SEO,
// compartilhar, estatísticas, Entrar/Turbinar. Exceções: ?patrocinar=
// mantém o fluxo de turbinar intacto (precedência) e ?admin=1 mantém o
// modal no painel. Grupo não encontrado: aviso, sem redirect p/ 404.
function fgDestinoLinkAntigo(params,found){if(params&&params.patrocinar)return {acao:'turbinar'};if(!params||!params.grupo)return {acao:'nenhum'};if(!found)return {acao:'indisponivel'};if(params.admin)return {acao:'modal'};return {acao:'redirect'}}
// [fg-link-helpers:fim]
function detailUrl(id,name){const g=groups.find(x=>String(x.id)===String(id));const path=fgGrupoPath(g?g.name:name,g?g.id:id);return new URL(path||'/grupos#explorar',location.origin).href}
// Lote v53: resolver um grupo por ID de catálogo (24-hex), por JID do
// WhatsApp (dígitos, com ou sem @g.us) ou pelo groupJid, quando o /public
// trouxer. O /public hoje só devolve o id 24-hex — o ramo JID fica pronto
// para quando o backend expor o groupJid, e já resolve ids que sejam os
// próprios dígitos do JID.
function v51NormGroupRef(raw){
  const s=String(raw||'').trim();if(!s)return null;
  if(/^[a-f0-9]{24}$/i.test(s))return {kind:'id',value:s.toLowerCase()};
  const d=s.replace(/\D/g,'');
  if(/^\d{15,24}$/.test(d))return {kind:'jid',value:d};
  return null;
}
function v51FindGroup(raw){
  const ref=v51NormGroupRef(raw);if(!ref)return null;
  if(ref.kind==='id')return groups.find(g=>String(g.id||'').toLowerCase()===ref.value)||null;
  return groups.find(g=>{
    const jid=String(g.groupJid||'').replace(/\D/g,'');
    if(jid&&jid===ref.value)return true;
    const idd=String(g.id||'').replace(/\D/g,'');
    return /^\d{15,24}$/.test(idd)&&idd===ref.value;
  })||null;
}

function showSiteToast(message){const t=$('siteToast');t.textContent=message;t.classList.add('visible');clearTimeout(showSiteToast.timer);showSiteToast.timer=setTimeout(()=>t.classList.remove('visible'),3500)}
async function copyGroupLink(id){const link=detailUrl(id);try{await navigator.clipboard.writeText(link);showSiteToast('Link copiado!')}catch{const input=$('detailsLink');input.focus();input.select();showSiteToast('Selecione e copie o link exibido')}}
async function shareGroup(id){const g=groups.find(x=>String(x.id)===String(id));const data={title:g?.name||'Fabi Grupos',text:'Confira este grupo no Fabi Grupos',url:detailUrl(id)};try{if(navigator.share){await navigator.share(data);return}}catch(e){if(e.name==='AbortError')return}await copyGroupLink(id)}
const cats=['Tecnologia','Jogos','Estudos','Notícias','Amizade','Futebol','Música','Negócios','Comunidades','Outros'];
const themeKey='fabi-grupos-theme';
const safeUrl=url=>{if(typeof url!=='string'||!/^https:\/\//i.test(url.trim()))return null;try{const u=new URL(url.trim());return u.protocol==='https:'?u.href:null}catch{return null}};
const niceInt=n=>Number(n||0).toLocaleString('pt-BR');
const dateFmt=(s)=>{const d=new Date(s||Date.now());return isNaN(d)?'—':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric'})};

function applyTheme(theme){
  const next=theme==='dark'?'dark':'light';
  document.documentElement.dataset.theme=next;
  $('themeToggle')?.setAttribute('aria-label',next==='light'?'Ativar modo escuro':'Ativar modo claro');
  $('themeToggle')?.setAttribute('title',next==='light'?'Ativar modo escuro':'Ativar modo claro');
  if($('themeToggleIcon'))$('themeToggleIcon').textContent=next==='light'?'☾':'☀';
  const meta=$('themeMeta');if(meta)meta.content=next==='light'?'#f8f8fe':'#101326';
  try{localStorage.setItem(themeKey,next)}catch{}
}
let startingTheme='light';try{startingTheme=localStorage.getItem(themeKey)||((window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light')}catch{}
applyTheme(startingTheme);
$('themeToggle')?.addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light'));
$('adminThemeToggle')?.addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light'));
$('year').textContent=String(new Date().getFullYear());

function toast(target,msg,error=false){const n=$(target);if(!n)return;n.textContent=msg;n.className='toast show'+(error?' error':'')}
function drawEmpty(root,title,details){root.replaceChildren();const e=el('div','empty-state');e.append(el('strong','',title),el('p','',details));root.append(e)}
function createButton(label,fn,cls='mini-btn'){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b}
// O redirecionamento /r/ passa pelo proxy e pelo backend: mostra "Abrindo…"
// no clique para a pessoa não clicar duas vezes achando que não funcionou.
function armarBotaoEntrar(link){link.addEventListener('click',()=>{if(link.dataset.abrindo)return;link.dataset.abrindo='1';const original=link.innerHTML;link.innerHTML='Abrindo… <span aria-hidden="true">↗</span>';link.classList.add('is-loading');setTimeout(()=>{delete link.dataset.abrindo;link.innerHTML=original;link.classList.remove('is-loading')},4000)})}
function createBadge(text,cl='mini-tag'){return el('span',cl,text)}

async function api(path,opts={}){
  const abort=new AbortController();
  const timeout=setTimeout(()=>abort.abort(),20000);
  try{
    const res=await fetch(API+path,{...opts,signal:abort.signal,headers:{...(opts.headers||{}),'Accept':'application/json'},credentials:'same-origin'});
    const value=await res.json().catch(()=>({}));
    if(!res.ok)throw Error(value.error||value.message||('Serviço indisponível ('+res.status+')'));
    return value;
  }finally{clearTimeout(timeout)}
}

async function freeBumpGroup(groupId){
  const group=groups.find(g=>String(g.id)===String(groupId));
  if(!group)return;
  // Lote "Meus grupos juntos + boost de canal": canais também podem usar o
  // impulso gratuito (o backend aceita canais agora) — texto por tipo.
  const ehCanal=groupKind(group)==='channel';
  if(!confirm('Subir este '+(ehCanal?'canal':'grupo')+' gratuitamente agora? O impulso dura 24 horas e pode ser renovado uma vez por dia.'))return;
  try{
    const data=await api('/boost/free',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({groupId:String(groupId)})});
    if(data.group)Object.assign(group,data.group);
    render();v51AtualizarFomo();
    showSiteToast('↟ '+(ehCanal?'Canal':'Grupo')+' subiu como recém-publicado! O próximo impulso gratuito estará disponível em 24 horas.');
    if(window.FabiGruposPublic?.reload)setTimeout(()=>window.FabiGruposPublic.reload().catch(()=>{}),350);
  }catch(error){showSiteToast(error.message||'Não foi possível impulsionar gratuitamente agora.');}
}

function openBackdrop(id){lastFocus=document.activeElement;const modal=$(id);modal.classList.add('show');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden'}
function closeBackdrop(id){const modal=$(id);modal.classList.remove('show');modal.setAttribute('aria-hidden','true');document.body.style.overflow='';lastFocus?.focus?.()}
function openModal(kind,gid){
 boostId=gid||null;openBackdrop('modal');$('modalToast').className='toast';
 $('submitForm').classList.toggle('hidden',kind==='boost');$('boostForm').classList.toggle('hidden',kind!=='boost');
 $('modalTitle').textContent=kind==='boost'?'Impulsione e brilhe no catálogo':'Divulgue seu grupo em poucos segundos.';
 $('modalKicker').textContent=kind==='boost'?'destaque do dia + anúncio':'✦ PRÉVIA AUTOMÁTICA';
 $('modalSub').textContent=kind==='boost'?'Seu grupo entra nos Destaques do Dia, aparece como anúncio no catálogo e ganha prioridade de visibilidade. Qualquer pessoa pode impulsionar — não concede administração.':'Cole o convite. A Fabi lê a foto, o nome e a descrição do grupo, sugere regras e monta a prévia para você confirmar.';
 const group=groups.find(g=>String(g.id)===String(gid))||(typeof duplicateRecord!=='undefined'&&duplicateRecord?.group?.id===gid?duplicateRecord.group:null);$('boostName').textContent=group?'✦ '+group.name:'';
 if(kind==='submit'&&$('inviteWhatsApp').value.trim())checkInviteNow();
 if(kind==='boost'){boostSelecionarPagamento('pix');boostGoldsCarregarSaldo();}
 $('closeModal').focus();
}
function closeModal(){closeBackdrop('modal')}
for(const btn of document.querySelectorAll('[data-modal]'))btn.addEventListener('click',()=>openModal(btn.dataset.modal));
$('closeModal').onclick=closeModal;$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});


// [grupos-adultos:inicio] Proteção +18 (2026-12-18): grupo adulto
// fica fora do catálogo até o opt-in "Mostrar +18" (localStorage),
// capa borrada com selo e descrição só atrás do aviso no detalhe.
const FG_ADULTOS_SEED=['19dac027d5e5483f21cb4bb6'];
const FG_ADULTO_FORTE=['swing','cuckold','troca de casais','troca de casal','sexo explicito','conteudo adulto','pornografia','porno','xvideos','onlyfans','nudes','nudez','putaria','sex shop','acompanhantes','garotas de programa','+18','18+','somente adultos','proibido para menores','hentai','cabare','bokep'];
const FG_ADULTO_FRACO=['corno','safado','safada','tesao','sensual','erotico','sexy','libido','fetiche'];
function fgNormalizar(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function fgGrupoAdulto(g){
 if(!g)return false;
 if(g.adulto===true||g.adult===true||g.nsfw===true||g.maior18===true)return true;
 if(FG_ADULTOS_SEED.includes(String(g.id||'')))return true;
 if(String(g.name||'').includes('🔞')||String(g.category||'').includes('🔞'))return true;
 const texto=fgNormalizar([g.name,g.description,g.category].filter(Boolean).join(' '));
 if(!texto)return false;
 for(const termo of FG_ADULTO_FORTE){const re=new RegExp('(^|[^a-z0-9])'+termo.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'\\s+')+'([^a-z0-9]|$)');if(re.test(texto))return true}
 let fracos=0;for(const termo of FG_ADULTO_FRACO){if(new RegExp('(^|[^a-z0-9])'+termo+'([^a-z0-9]|$)').test(texto))fracos++}
 return fracos>=2;
}
function fgMostrarAdultos(){try{return localStorage.getItem('fg_mostrar_adultos')==='1'}catch(_){return false}}
function fgDefinirMostrarAdultos(v){try{localStorage.setItem('fg_mostrar_adultos',v?'1':'0')}catch(_){}}
// [grupos-adultos:fim]
// Lote SEO 2026-12-30: grupo de teste/desativado fora do catalogo publico e
// descricao sanitizada (codigo vazado class="..." e link de convite cru).
function fgGrupoTeste(g){return /(^|\s)(teste|testar|testes|test|desativado)(\s|$|🤖)/i.test(String((g&&g.name)||''))}
function fgDescricaoLimpa(t){return String(t||'').replace(/class="[^"]*">/g,'').replace(/https?:\/\/chat\.whatsapp\.com\/\S+/g,'').replace(/\s+/g,' ').trim()}

function groupKind(group){return group.type==='channel'?'channel':'group'}
function communityLabel(group){return groupKind(group)==='channel'?'Canal':'Grupo'}
function themeFor(cat){const n=String(cat||'').toLowerCase();if(/jog|game|pok|arena/.test(n))return {icon:'🎮',label:'games'};if(/estud|escola|curso|concurs/.test(n))return {icon:'📚',label:'studies'};if(/fut|esport/.test(n))return {icon:'⚽',label:'sports'};if(/mús|art|filme|série/.test(n))return {icon:'🎵',label:'culture'};if(/amiz|namoro|conhecer|social|comunid/.test(n))return {icon:'💬',label:'social'};return {icon:'✳',label:'tech'}}
// Primeira letra de verdade do nome (pula parênteses, emojis e símbolos).
// Evita avatar mostrando "(" para "(Adms)..." ou "✳" genérico sem foto.
function firstLetterFor(name){for(const ch of String(name||'')){if(/\p{L}/u.test(ch))return ch.toUpperCase()}return ''}
function initialsFor(name){const letters=String(name||'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>firstLetterFor(w)).filter(Boolean);return letters.join('')||'✳'}
// Lote fotos/links: onerror SEMPRE antes do src (erro rápido/cacheado não
// escapa), alt vazio (nome vai ao lado; nunca texto quebrado visível) e
// fallback degradê+inicial no mesmo espaço reservado. src vazio/inválido
// nem cria <img>. [fg-foto-helpers:inicio]
function fgAplicarFallbackFoto(img,fallback){if(!img||(img.dataset&&img.dataset.fgFotoErro))return false;if(img.dataset)img.dataset.fgFotoErro='1';if(fallback&&img.parentNode&&img.replaceWith)img.replaceWith(fallback);else if(img.remove)img.remove();return true}
function fgPrepararImgFoto(img,url,fallback){img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.onerror=()=>fgAplicarFallbackFoto(img,fallback);img.src=url;return img}
// [fg-foto-helpers:fim]
function imageOrIcon(group){const fallback=el('div','group-avatar',initialsFor(group.name));fallback.setAttribute('aria-hidden','true');const url=safeUrl(group.photo);if(!url)return fallback;const img=document.createElement('img');img.className='group-avatar';return fgPrepararImgFoto(img,url,fallback)}
/* Origem do clique (UTM interno): card=catalogo, detalhe=detalhe, ranking=ranking, em-alta=em-alta, semana=semana, anuncio=anuncio. */
function joinUrl(group,origem='catalogo'){return API+'/r/'+encodeURIComponent(group.id)+'?src='+encodeURIComponent(origem||'catalogo')}
// Lote /grupos: mesmo critério que o card usa para os selos "✓ Verificado" e "🛡 FREE / 💎 PRO".
function isVerifiedGroup(group){return Boolean(group&&(group.autoPublished||group.verifiedBy==='fabi'||group.verifiedAt))}
function isFabiConnected(group){return Boolean(group&&group.managed)}
// Lote /grupos: posição do grupo no ranking ao vivo do dia (Top 10); Infinity = fora do Top 10.
function liveRankPosition(group,key){const list=window.__fabiLiveRanking&&window.__fabiLiveRanking[key];if(!Array.isArray(list))return Infinity;const id=String(group.id||'');const nome=String(group.name||'').trim();const idx=list.findIndex(row=>String(row.grupoId||row.id||'')===id||(nome&&String(row.nome||'').trim()===nome));if(idx<0)return Infinity;const pos=Number(list[idx].posicao)||idx+1;return pos>=1&&pos<=10?pos:Infinity}
function liveRankBadges(group){const out=[];const a=liveRankPosition(group,'ativos');if(a!==Infinity)out.push({pos:a,kind:'ativos'});const g=liveRankPosition(group,'golds');if(g!==Infinity)out.push({pos:g,kind:'golds'});return out}

function makePhotoBackdrop(group){
 const url=safeUrl(group.photo);
 if(!url)return null;
 const img=document.createElement('img');
 img.className='cover-backdrop'; return fgPrepararImgFoto(img,url,null);
}
function card(group){
 const theme=themeFor(group.category),boosted=Boolean(group.boostUntil&&Date.parse(group.boostUntil)>Date.now());
 const verified=isVerifiedGroup(group);
 const article=el('article','fg53-card');article.dataset.theme=theme.label;if(fgViewsIdValido(group.id))article.dataset.groupId=String(group.id).toLowerCase();article.classList.toggle('is-boosted',boosted);article.classList.toggle('is-fixed-featured',Boolean(group.freeHighlight));
 const adulto=fgGrupoAdulto(group);
 const media=el('div','fg53-card-media'+(adulto?' fg-adulto-media':''));
 const photo=safeUrl(group.photo);
 // Fallback atrás da foto desde o início: carregando ou com erro, o que
 // aparece é degradê+iniciais, sem alt visível e sem piscar o layout.
 media.append(el('div','fg53-card-fallback',initialsFor(group.name)));
 if(photo){const img=document.createElement('img');media.append(fgPrepararImgFoto(img,photo,null))}
 media.append(el('span','fg53-card-cat',theme.icon+' '+(group.category||'Comunidade')));
 if(adulto)media.append(el('span','fg-adulto-selo','🔞 +18'));
 const flags=el('div','fg53-card-flags');
 if(boosted)flags.append(el('span','fg53-vip','✦ VIP'));
 if(group.freeHighlight){const active=String(group.freeHighlight).includes('ativo');flags.append(el('span','fg53-free-highlight',active?'⚡ MAIS ATIVO':'★ MAIS RICO'));media.append(el('span','fg53-fixed-ribbon '+(active?'is-active':'is-rich'),active?'⚡ Mais ativo hoje':'★ Mais rico'));media.append(el('span','fg53-fixed-star',active?'⚡':'★'));}
 for(const badge of liveRankBadges(group))flags.append(el('span','fg53-vip fg53-rank-badge',badge.kind==='ativos'?'🔥 #'+badge.pos+' mais ativo':'💎 #'+badge.pos+' mais rico'));
 if(group.managed)flags.append(el('span','fg53-managed',group.plan==='free'?'🛡 FREE':group.plan==='pro'?'💎 PRO':'✓ FABI'));
 media.append(flags);
 const favorite=createButton(isFavorite(group.id)?'♥':'♡',()=>toggleFavorite(group.id),'fg53-card-fav');
 favorite.setAttribute('aria-label',isFavorite(group.id)?'Remover dos favoritos':'Salvar nos favoritos');favorite.title=favorite.getAttribute('aria-label');media.append(favorite);
 const body=el('div','fg53-card-body');
 const cardTitle=el('h3','');const cardLink=document.createElement('a');cardLink.href=detailUrl(group.id);cardLink.textContent=group.name||'Grupo sem nome';cardLink.style.color='inherit';cardLink.style.textDecoration='none';cardTitle.append(cardLink);body.append(cardTitle);
 body.append(el('p','',adulto?'🔞 Comunidade adulta. Descrição disponível apenas na página do grupo, após o aviso +18.':(fgDescricaoLimpa(group.description)||'Conheça esta comunidade e venha conversar com a gente.').slice(0,190)));
 const meta=el('div','fg53-card-meta');
 meta.append(el('span','',group.members>0?'👥 '+niceInt(group.members)+' membros':'👥 Comunidade ativa'));
 meta.append(eyeViewsSpan(group.views||group.clicks||0));
 meta.append(el('span','',verified?'✓ Verificado':'✓ Divulgado'));
 body.append(meta);
 const foot=el('div','fg53-card-foot');
 // Lote catálogo v4: o "Entrar" abre o modal de detalhes (o botão que
 // entra de fato é o #detailsJoin dentro do modal). Não é mais link
 // externo — por isso NÃO usa armarBotaoEntrar aqui (o "Abrindo…"
 // travado por 4 s não faz sentido para o modal). O armarBotaoEntrar
 // continua existindo: o Top 10 e o modal de pessoa têm a cópia deles
 // em v53.js e seguem entrando direto.
 const join=document.createElement('button');join.type='button';join.className='fg53-join';join.innerHTML=(groupKind(group)==='channel'?'Seguir canal':'Entrar no grupo')+' <span aria-hidden="true">↗</span>';
 join.setAttribute('aria-label','Ver detalhes e entrar '+(groupKind(group)==='channel'?'no canal ':'no grupo ')+String(group.name||'grupo'));
 join.addEventListener('click',()=>openDetails(group.id,false,'catalogo'));
 // Lote catálogo v4: rodapé com 2 botões — "Entrar" + "Turbinar".
 // O "Detalhes" foi absorvido pelo "Entrar"; o impulso gratuito ↟
 // foi para dentro do fluxo Turbinar (aba Grátis); o ✦ virou o
 // botão "Turbinar" (Pix ou Golds).
 const boost=createButton('✦ Turbinar',()=>openModal('boost',group.id),'fg53-btn-turbinar');boost.setAttribute('aria-label','Turbinar '+String(group.name||'grupo'));boost.title=boosted?'Renovar destaque':'Turbinar grupo com Pix ou Golds';
 foot.append(join,boost);article.append(media,body,foot);
 media.addEventListener('click',e=>{if(!e.target.closest('a,button'))openDetails(group.id)});
 body.addEventListener('click',e=>{if(!e.target.closest('a,button'))openDetails(group.id)});
 return article;
}
function configureCategories(){
  const _fa=$('filtroAdultos');if(_fa)_fa.checked=fgMostrarAdultos();
  const available=[...new Set(groups.map(g=>g.category||'Outros'))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const sel=$('category');
  const selected=sel.value;
  sel.replaceChildren(new Option('Todas',''));
  for(const c of available)sel.add(new Option(c,c));
  sel.value=selected;

  const submit=$('submitCategory');
  submit.replaceChildren();
  for(const c of cats)submit.add(new Option(c,c));
  for(const c of available)if(!cats.includes(c))submit.add(new Option(c,c));

  const chips=$('chips');
  chips.replaceChildren();
  for(const cat of ['',...available.slice(0,8)]){
    const chip=createButton(cat||'Todos',()=>{sel.value=cat;page=1;render();closeMobileFilters()},'chip');
    chip.dataset.cat=cat;
    chip.classList.toggle('active',selected===cat);
    chips.append(chip);
  }
}

// Lote /grupos notificações: ícone de visualizações próprio (SVG inline,
// sem emoji) — usado nos 5 pontos que exibiam o olho: card do catálogo,
// card "Meus grupos", herói, destaque e recentes (v53.js tem a cópia
// dele). O contador de membros (👥) continua antes, na mesma ordem.
const EYE_SVG_PATH='M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z';
function eyeSvgMarkup(){return '<svg class="fg53-eye-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+EYE_SVG_PATH+'"/><circle cx="12" cy="12" r="2.8"/></svg>'}
// Lote views (2026-12-12): contagem compacta pt-BR + dedupe/lote das
// impressões do catálogo. Helpers puros (sem DOM) entre os marcadores
// abaixo — os testes extraem este trecho do arquivo final e testam o
// código real, sem duplicar a lógica.
// [fg-views-helpers:inicio]
// Regra: < 1.000 mostra o inteiro; a partir daí usa mil/mi/bi truncando
// (nunca arredonda para cima: prova social não infla). Abaixo de 10 na
// unidade, 1 casa decimal (vírgula), sem ",0"; de 10 em diante, inteiro.
// Ex.: 999→"999", 1.234→"1,2 mil", 12.345→"12 mil", 1.234.567→"1,2 mi".
function fgViewsCompacto(n){
  const v=Math.floor(Number(n)||0);
  if(!(v>0))return '0';
  if(v<1000)return String(v);
  const unidades=[[1e9,'bi'],[1e6,'mi'],[1e3,'mil']];
  for(const [div,sufixo] of unidades){
    if(v>=div){
      const q=v/div;
      if(q<10){
        const truncado=Math.floor(q*10)/10;
        return (Number.isInteger(truncado)?String(truncado):truncado.toFixed(1).replace('.',','))+' '+sufixo;
      }
      return Math.floor(q)+' '+sufixo;
    }
  }
  return String(v);
}
function fgViewsIdValido(id){const s=String(id||'').trim().toLowerCase();return /^[a-f0-9]{24}$/.test(s)?s:null}
// Ids novos: válidos, sem repetir dentro da lista e fora dos já conhecidos
// (persistidos na sessão + tentados nesta página + já na fila).
function fgViewsNovos(ids,jaConhecidos){
  const conhecidos=new Set();
  for(const x of (jaConhecidos||[])){const id=fgViewsIdValido(x);if(id)conhecidos.add(id)}
  const novos=[];
  for(const x of (ids||[])){
    const id=fgViewsIdValido(x);
    if(id&&!conhecidos.has(id)){conhecidos.add(id);novos.push(id)}
  }
  return novos;
}
// Lotes de no máximo `tamanho` (contrato do POST /views: máx. 60).
function fgViewsLotes(ids,tamanho){
  const max=Math.max(1,Math.floor(Number(tamanho)||60));
  const lotes=[];
  for(let i=0;i<(ids||[]).length;i+=max)lotes.push(ids.slice(i,i+max));
  return lotes;
}
// [fg-views-helpers:fim]
function eyeViewsSpan(views,extraCls){const s=el('span','fg53-views'+(extraCls?' '+extraCls:''));s.title=niceInt(views)+' visualizações';s.innerHTML=eyeSvgMarkup();s.append(document.createTextNode(' '+fgViewsCompacto(views)));return s}
// Lote views (2026-12-12): impressão no catálogo conta como visualização.
// IntersectionObserver nos cards renderizados; cada grupo conta no máximo
// 1 impressão por sessão do navegador (sessionStorage). Ids são agrupados
// e enviados em lote para POST /views (máx. 60 por chamada). Falha do
// endpoint é silenciosa (ex.: lib ainda não ativada no restart) e nunca
// quebra o catálogo: o id fica marcado como "tentado" nesta página para
// não reenviar a cada re-render, mas só é persistido na sessão após o
// envio confirmado — numa próxima página da mesma sessão, se o endpoint
// já estiver ativo, a impressão ainda conta.
const FG_VIEWS_SESSAO_KEY='fabi-grupos-views-impressao-v1';
const FG_VIEWS_LOTE_MAX=60;
let fgViewsPersistidos=null;
const fgViewsTentados=new Set();
let fgViewsFila=[];
let fgViewsTimer=null;
let fgViewsEnviando=false;
let fgViewsObserver=null;
function fgViewsCarregarPersistidos(){
  if(fgViewsPersistidos)return fgViewsPersistidos;
  fgViewsPersistidos=new Set();
  try{
    const salvos=JSON.parse(sessionStorage.getItem(FG_VIEWS_SESSAO_KEY)||'[]');
    if(Array.isArray(salvos))for(const id of fgViewsNovos(salvos,[]))fgViewsPersistidos.add(id);
  }catch(_){}
  return fgViewsPersistidos;
}
function fgViewsSalvarPersistidos(){
  try{sessionStorage.setItem(FG_VIEWS_SESSAO_KEY,JSON.stringify([...fgViewsCarregarPersistidos()].slice(-600)))}catch(_){}
}
function fgViewsConhecidos(){return [...fgViewsCarregarPersistidos(),...fgViewsTentados,...fgViewsFila]}
function fgViewsEnfileirar(id){
  const novos=fgViewsNovos([id],fgViewsConhecidos());
  if(!novos.length)return;
  fgViewsFila.push(novos[0]);
  if(fgViewsFila.length>=FG_VIEWS_LOTE_MAX){fgViewsFlush();return}
  clearTimeout(fgViewsTimer);
  fgViewsTimer=setTimeout(fgViewsFlush,2500);
}
function fgViewsFlush(){
  clearTimeout(fgViewsTimer);fgViewsTimer=null;
  if(fgViewsEnviando||!fgViewsFila.length)return;
  const lote=fgViewsLotes(fgViewsFila,FG_VIEWS_LOTE_MAX)[0];
  fgViewsFila=fgViewsFila.slice(lote.length);
  for(const id of lote)fgViewsTentados.add(id);
  fgViewsEnviando=true;
  api('/views',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:lote}),keepalive:true})
    .then(()=>{const persistidos=fgViewsCarregarPersistidos();for(const id of lote)persistidos.add(id);fgViewsSalvarPersistidos()})
    .catch(()=>{})
    .finally(()=>{fgViewsEnviando=false;if(fgViewsFila.length)fgViewsFlush()});
}
function fgViewsObservarCards(root){
  if(!root)return;
  const cards=[...root.querySelectorAll('.fg53-card[data-group-id]')];
  if(!cards.length)return;
  if(!('IntersectionObserver' in window)){
    // Navegador antigo sem IntersectionObserver: conta os cards da página
    // renderizada (a paginação limita a 12) em vez de não contar nada.
    for(const cardEl of cards)fgViewsEnfileirar(cardEl.dataset.groupId);
    return;
  }
  if(!fgViewsObserver){
    fgViewsObserver=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting&&entry.intersectionRatio>=0.35){
          fgViewsObserver.unobserve(entry.target);
          fgViewsEnfileirar(entry.target.dataset.groupId);
        }
      }
    },{threshold:[0.35]});
  }
  const conhecidos=new Set(fgViewsConhecidos());
  for(const cardEl of cards){
    const id=fgViewsIdValido(cardEl.dataset.groupId);
    if(id&&!conhecidos.has(id))fgViewsObserver.observe(cardEl);
  }
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')fgViewsFlush()});
window.addEventListener('pagehide',fgViewsFlush);

// Lote /grupos ordem Top 1: ordem "Em destaque" (padrão) —
// 1) Top 1 mais rico do dia (liveRankPosition(g,'golds')===1);
// 2) Top 1 mais ativo do dia (liveRankPosition(g,'ativos')===1); se o
//    mesmo grupo lidera os dois, é UM card, na camada 1;
// 3) turbinados recentes, pagos antes de grátis (preserva a regra
//    comercial atual): 3a pagos ativos por boostStartedAt DESC quando o
//    payload traz (emitido pelo lib desde este lote: início exato do
//    boost Pix, ou boostData.boostStart do boost Golds), fallback
//    boostUntil DESC — proxy que favorece planos longos, porque
//    boostUntil = início + duração do plano; 3b grátis ativos por
//    freeBumpAt DESC (início exato do impulso);
// 4) publicados recentemente: createdAt DESC, fallback updatedAt.
// O destaque fixo do dia (freeHighlight) NÃO é mais camada própria: ele
// marca exatamente os mesmos dois grupos das camadas 1–2 (fechamento
// diário). Fica só como fallback quando o /live-ranking ainda não
// carregou ou falhou — nesse caso um grupo conta como Top 1 rico/ativo
// se o freeHighlight contiver 'rico'/'ativo'. Quando o ranking carrega,
// o fallback deixa de ser usado. Selos e fita do freeHighlight continuam
// (card/modal), só a camada de ordenação some.
// Desempate final: membros DESC, depois id ASC (ordem determinística).
function melhorPosicaoRanking(g){return Math.min(liveRankPosition(g,'golds'),liveRankPosition(g,'ativos'))}
function compararDestaque(a,b){
  const rankingOk=Array.isArray(window.__fabiLiveRanking?.golds)&&Array.isArray(window.__fabiLiveRanking?.ativos)&&(window.__fabiLiveRanking.golds.length||window.__fabiLiveRanking.ativos.length);
  const topRico=g=>liveRankPosition(g,'golds')===1||(!rankingOk&&String(g.freeHighlight||'').toLowerCase().includes('rico'));
  const topAtivo=g=>liveRankPosition(g,'ativos')===1||(!rankingOk&&String(g.freeHighlight||'').toLowerCase().includes('ativo'));
  const camada=g=>topRico(g)?1:topAtivo(g)?2:(Date.parse(g.boostUntil||0)>Date.now()?3:(Date.parse(g.freeBumpUntil||0)>Date.now()?4:5));
  const boostPagoRecente=g=>{const t=Date.parse(g.boostStartedAt||'');return Number.isFinite(t)?t:Date.parse(g.boostUntil||0)};
  const bumpRecente=g=>Date.parse(g.freeBumpAt||0);
  const recente=g=>Date.parse(g.createdAt||g.updatedAt||0);
  const ca=camada(a),cb=camada(b);
  return ca-cb
    ||(ca===3?boostPagoRecente(b)-boostPagoRecente(a):0)
    ||(ca===4?bumpRecente(b)-bumpRecente(a):0)
    ||(ca===5?recente(b)-recente(a):0)
    ||(b.members||0)-(a.members||0)
    ||String(a.id||'').localeCompare(String(b.id||''));
}

function filteredGroups(){
  const q=$('search').value.toLocaleLowerCase('pt-BR').trim();
  const cat=$('category').value;
  const sort=$('sort').value;
  const onlyVerified=$('filtroVerificados')?.checked===true;
  const onlyFabi=$('filtroFabi')?.checked===true;
  const mostrarAdultos=fgMostrarAdultos();
  const list=groups.filter(g=>!fgGrupoTeste(g)&&(mostrarAdultos||!fgGrupoAdulto(g))&&(!onlyFavorites||isFavorite(g.id))&&(!typeFilter||groupKind(g)===typeFilter)&&(!cat||g.category===cat)&&(!onlyVerified||isVerifiedGroup(g))&&(!onlyFabi||isFabiConnected(g))&&(!q||(`${g.name||''} ${g.description||''} ${g.category||''}`).toLocaleLowerCase('pt-BR').includes(q)));
  list.sort((a,b)=>{
    if(sort==='name')return (a.name||'').localeCompare(b.name||'','pt-BR');
    if(sort==='members')return (b.members||0)-(a.members||0);
    if(sort==='recent')return Date.parse(b.createdAt||b.updatedAt||0)-Date.parse(a.createdAt||a.updatedAt||0);
    if(sort==='ativos'||sort==='golds'){
      const pa=liveRankPosition(a,sort),pb=liveRankPosition(b,sort);
      if(pa!==pb)return pa-pb; // Top 10 primeiro, por posição; fora do Top 10 cai no critério featured abaixo.
    }
    return compararDestaque(a,b);
  });
  return {list,q,cat};
}


function render(){
  const {list,cat,q}=filteredGroups();
  for(const chip of $('chips').children)chip.classList.toggle('active',chip.dataset.cat===cat);
  $('favoritesFilter').setAttribute('aria-pressed',String(onlyFavorites));$('favoritesFilter').classList.toggle('selected',onlyFavorites);
  // Lote v5: o chip "♡ Favoritos" da linha de filtros espelha o botão
  // da toolbar — os dois leem/escrevem o mesmo onlyFavorites.
  const favChip=$('filtroFavoritos');if(favChip)favChip.checked=onlyFavorites;
  $('resultsCount').textContent=niceInt(list.length)+' '+(typeFilter==='channel'?'canal'+(list.length===1?'':'is'):typeFilter==='group'?'grupo'+(list.length===1?'':'s'):'comunidade'+(list.length===1?'':'s'))+' encontrado'+(list.length===1?'':'s');
  const root=$('groups');v51EstacionarAnuncioPush();root.replaceChildren();
  if(!list.length){drawEmpty(root,onlyFavorites?'Nenhum favorito encontrado':q?'Nenhuma comunidade encontrada':'Nenhuma comunidade publicada ainda',onlyFavorites?'Salve grupos ou canais tocando no coração de cada card.':q?'Tente outras palavras ou categorias.':'Cadastre gratuitamente seu grupo ou canal para aparecer aqui.');$('pagination').replaceChildren();return}
  const per=12,pages=Math.max(1,Math.ceil(list.length/per));page=Math.min(page,pages);
  for(const g of list.slice((page-1)*per,page*per))root.append(card(g));
  v51InserirAnuncioPush(root);
  fgViewsObservarCards(root);
  const pager=$('pagination');pager.replaceChildren();
  if(pages>1){
    const prev=createButton('← Anterior',()=>{page--;render();document.querySelector('#explorar').scrollIntoView({block:'start'})});
    prev.disabled=page<=1;
    const next=createButton('Próxima →',()=>{page++;render();document.querySelector('#explorar').scrollIntoView({block:'start'})});
    next.disabled=page>=pages;
    pager.append(prev,el('span','',page+' de '+pages),next);
  }
}

// Lote /grupos: quando o ranking ao vivo chegar (v53), os selos de posição aparecem nos cards.
window.addEventListener('fabi-live-ranking',()=>{if(groups.length)render()});


/* ========== Anúncio rotativo de grupos impulsionados (V50.1) ========== */
function isBoosted(g){
  return Boolean(g && g.boostUntil && Date.parse(g.boostUntil) > Date.now());
}
let _fabiAdTimer = null;
let _fabiAdHideTimer = null;
let _fabiAdProgressTimer = null;
let _fabiAdIndex = 0;
let _fabiAdClosedUntil = 0;

function getBoostedList(){
  return (groups || []).filter(g=>isBoosted(g)&&!fgGrupoAdulto(g)&&!fgGrupoTeste(g)).sort((a,b) => Date.parse(b.boostUntil||0) - Date.parse(a.boostUntil||0));
}

function showSponsoredAd(group){
  const root = $('fabiSponsoredAd');
  if (!root || !group) return;
  if (Date.now() < _fabiAdClosedUntil) return;

  const avatarEl = $('fabiAdAvatar');
  avatarEl.replaceChildren();
  const photo = imageOrIcon(group);
  if (photo && photo.tagName === 'IMG') {
    photo.style.width = '100%'; photo.style.height = '100%'; photo.style.objectFit = 'cover';
    avatarEl.append(photo);
  } else if (photo) {
    avatarEl.append(photo);
  } else {
    avatarEl.textContent = (group.name || '?')[0].toUpperCase();
  }

  $('fabiAdName').textContent = group.name || 'Comunidade';
  $('fabiAdDesc').textContent = (fgDescricaoLimpa(group.description) || 'Comunidade impulsionada no catálogo Fabi Grupos.').slice(0, 110);
  const meta = $('fabiAdMeta');
  meta.replaceChildren();
  if (group.members > 0) meta.append(el('span', '', '👥 ' + niceInt(group.members)));
  if (group.category) meta.append(el('span', '', group.category));
  meta.append(el('span', '', '✦ Impulsionado'));

  const join = $('fabiAdJoin');
  join.href = joinUrl(group, 'anuncio');
  join.textContent = (groupKind(group) === 'channel' ? 'Seguir canal ↗' : 'Entrar no grupo ↗');

  $('fabiAdBoost').onclick = () => { hideSponsoredAd(true); openModal('boost', group.id); };

  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('is-visible'));

  // Progress bar (show for ~14s)
  const bar = $('fabiAdProgress');
  if (bar) {
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(1)';
    requestAnimationFrame(() => {
      bar.style.transition = 'transform 14s linear';
      bar.style.transform = 'scaleX(0)';
    });
  }

  clearTimeout(_fabiAdHideTimer);
  _fabiAdHideTimer = setTimeout(() => hideSponsoredAd(false), 14500);
}

function hideSponsoredAd(userClosed){
  const root = $('fabiSponsoredAd');
  if (!root) return;
  root.classList.remove('is-visible');
  setTimeout(() => { root.hidden = true; }, 420);
  clearTimeout(_fabiAdHideTimer);
  if (userClosed) {
    // user closed → wait longer before next
    _fabiAdClosedUntil = Date.now() + 90000; // 90s
  }
}

function scheduleNextSponsoredAd(){
  clearTimeout(_fabiAdTimer);
  const boosted = getBoostedList();
  if (!boosted.length) return;

  // First appearance after 8–14s, then every 28–42s
  const delay = (_fabiAdIndex === 0) ? (8000 + Math.random()*6000) : (28000 + Math.random()*14000);
  _fabiAdTimer = setTimeout(() => {
    if (Date.now() < _fabiAdClosedUntil) {
      scheduleNextSponsoredAd();
      return;
    }
    const list = getBoostedList();
    if (!list.length) return;
    const group = list[_fabiAdIndex % list.length];
    _fabiAdIndex++;
    showSponsoredAd(group);
    scheduleNextSponsoredAd();
  }, delay);
}

function initSponsoredAds(){
  const closeBtn = $('fabiAdClose');
  if (closeBtn) closeBtn.onclick = () => hideSponsoredAd(true);
  // Start after groups loaded
  scheduleNextSponsoredAd();
}

async function loadGroups(){
  try{
    const data=await api('/public');
    groups=Array.isArray(data.groups)?data.groups:[];
    const total=data.total||groups.length;
    const catCount=new Set(groups.map(g=>g.category||'Outros')).size;
    $('totalGroups').textContent=niceInt(total);
    $('totalCategories').textContent=niceInt(catCount);
    // Lote grupos-header: membros/visualizações reais somados do catálogo público.
    const _tm=$('totalMembers'),_tv=$('totalViews');
    if(_tm)_tm.textContent=niceInt(groups.reduce((s,g)=>s+(Number(g.members)||0),0));
    if(_tv)_tv.textContent=niceInt(groups.reduce((s,g)=>s+(Number(g.views||g.clicks)||0),0));
    configureCategories();
    render();
    initSponsoredAds();
    const params=new URLSearchParams(location.search);
    const requested=params.get('grupo'),sponsor=params.get('patrocinar');
    if(sponsor){const found=v51FindGroup(sponsor);if(found)openModal('boost',found.id);else showSiteToast('Comunidade indisponível ou não publicada.')}
    else if(requested){const found=v51FindGroup(requested);const destino=fgDestinoLinkAntigo({grupo:requested,patrocinar:sponsor,admin:params.has('admin')},found);if(destino.acao==='redirect')location.replace(detailUrl(found.id));else if(destino.acao==='modal')openDetails(found.id,true);else showSiteToast('Comunidade indisponível ou não publicada.')}
  }catch(err){
    drawEmpty($('groups'),'Não foi possível carregar o catálogo',err.message+' · Verifique se a API e o proxy da Vercel estão ativos.');
    $('totalGroups').textContent='—';
  }
}

function openDetails(id,fromUrl=false,origem='detalhe'){
 detailId=id;const group=groups.find(g=>String(g.id)===String(id));if(!group)return;
 if(!viewedDetails.has(String(id))){viewedDetails.add(String(id));api('/view/'+encodeURIComponent(String(id)),{method:'POST'}).catch(()=>{});}
 if(!fromUrl){if(!detailReturnUrl)detailReturnUrl=location.pathname+location.search+location.hash;history.pushState({group:id},'',detailUrl(id))}
 const boosted=Boolean(group.boostUntil&&Date.parse(group.boostUntil)>Date.now());
 $('detailsTitle').textContent=group.name||'Grupo';
 const adultoDetalhe=fgGrupoAdulto(group);
 $('detailsDescription').textContent=adultoDetalhe?'🔞 Conteúdo adulto (+18). A descrição completa pode conter linguagem explícita — toque para revelar apenas se você for maior de idade.':(fgDescricaoLimpa(group.description)||'Sem descrição disponível.');
 if(adultoDetalhe){$('detailsDescription').classList.add('fg-adulto-desc-oculta');$('detailsDescription').onclick=()=>{$('detailsDescription').textContent=fgDescricaoLimpa(group.description)||'Sem descrição disponível.';$('detailsDescription').classList.remove('fg-adulto-desc-oculta');$('detailsDescription').onclick=null}}else{$('detailsDescription').classList.remove('fg-adulto-desc-oculta');$('detailsDescription').onclick=null}
 const verified=Boolean(group.autoPublished||group.verifiedBy==='fabi'||group.verifiedAt);
 $('detailsRules')?.classList.toggle('hidden',!group.rules);
 if($('detailsRulesText'))$('detailsRulesText').textContent=group.rules||'';
 $('detailsBadge').textContent=boosted?'✦ Em destaque':verified?'✓ Verificado pela Fabi':groupKind(group)==='channel'?'📢 Canal':group.managed?(group.plan==='free'?'🛡 Fabi Free':group.plan==='pro'?'💎 Fabi Pro':'✓ Fabi conectada'):(group.category||'Comunidade');
 // Lote v5: selos do modal redesenhado — categoria, verificado, plano,
 // destaque e posição no ranking do dia (mesmos dados dos selos do card).
 const badges=$('detailsBadges');
 if(badges){
   badges.replaceChildren();
   const selo=(texto,classe)=>{badges.append(el('span','detail-badge'+(classe?' '+classe:''),texto))};
   const tema=themeFor(group.category);
   selo((tema.icon||'✳')+' '+(group.category||'Comunidade'),'is-cat');
   if(verified)selo('✓ Verificado','is-verified');
   if(group.managed)selo(group.plan==='free'?'🛡 Fabi Free':group.plan==='pro'?'💎 Fabi Pro':'✓ Fabi conectada','is-plan');
   if(boosted)selo('✦ Em destaque','is-boost');
   if(adultoDetalhe)selo('🔞 +18','is-adulto');
   for(const b of liveRankBadges(group))selo(b.kind==='ativos'?'🔥 #'+b.pos+' mais ativo':'💎 #'+b.pos+' mais rico','is-rank');
 }
 $('detailsUpdated').textContent='Atualizado em '+dateFmt(group.updatedAt);
 $('detailsHero').replaceChildren();
 const cover=makePhotoBackdrop(group);if(cover){if(adultoDetalhe)cover.classList.add('fg-adulto-blur');$('detailsHero').append(cover)}
 $('detailsHero').append(el('div','detail-cover-shade'));
 const hero=el('div','detail-cover-profile');
 const avatar=el('div','detail-photo-frame'+(adultoDetalhe?' fg-adulto-media':''));avatar.append(imageOrIcon(group));if(adultoDetalhe)avatar.append(el('span','fg-adulto-selo','🔞 +18'));
 const titleWrap=el('div','detail-cover-name');titleWrap.append(el('span','detail-cover-eyebrow','CONHEÇA A COMUNIDADE'),el('h3','',group.name||'Grupo'),el('small','',group.category||'Comunidade'));
 hero.append(avatar,titleWrap);$('detailsHero').append(hero);
 const facts=$('detailsFacts');facts.replaceChildren();
 const items=[['Tipo',communityLabel(group)],['Categoria',group.category||'Comunidade'],...(groupKind(group)==='channel'?[]:[['Membros',group.members>0?niceInt(group.members):'Não informado'],['Fabi Bot',group.managed?(group.plan==='free'?'Free · proteção gratuita':group.plan==='pro'?'Pro · versão completa':'Conectada'):'Não confirmada']]),['Visualizações',niceInt(group.views||group.clicks||0)+(Number(group.viewsToday)>0?' · 🔥 '+niceInt(group.viewsToday)+' hoje':'')],['Atualização',dateFmt(group.updatedAt)]];
 for(const [label,value] of items){const item=el('div','detail-item');item.append(el('small','',label),el('strong','',value));facts.append(item)}
 $('detailsBotText').textContent=groupKind(group)==='channel'?'Este canal pode receber destaque no catálogo, mas a vaga da Fabi Free é para quem administra grupos do WhatsApp.':group.managed?'A Fabi aparece como conectada nesta comunidade. A participação nos rankings depende da contagem de atividade habilitada.':'Este grupo está no catálogo. A instalação da Fabi Free e a participação nos rankings dependem de aprovação, conexão da robô e contagem de atividade.';
 $('detailsJoin').href=joinUrl(group,origem);$('detailsJoin').textContent=groupKind(group)==='channel'?'Seguir canal ↗':'Entrar no grupo ↗';
 // Lote v5: sem QR no modal — a entrada é o botão "Entrar no grupo"
 // (#detailsJoin) + compartilhar no WhatsApp (#detailsShareWhats).
 const shareWhats=$('detailsShareWhats');
 if(shareWhats)shareWhats.href='https://wa.me/?text='+encodeURIComponent((group.name||'Grupo')+' — entre no grupo: '+detailUrl(id));
 $('detailsLink').value=detailUrl(id);updateDetailFavorite();
 const pageButton=$('detailsFullPage');if(pageButton)pageButton.href=detailUrl(id);
 $('detailsBoost').onclick=()=>{closeDetails();openModal('boost',group.id)};
 openBackdrop('detailsModal');$('closeDetailsModal').focus();
}
function closeDetails(){if(!$('detailsModal').classList.contains('show'))return;closeBackdrop('detailsModal');if(fgRefDaUrlGrupo(location.pathname)||new URLSearchParams(location.search).has('grupo')){let volta=detailReturnUrl;if(!volta){const u=new URL(location.href);u.searchParams.delete('grupo');volta=u.pathname+u.search+u.hash;if(volta.startsWith('/grupos/g/'))volta='/grupos#explorar'}history.replaceState({},'',volta)}detailReturnUrl=null}
$('closeDetailsModal').onclick=closeDetails;
$('detailsFavorite').onclick=()=>toggleFavorite(detailId);
$('detailsShare').onclick=()=>shareGroup(detailId);
$('detailsCopy').onclick=()=>copyGroupLink(detailId);
$('favoritesFilter').onclick=()=>{onlyFavorites=!onlyFavorites;page=1;render()};
saveFavorites();
window.addEventListener('popstate',()=>{const ref=fgRefDaUrlGrupo(location.pathname)||new URLSearchParams(location.search).get('grupo');const found=ref?v51FindGroup(ref):null;if(!found){if($('detailsModal').classList.contains('show'))closeBackdrop('detailsModal');detailReturnUrl=null}else openDetails(found.id,true)});
$('detailsModal').addEventListener('click',e=>{if(e.target===$('detailsModal'))closeDetails()});

document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();closeDetails();closeMobileFilters()}});

// V53: feedback instantâneo para cadastros existentes, sem expor cadastros ainda não publicados.
const inviteInput=$('inviteWhatsApp'),duplicateLookup=$('duplicateLookup');
let inviteTimer=null,inviteSequence=0,duplicateRecord=null;
function recognizeInvite(value){
 try{const u=new URL(String(value).trim());if(u.protocol!=='https:')return null;
  if(u.hostname==='chat.whatsapp.com'&&/^\/[A-Za-z0-9]{12,64}\/?$/.test(u.pathname))return 'group';
  if(['whatsapp.com','www.whatsapp.com'].includes(u.hostname)&&/^\/channel\/[A-Za-z0-9]{12,80}\/?$/.test(u.pathname))return 'channel';
 }catch{}return null;
}
function updateEntryKind(type){
 const channel=type==='channel';$('submitNameLabel').textContent=channel?'Nome do canal':'Nome do grupo';
 $('submitDescriptionLabel').textContent=channel?'Sobre o canal':'Sobre o grupo';
 $('freeOptin').classList.toggle('hidden',channel);$('freeOptin').querySelector('input').disabled=channel;
 $('channelExplainer').classList.toggle('hidden',!channel);
 const submitLabel=$('submitBtn')?.querySelector('span:first-child');if(submitLabel)submitLabel.textContent=channel?'Enviar canal para revisão':'Enviar para revisão';else $('submitBtn').textContent=channel?'Enviar canal para análise ↗':'Enviar grupo para análise ↗';
}
function hideDuplicate(){duplicateRecord=null;duplicateLookup.replaceChildren();duplicateLookup.classList.add('hidden');$('submitBtn').disabled=false;}
function renderDuplicate(result){
 hideDuplicate();duplicateRecord=result;
 if(!result?.existing)return;
 const published=result.status==='published'&&result.group;
 duplicateLookup.classList.remove('hidden');
 const panel=el('div','duplicate-panel');
 const intro=el('div','duplicate-head');intro.append(el('span','duplicate-icon',published?'✓':'◷'));
 const copy=el('div','duplicate-summary');copy.append(el('strong','',published?'Esta comunidade já está no Fabi Grupos!':'Este link já está cadastrado'));
 copy.append(el('p','',result.message||'Este link já foi registrado.'));intro.append(copy);panel.append(intro);
 if(published){
  const g=result.group;const entity=el('div','duplicate-entity');const avatar=el('div','duplicate-avatar');avatar.append(imageOrIcon(g));
  const info=el('div');info.append(el('span','duplicate-kind',communityLabel(g).toUpperCase()+' • '+(g.category||'Comunidade')));
  info.append(el('strong','duplicate-name',g.name||'Comunidade'));info.append(el('small','',g.description||''));entity.append(avatar,info);panel.append(entity);
  const actions=el('div','duplicate-actions');
  actions.append(createButton('✦ Patrocinar agora',()=>openModal('boost',g.id),'btn btn-primary'),createButton('Ver comunidade',()=>{closeModal();const found=groups.find(x=>String(x.id)===String(g.id));if(found)openDetails(found.id);else location.href=detailUrl(g.id,g.name)},'btn btn-secondary'));
  panel.append(actions);
 }else{panel.append(el('p','duplicate-help','Aguardando análise ou indisponível para publicação. Patrocínio somente depois da aprovação.'))}
 duplicateLookup.append(panel);$('submitBtn').disabled=true;
}
async function checkInviteNow(){
 const value=inviteInput.value.trim(),type=recognizeInvite(value),sequence=++inviteSequence;
 clearTimeout(inviteTimer);hideDuplicate();updateEntryKind(type);
 if(!type)return;
 duplicateLookup.classList.remove('hidden');duplicateLookup.replaceChildren(el('p','duplicate-checking','🔎 Verificando se já está cadastrado…'));
 try{
  const data=await api('/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({invite:value})});
  if(sequence!==inviteSequence||inviteInput.value.trim()!==value)return;
  if(data.existing)renderDuplicate(data);else{hideDuplicate();duplicateLookup.classList.remove('hidden');duplicateLookup.replaceChildren(el('p','duplicate-available','✓ Este link está disponível para cadastro gratuito.'));}
 }catch(error){if(sequence!==inviteSequence)return;hideDuplicate();duplicateLookup.classList.remove('hidden');duplicateLookup.replaceChildren(el('p','duplicate-checking','Não foi possível verificar agora. Você ainda pode enviar o cadastro.'));}
}
inviteInput.addEventListener('input',()=>{clearTimeout(inviteTimer);inviteSequence++;hideDuplicate();updateEntryKind(recognizeInvite(inviteInput.value));if(recognizeInvite(inviteInput.value))inviteTimer=setTimeout(checkInviteNow,450)});
inviteInput.addEventListener('blur',()=>{if(recognizeInvite(inviteInput.value)&&!duplicateRecord)checkInviteNow()});
inviteInput.addEventListener('paste',()=>{clearTimeout(inviteTimer);inviteTimer=setTimeout(checkInviteNow,120)});
$('submitForm').addEventListener('submit',async e=>{
 e.preventDefault();if(duplicateRecord?.existing)return;
 const btn=$('submitBtn');btn.disabled=true;btn.textContent='Enviando…';
 try{
  const body=Object.fromEntries(new FormData(e.target));body.requestFree=recognizeInvite(body.invite)==='group'&&e.target.querySelector('[name=requestFree]')?.checked===true;
  if(!recognizeInvite(body.invite))throw Error('Cole um convite válido de grupo ou canal do WhatsApp.');
  const digits=String(body.contact||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
  if(!/^[1-9][1-9](?:9\d{8}|[2-9]\d{7})$/.test(digits))throw Error('Digite um WhatsApp válido com DDD, por exemplo (92) 99999-9999.');
  body.contact='+55'+digits;
  const d=await api('/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(d.existing){renderDuplicate(d);return}
  toast('modalToast',d.message||'Solicitação recebida.');e.target.reset();hideDuplicate();updateEntryKind('group');
 }catch(err){toast('modalToast',err.message,true)}
 finally{btn.disabled=!!duplicateRecord?.existing;btn.textContent=recognizeInvite(inviteInput.value)==='channel'?'Enviar canal para análise ↗':'Enviar grupo para análise ↗'}
});
for(const button of document.querySelectorAll('[data-type]'))button.addEventListener('click',()=>{
 typeFilter=button.dataset.type;page=1;
 document.querySelectorAll('[data-type]').forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button))});
 render();
});

// V50: Pix do Mercado Pago, com status conferido no backend.
let pixPollTimer=null,pixTransaction=null,pixChecking=false,pixExpiry=0;
const pixCacheKey='fabi-grupos-pix-pendente-v50';
function closePix(){
  if(pixPollTimer)clearInterval(pixPollTimer);pixPollTimer=null;
  pixTransaction=null;
  if($('pixModal').classList.contains('show'))closeBackdrop('pixModal');
}
function pixCountdown(){
  const remaining=Math.max(0,Math.ceil((pixExpiry-Date.now())/1000));
  $('pixCountdown').textContent=remaining?`Código válido por ${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')} min`:'Prazo do código encerrado. Conferindo o status final.';
}
async function pollPix(){
  if(!pixTransaction||pixChecking)return;
  const tx=pixTransaction;pixChecking=true;
  try{
    const data=await api('/boost/status/'+encodeURIComponent(tx));
    if(tx!==pixTransaction)return;
    if(data.status==='approved'){
      clearInterval(pixPollTimer);pixPollTimer=null;
      $('pixStatus').textContent='✓ Pagamento confirmado! Seu grupo já está em destaque.';
      $('pixCountdown').textContent='O destaque foi ativado automaticamente.';
      $('pixCopyBtn').disabled=true;
      try{sessionStorage.removeItem(pixCacheKey)}catch(_){}
      await loadGroups();
    }else if(data.status==='expired'||data.status==='cancelled'||data.status==='rejected'){
      clearInterval(pixPollTimer);pixPollTimer=null;
      $('pixStatus').textContent='Este Pix venceu ou não foi aprovado. Feche esta janela para gerar um novo.';
      $('pixCountdown').textContent='Nenhum destaque foi ativado.';
      $('pixCopyBtn').disabled=true;
      try{sessionStorage.removeItem(pixCacheKey)}catch(_){}
    }else if(Date.now()>pixExpiry){
      $('pixStatus').textContent='Conferindo a confirmação final com o Mercado Pago…';
    }
  }catch(_){if(tx===pixTransaction)$('pixStatus').textContent='Aguardando confirmação… A consulta será repetida automaticamente.'}
  finally{pixChecking=false}
}
function openPix(info){
  pixTransaction=String(info.transactionId||'');
  pixExpiry=Date.parse(info.expiresAt)||Date.now()+30*60000;
  $('pixPrice').textContent=Number(info.amount).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  $('pixGroupName').textContent=info.groupName||'Destaque Fabi Grupos';
  $('pixCopyPaste').value=info.copyPaste||'';
  $('pixCopyBtn').disabled=!info.copyPaste;
  const qr=String(info.qrCode||'');
  const validQr=qr.length<100000&&/^[A-Za-z0-9+/=]+$/.test(qr);
  $('pixQr').classList.toggle('hidden',!validQr);
  $('pixQrFallback').classList.toggle('hidden',validQr);
  if(validQr)$('pixQr').src='data:image/png;base64,'+qr;
  else $('pixQr').removeAttribute('src');
  $('pixStatus').textContent='Aguardando pagamento… A confirmação é automática.';
  if(pixPollTimer)clearInterval(pixPollTimer);
  openBackdrop('pixModal');$('closePix').focus();
  pixCountdown();pixPollTimer=setInterval(()=>{pixCountdown();pollPix()},5000);
  pollPix();
}
$('closePix').onclick=closePix;
$('pixModal').addEventListener('click',e=>{if(e.target===$('pixModal'))closePix()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePix()});
$('pixCopyBtn').onclick=async()=>{
  const value=$('pixCopyPaste').value;if(!value)return;
  try{await navigator.clipboard.writeText(value)}catch(_){$('pixCopyPaste').select();document.execCommand('copy')}
  $('pixCopyBtn').textContent='✓ Código copiado';
  setTimeout(()=>{$('pixCopyBtn').textContent='Copiar código Pix'},2400);
};
$('payBtn').onclick=async()=>{
  const btn=$('payBtn'),groupId=boostId,plan=$('boostPlan').value;
  const payerEmail=$('boostPayerEmail').value.trim();
  try{
    // Permite voltar a um Pix ainda válido após fechar o modal.
    const cached=JSON.parse(sessionStorage.getItem(pixCacheKey)||'null');
    if(cached?.groupId===groupId&&cached?.plan===plan&&Date.parse(cached.data?.expiresAt)>Date.now()){
      closeModal();openPix(cached.data);return;
    }
  }catch(_){}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)){toast('modalToast','Informe um e-mail válido do pagador para gerar o Pix.',true);return}
  btn.disabled=true;btn.textContent='Gerando Pix…';
  try{
    const data=await api('/boost/pix',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({groupId,plan,payerEmail})});
    if(!data.transactionId||!data.copyPaste)throw Error('O Mercado Pago não retornou o código Pix');
    try{sessionStorage.setItem(pixCacheKey,JSON.stringify({groupId,plan,data}))}catch(_){}
    closeModal();openPix(data);
  }catch(err){toast('modalToast',err.message,true)}
  finally{btn.disabled=false;btn.textContent='Gerar Pix para destacar'}
};

// Lote catálogo v4 — Turbinar com Golds (mesmos planos do Pix; preço
// em Golds PENDENTE de confirmação do Gabriel: 4M/10M/25M).
// Débito (Opção A): dos Golds da pessoa NO GRUPO impulsionado — é o
// que o endpoint /boost/golds faz. Opção B (carteira total) fica para
// depois. O impulso gratuito ↟ vive na aba Grátis do mesmo fluxo.
const BOOST_GOLDS_PLANS={
  day:{golds:4000000,dias:1,rotulo:'24 horas',reais:'R$ 3,90'},
  week:{golds:10000000,dias:7,rotulo:'7 dias',reais:'R$ 9,90'},
  month:{golds:25000000,dias:30,rotulo:'30 dias',reais:'R$ 24,90'}
};
function boostGoldsPreco(plan){return BOOST_GOLDS_PLANS[String(plan||'').toLowerCase()]||null}
function boostGoldsGrupoLedger(id){const s=String(id||'');return s?(s.includes('@')?s:s+'@g.us'):''}
function boostSelecionarPagamento(metodo){
  for(const b of document.querySelectorAll('[data-boost-pay]')){const ativo=b.dataset.boostPay===metodo;b.classList.toggle('is-active',ativo);b.setAttribute('aria-selected',String(ativo))}
  $('boostPixPanel').classList.toggle('hidden',metodo!=='pix');
  $('boostGoldsPanel').classList.toggle('hidden',metodo!=='golds');
  $('boostFreePanel').classList.toggle('hidden',metodo!=='free');
  if(metodo==='golds')boostGoldsAtualizar();
}
function boostGoldsAtualizar(){
  const plano=boostGoldsPreco($('boostPlan').value);
  const elPrecos=$('boostGoldsPrecos');
  if(elPrecos)elPrecos.textContent=plano?('Plano escolhido: '+plano.rotulo+' · '+niceInt(plano.golds)+' Golds (≈ '+plano.reais+')'):'Escolha um plano acima.';
  const btn=$('boostGoldsBtn');
  if(btn)btn.textContent=plano?('Confirmar com '+niceInt(plano.golds)+' Golds'):'Confirmar com Golds';
}
let boostGoldsSaldoSeq=0;
async function boostGoldsCarregarSaldo(){
  const seq=++boostGoldsSaldoSeq;
  const elSaldo=$('boostGoldsSaldo'),elLogin=$('boostGoldsLogin'),btn=$('boostGoldsBtn');
  const group=groups.find(g=>String(g.id)===String(boostId));
  const numero=v51ContaNumero();
  if(elLogin)elLogin.classList.toggle('hidden',Boolean(numero));
  if(btn)btn.disabled=!numero;
  if(!numero){if(elSaldo)elSaldo.textContent='Entre com sua conta Fabi para ver seus Golds neste grupo.';return}
  if(!group){if(elSaldo)elSaldo.textContent='';return}
  // Lote "Meus grupos juntos + boost de canal": canais não têm ledger
  // próprio — o débito sai da carteira TOTAL (soma dos Golds em todos os
  // grupos, GET /api/golds/wallet). Grupos continuam mostrando só o saldo
  // daquele grupo (o débito de grupo não mudou).
  const ehCanal=groupKind(group)==='channel';
  if(elSaldo)elSaldo.textContent=ehCanal?'Consultando seus Golds (carteira total)…':'Consultando seus Golds neste grupo…';
  try{
    let saldo=0;
    if(ehCanal){
      const data=await api('/golds/wallet/'+encodeURIComponent(numero));
      saldo=typeof data.balance==='number'?data.balance:0;
    }else{
      const data=await api('/check-user-golds',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:numero,userGroup:boostGoldsGrupoLedger(group.id)})});
      saldo=typeof data.golds==='number'?data.golds:0;
    }
    if(seq!==boostGoldsSaldoSeq)return;
    const plano=boostGoldsPreco($('boostPlan').value);
    if(elSaldo)elSaldo.textContent=(ehCanal?'Seus Golds (carteira total — soma de todos os seus grupos): ':'Seus Golds neste grupo: ')+niceInt(saldo)+' Golds.'+(plano&&saldo<plano.golds?' Saldo insuficiente para o plano escolhido — compre Golds ou escolha outro plano.':'');
    if(btn)btn.disabled=Boolean(plano&&saldo<plano.golds);
  }catch(_){
    if(seq!==boostGoldsSaldoSeq)return;
    if(elSaldo)elSaldo.textContent=ehCanal?'Não foi possível consultar seus Golds (carteira total) agora.':'Não foi possível consultar seus Golds neste grupo agora.';
  }
}
for(const b of document.querySelectorAll('[data-boost-pay]'))b.addEventListener('click',()=>boostSelecionarPagamento(b.dataset.boostPay));
$('boostPlan').addEventListener('change',()=>{if(!$('boostGoldsPanel').classList.contains('hidden'))boostGoldsAtualizar();boostGoldsCarregarSaldo()});
$('boostFreeBtn').onclick=()=>{const id=boostId;closeModal();if(id)freeBumpGroup(id)};
$('boostGoldsBtn').onclick=async()=>{
  const groupId=boostId,plano=boostGoldsPreco($('boostPlan').value);
  const numero=v51ContaNumero();
  if(!groupId||!plano){toast('modalToast','Escolha o grupo e o plano para turbinar.',true);return}
  if(!numero){toast('modalToast','Entre com sua conta Fabi para pagar com Golds.',true);return}
  const groupBtn=groups.find(g=>String(g.id)===String(groupId));
  const ehCanalBtn=groupBtn&&groupKind(groupBtn)==='channel';
  if(!confirm('Confirmar o destaque de '+plano.rotulo+' por '+niceInt(plano.golds)+' Golds (≈ '+plano.reais+')? O valor será debitado '+(ehCanalBtn?'dos seus Golds (carteira total — soma de todos os seus grupos)':'dos seus Golds neste grupo')+' e não pode ser desfeito.'))return;
  const btn=$('boostGoldsBtn');btn.disabled=true;btn.textContent='Confirmando…';
  try{
    await v51AssegurarToken();
    const token=sessionStorage.getItem('fabi_group_token')||'';
    if(!token)throw Error('Sessão expirada. Entre novamente com sua conta Fabi e tente de novo.');
    const data=await api('/boost/golds',{method:'POST',headers:{'Content-Type':'application/json','x-fabi-grupo-token':token},body:JSON.stringify({groupId,plan:$('boostPlan').value})});
    const d=data.data||{};
    const group=groups.find(g=>String(g.id)===String(groupId));
    if(group&&d.boostUntil){group.boostUntil=d.boostUntil;if(d.boostData)group.boostData=d.boostData;}
    render();v51AtualizarFomo();
    closeModal();
    const novoSaldo=d.golds&&typeof d.golds.novoSaldo==='number'?d.golds.novoSaldo:null;
    showSiteToast('✦ '+(ehCanalBtn?'Canal':'Grupo')+' em destaque até '+dateFmt(d.boostUntil||(d.duration&&d.duration.expiraEm))+'.'+(novoSaldo===null?'':' Novo saldo '+(ehCanalBtn?'(carteira total)':'(neste grupo)')+': '+niceInt(novoSaldo)+' Golds.'));
    setTimeout(()=>{if(window.FabiGruposPublic?.reload)window.FabiGruposPublic.reload().catch(()=>{})},350);
  }catch(err){toast('modalToast',err.message,true)}
  finally{btn.disabled=false;boostGoldsAtualizar()}
};

['search','category','sort'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',()=>{page=1;render()}));
// Lote /grupos: filtros Verificados/Fabi — delegação para não quebrar se os checkboxes ainda não existirem no HTML.
document.addEventListener('change',e=>{if(e.target&&e.target.id==='filtroAdultos'){fgDefinirMostrarAdultos(e.target.checked);page=1;render()}else if(e.target&&(e.target.id==='filtroVerificados'||e.target.id==='filtroFabi')){page=1;render()}else if(e.target&&e.target.id==='filtroFavoritos'){onlyFavorites=e.target.checked;page=1;render()}});

function openMobileFilters(){if(window.innerWidth>760)return;document.body.classList.add('filters-open');$('mobileFilterOverlay').classList.add('show');$('mobileFilterOverlay').setAttribute('aria-hidden','false')}
function closeMobileFilters(){document.body.classList.remove('filters-open');$('mobileFilterOverlay').classList.remove('show');$('mobileFilterOverlay').setAttribute('aria-hidden','true')}
$('mobileFilterBtn')?.addEventListener('click',openMobileFilters);
$('mobileFilterOverlay')?.addEventListener('click',closeMobileFilters);
$('closeMobileFilters')?.addEventListener('click',closeMobileFilters);

const FREE_CHANNEL_NOTICE='🛡️ Vagas Fabi Free liberadas! Conecte gratuitamente enquanto houver disponibilidade: https://www.fabibot.com.br/conectar#escolher-fabi';
let freeAdminSnapshot=null;
function freeAdminMessage(message,error=false){const e=$('freeAdminResponse');if(e){e.textContent=message;e.classList.toggle('is-error',Boolean(error))}}
async function freeAdminLoad(){
  const d=await adminApi('/free-capacity');freeAdminSnapshot=d;
  $('freeAdminUsed').textContent=niceInt(d.used);$('freeAdminLimitStat').textContent=niceInt(d.limit);
  $('freeAdminRemaining').textContent=niceInt(d.remaining);$('freeAdminOpen').textContent=d.paused?'⏸ Pausado':d.available?'● Aberto':'● Esgotado';
  $('freeAdminLimitInput').value=String(d.limit);$('freeAdminPaused').checked=Boolean(d.paused);
  const pct=d.limit>0?Math.min(100,Math.round((d.used/d.limit)*100)):100;
  const bar=$('freeAdminProgressBar');bar.style.width=pct+'%';bar.classList.toggle('is-full',pct>=100);
  $('freeAdminProgress').setAttribute('aria-valuenow',String(pct));
  freeAdminMessage('Dados atualizados: '+d.used+' de '+d.limit+' vagas ocupadas.');return d;
}
$('freeAdminForm').addEventListener('submit',async e=>{
 e.preventDefault();const btn=$('freeAdminSave');btn.disabled=true;
 try{const limit=Number($('freeAdminLimitInput').value),paused=$('freeAdminPaused').checked;
  if(!Number.isInteger(limit)||limit<0||limit>100000)throw Error('Informe um limite inteiro de 0 a 100000.');
  await adminApi('/free-capacity','POST',{limit,paused});await freeAdminLoad();adminToast('Vagas Free atualizadas.');
 }catch(err){freeAdminMessage(err.message,true)}finally{btn.disabled=false}
});
$('freeAdminReload').onclick=async()=>{try{await freeAdminLoad()}catch(e){freeAdminMessage(e.message,true)}};
$('freeAdminAnnounce').onclick=async()=>{
 if(!freeAdminSnapshot?.available){freeAdminMessage('Não há vagas abertas para anunciar.',true);return}
 if(!confirm('Enviar notificação de vagas gratuitas aos assinantes?'))return;
 const btn=$('freeAdminAnnounce');btn.disabled=true;
 try{const d=await adminApi('/free-announce','POST',{});freeAdminMessage(d.message+(d.channelPublished?' Publicado no canal.':' Use o botão Copiar aviso para publicar manualmente.'));}
 catch(err){freeAdminMessage(err.message,true)}finally{btn.disabled=false}
};
$('freeAdminCopy').onclick=async()=>{try{await navigator.clipboard.writeText(FREE_CHANNEL_NOTICE);freeAdminMessage('Texto do anúncio copiado. Agora publique no canal oficial.')}catch{freeAdminMessage(FREE_CHANNEL_NOTICE)}};
function adminToast(msg,err=false){toast('adminToast',msg,err);$('adminToast').scrollIntoView({block:'nearest',behavior:'smooth'})}
async function adminApi(path,method='GET',body){return api('/admin'+path,{method,headers:{'x-fabi-admin-key':adminKey,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})}
async function loadAdmin(){
  // live=1: consulta WhatsApp e lista só grupos em que a sessão ainda está
  const [r,s,m,i]=await Promise.all([adminApi('/requests'),adminApi('/sessions'),adminApi('/metrics'),adminApi('/inventory?live=1')]);
  requests=r.groups||[]; sessions=s.sessions||[];
  const raw=Array.isArray(i.groups)?i.groups:[];
  // Backend já tenta anexar convite; mantém quem tem link OU quem veio do live
  inventory=raw.filter(g=>{
    if(!g)return false;
    if(g.present===false||g.inGroup===false)return false;
    if(g.live===false&&g.source==='disk')return false;
    return true;
  });
  $('statAll').textContent=niceInt(m.total); $('statPending').textContent=niceInt(m.pending); $('statSessions').textContent=niceInt(s.total); $('statOnline').textContent=niceInt(s.online);
  showRequests(); showSessions(); showInventory();
  try{await freeAdminLoad()}catch(e){freeAdminMessage('Vagas Free indisponíveis: '+e.message,true)}
}
$('adminLogin').onclick=async()=>{adminKey=$('adminKey').value.trim(); if(!adminKey)return; const btn=$('adminLogin'); btn.disabled=true; try{await loadAdmin(); $('adminAuth').classList.add('hidden'); $('adminDashboard').classList.remove('hidden')}catch(err){$('adminAuth').querySelector('p').textContent='Falha de autenticação: '+err.message}finally{btn.disabled=false}};
$('adminRefresh').onclick=async()=>{try{await loadAdmin();adminToast('Dados atualizados.')}catch(err){adminToast(err.message,true)}};
for(const btn of document.querySelectorAll('[data-tab]'))btn.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b===btn)); for(const [tab,panel] of [['requests','tabRequests'],['sessions','tabSessions'],['inventory','tabInventory'],['free','tabFree']])$(panel).classList.toggle('hidden',btn.dataset.tab!==tab)};
function safeStatus(status){return ({pending:'Aguardando',published:'Publicado',paused:'Pausado',rejected:'Rejeitado'})[status]||status}
async function action(path,data,text){try{await adminApi(path,'POST',data);await loadAdmin();adminToast(text||'Atualizado com sucesso.');return true}catch(err){adminToast(err.message,true);return false}}

function showRequests(){
  const root=$('requestsList'); root.replaceChildren();
  const filtered=requests.filter(g=>!$('statusFilter').value||g.status===$('statusFilter').value);
  if(!filtered.length){drawEmpty(root,'Sem solicitações','Nada para mostrar nesse filtro.');return}
  for(const g of filtered.slice(0,300)){
    const row=el('article','admin-entry'),info=el('div'),details=el('div','detail');
    info.append(el('h4','',g.name||'Sem nome'),el('small','',(g.contact||'Sem contato')+' · '+(g.category||'Outros')+(g.createdAt?' · '+dateFmt(g.createdAt):'')));
    details.append(createBadge(g.type==='channel'?'📢 Canal':'👥 Grupo'),createBadge(safeStatus(g.status)),createBadge(g.ownerApproved?'✓ Autorizado':'! Aguardando autorização'),createBadge(g.source||'cadastro'));
    if(g.requestFree)details.append(createBadge('✳ Solicitou Fabi Free'));
    details.append(createBadge(g.autoPublished?'⚡ Publicado automaticamente':'⏳ Publicação manual/pedente'));
    if(g.managed||g.freeEnabled)details.append(createBadge('🤖 Fabi conectada'));
    if(g.groupJid)details.append(createBadge('JID '+String(g.groupJid).replace('@g.us','')));
    info.append(details);

    // Link do convite sempre visível para a equipe analisar
    const invite=String(g.invite||g.inviteLink||g.link||'').trim();
    if(invite){
      const linkRow=el('div','admin-invite-row');
      const label=el('span','admin-invite-label','🔗 Convite');
      const code=document.createElement('code');
      code.className='admin-invite-code';
      code.textContent=invite.length>64?invite.slice(0,60)+'…':invite;
      code.title=invite;
      linkRow.append(label,code);
      info.append(linkRow);
    }else{
      info.append(el('p','admin-invite-missing','⚠ Este cadastro não tem link de convite salvo.'));
    }
    if(g.description){
      const desc=el('p','admin-desc',String(g.description).slice(0,180));
      info.append(desc);
    }

    const acts=el('div','admin-actions');
    if(invite){
      const open=document.createElement('a');
      open.href=invite; open.target='_blank'; open.rel='noopener noreferrer';
      open.className='mini-btn admin-invite-open';
      open.textContent=g.type==='channel'?'Abrir canal ↗':'Abrir grupo ↗';
      acts.append(open);
      acts.append(createButton('Copiar link',async()=>{
        try{await navigator.clipboard.writeText(invite);adminToast('Link do convite copiado.');}
        catch{adminToast(invite);}
      },'mini-btn'));
    }
    const waDigits=String(g.contact||'').replace(/\D/g,'');
    if(/^55[1-9][1-9]\d{8,9}$/.test(waDigits)){
      const notice='Olá! Aqui é da equipe Fabi Grupos. Recebemos o cadastro do '+(g.type==='channel'?'canal':'grupo')+' "'+String(g.name||'')+'" para analisar a divulgação.';
      const chat=el('a','mini-btn admin-wa-link','Avisar no WhatsApp ↗');
      chat.href='https://wa.me/'+waDigits+'?text='+encodeURIComponent(notice);
      chat.target='_blank';chat.rel='noopener noreferrer';acts.append(chat);
    }
    if(!g.ownerApproved)acts.append(createButton('Confirmar autorização',async()=>{const note=prompt('Como o administrador confirmou a divulgação?'); if(!note?.trim())return; await action('/'+g.id+'/owner-confirm',{approved:true,note},'Autorização registrada.')}));
    if(g.status!=='published')acts.append(createButton('Publicar',()=>action('/'+g.id+'/decision',{action:'approve'},'Comunidade publicada.')));
    if(g.status==='published')acts.append(createButton('Pausar',()=>action('/'+g.id+'/decision',{action:'pause'},'Comunidade pausada.'),'mini-btn'));
    if(g.status==='pending')acts.append(createButton('Rejeitar',()=>action('/'+g.id+'/decision',{action:'reject'},'Cadastro rejeitado.'),'mini-btn'));
    if(g.ownerApproved&&g.type!=='channel'){
      acts.append(createButton('Vincular Free',async()=>{
        const groupJid=prompt('JID do grupo (ex.: 120363...@g.us):',g.groupJid||''); if(!groupJid)return;
        const free=sessions.filter(s=>s.mode==='free'); if(!free.length){adminToast('Ative um número Free primeiro.',true);return}
        const session=prompt('Número da sessão Free: '+free.map(s=>s.number).join(', '),free[0].number); if(!session)return;
        await action('/'+g.id+'/link-free',{groupJid,session},'Grupo vinculado à sessão Free.');
      }));
      if(g.freeEnabled)acts.append(createButton('Desvincular',()=>{if(confirm('Desvincular a Free deste grupo?'))action('/'+g.id+'/unlink-free',{},'Vínculo desativado.')}));
    }
    row.append(info,acts); root.append(row);
  }
}
$('statusFilter').onchange=showRequests;

function showSessions(){
  const root=$('sessionsList'); root.replaceChildren();
  const q=$('sessionSearch').value.trim();
  const plan=$('sessionModeFilter').value;
  const filtered=sessions.filter(s=>(!q||s.number.includes(q))&&(!plan||s.mode===plan));
  const free=sessions.filter(s=>s.mode==='free').length, pro=sessions.filter(s=>s.mode==='pro').length;
  $('sessionModeStats').textContent=filtered.length+' exibidas · '+free+' Free · '+pro+' Pro';
  if(!filtered.length){drawEmpty(root,'Nenhuma sessão encontrada','Confira se o servidor possui pastas de sessão.');return}
  for(const s of filtered){
    const c=el('article','session-card'),top=el('div','session-top'),status=el('span','pill-label'+(!s.online?' offline':''),s.online?'● Conectado':'○ Offline'),mode=el('span','pill-label',s.mode==='free'?'FREE':'PRO');
    top.append(status,mode);
    c.append(top,el('h4','','+'+s.number),el('small','',s.status||'Sem informação'));
    const acts=el('div','session-actions'); const other=s.mode==='free'?'pro':'free';
    acts.append(createButton(s.mode==='free'?'Ativar Pro':'Ativar Free',async()=>{
      const explanation=other==='free'?'Todos os grupos desta sessão perderão os comandos Pro e ficarão só com a proteção Free.':'Os comandos Pro voltarão a ficar disponíveis; verifique a assinatura do cliente.';
      if(!confirm('Alterar número '+s.number+' para '+other.toUpperCase()+'?\n\n'+explanation))return;
      await action('/sessions/'+encodeURIComponent(s.number)+'/mode',{mode:other},'Modo '+other.toUpperCase()+' aplicado para '+s.number+'.');
    }));
    c.append(acts); root.append(c);
  }
}
$('sessionSearch').oninput=showSessions;
$('sessionModeFilter').onchange=showSessions;


function inventoryInviteUrl(g){
  if(!g||typeof g!=='object')return '';
  const candidates=[g.invite,g.inviteLink,g.inviteUrl,g.link,g.groupLink,g.inviteCode,g.code,g.convite];
  for(const raw of candidates){
    const s=String(raw||'').trim();
    if(!s)continue;
    if(/^https?:\/\/chat\.whatsapp\.com\//i.test(s)){
      try{const u=new URL(s);if(/^\/[A-Za-z0-9_-]{8,}/.test(u.pathname))return u.origin+u.pathname;}catch(_){return s.split('?')[0];}
    }
    // código puro de convite
    if(/^[A-Za-z0-9_-]{8,64}$/.test(s))return 'https://chat.whatsapp.com/'+s;
  }
  // tenta achar no catálogo público já carregado
  try{
    const jid=String(g.groupJid||g.id||g.jid||'');
    const hit=(groups||[]).find(x=>String(x.id)===jid||String(x.groupJid)===jid||String(x.jid)===jid);
    if(hit){
      const l=hit.invite||hit.link||hit.inviteLink||'';
      if(l)return inventoryInviteUrl({invite:l});
    }
  }catch(_){}
  return '';
}

function showInventory(){
  const root=$('inventoryList'); root.replaceChildren();
  const plan=$('inventoryModeFilter').value;
  // Só grupos com a robô E com link de convite utilizável
  const base=inventory.filter(g=>{
    if(!g)return false;
    if(g.present===false||g.botPresent===false||g.botPresente===false||g.inGroup===false)return false;
    const invite=inventoryInviteUrl(g);
    if(!invite)return false;
    g.__inviteUrl=invite;
    return true;
  });
  const filtered=base.filter(g=>!plan||(plan==='unknown'?!['free','pro'].includes(g.mode):g.mode===plan));
  const free=base.filter(g=>g.mode==='free').length,pro=base.filter(g=>g.mode==='pro').length;
  $('inventoryModeStats').textContent=filtered.length+' com link · '+free+' Free · '+pro+' Pro · '+(base.length-free-pro)+' sem plano';
  if(!filtered.length){drawEmpty(root,'Nenhum grupo com link de convite','Só listamos grupos em que a robô está e que possuem convite do WhatsApp.');return}
  for(const g of filtered.slice(0,500)){
    const row=el('article','admin-entry'),info=el('div'),detail=el('div','detail');
    info.append(el('h4','',g.name||g.groupJid),el('small','',g.groupJid));
    detail.append(createBadge('🤖 Robô presente'),createBadge('🔗 Com link'),createBadge(g.published?'No catálogo':'Não divulgado'));
    if(g.session)detail.append(createBadge('Sessão '+g.session));
    if(g.members)detail.append(createBadge(niceInt(g.members)+' membros'));
    if(g.mode)detail.append(createBadge(g.mode.toUpperCase()));
    info.append(detail);
    const acts=el('div','session-actions');
    const invite=g.__inviteUrl||inventoryInviteUrl(g);
    if(invite){
      const open=document.createElement('a');
      open.href=invite; open.target='_blank'; open.rel='noopener noreferrer';
      open.className='boost-card-btn';
      open.textContent='Entrar no grupo ↗';
      open.style.cssText='display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;font-weight:700;text-decoration:none;font-size:13px';
      acts.append(open);
      const copy=createButton('Copiar link',async()=>{
        try{await navigator.clipboard.writeText(invite);adminToast('Link copiado.');}
        catch{adminToast(invite);}
      });
      acts.append(copy);
    }
    row.append(info,acts); root.append(row);
  }
}
$('inventoryModeFilter').onchange=showInventory;
$('scanGroups').onclick=async()=>{const b=$('scanGroups');b.disabled=true;b.textContent='Consultando…';try{const data=await adminApi('/inventory?live=1');const raw=data.groups||[];inventory=raw.filter(g=>g&&g.present!==false&&g.inGroup!==false&&!(g.live===false&&g.source==='disk'));showInventory();adminToast('Ao vivo: '+inventory.length+' grupos com a robô (API: '+(data.total||raw.length)+').')}catch(err){adminToast(err.message,true)}finally{b.disabled=false;b.textContent='Consultar sessões'}};
$('diagnoseGroups').onclick=async()=>{const btn=$('diagnoseGroups');btn.disabled=true; try{const d=await adminApi('/diagnostics'); $('inventoryDiagnostics').textContent=`Origem: ${d.source} · Arquivo: ${d.fileExists?'encontrado':'ausente'} · Registros: ${d.registered} · Convites utilizáveis: ${d.withInvite} · Sem convite: ${d.withoutInvite} · Excluídos por privacidade: ${d.excluded} · Publicados: ${d.published} · Sessões: ${d.sessions} (${d.online} online).`;}catch(err){adminToast(err.message,true)} finally{btn.disabled=false}};
$('importGroups').onclick=async()=>{const btn=$('importGroups');btn.disabled=true; try{const d=await adminApi('/import-existing','POST',{}); await Promise.all([loadAdmin(),loadGroups()]); adminToast(`Importação concluída: ${d.added||0} novos, ${d.changed||0} atualizados, ${d.skipped||0} ignorados.`);}catch(err){adminToast(err.message,true)} finally{btn.disabled=false}};
$('publishEligible').onclick=async()=>{const btn=$('publishEligible');if(!confirm('Publicar agora os grupos pendentes que tenham foto e convite funcional?'))return;btn.disabled=true;btn.textContent='Verificando convites…';try{const d=await adminApi('/publish-eligible','POST',{});await Promise.all([loadAdmin(),loadGroups()]);adminToast(`Verificação concluída: ${d.published||0} publicados, ${(d.skipped||[]).length} aguardando correção.`)}catch(err){adminToast(err.message,true)}finally{btn.disabled=false;btn.textContent='Publicar elegíveis'}};

if(new URLSearchParams(location.search).has('admin')){$('adminPanel').classList.remove('hidden'); $('publicMain').classList.add('hidden'); document.querySelector('.footer')?.classList.add('hidden'); $('fg53BottomNav')?.setAttribute('hidden',''); document.body.classList.remove('has-fabi-bottom-nav'); $('adminPanel').scrollIntoView({block:'start'});if(location.hash==='#tabFree'){document.querySelector('[data-tab=free]')?.click()}}


// Ranking real: o mesmo backend utilizado pelo pódio e pelo ranking ao vivo do index.html.
const medalRanks={1:'🥇',2:'🥈',3:'🥉'};
const podiumState={medals:null,live:null,liveCat:'ativos'};
const safeInvite=url=>{try{const u=new URL(String(url));return u.protocol==='https:'&&u.hostname==='chat.whatsapp.com'&&/^\/[A-Za-z0-9]{12,64}\/?$/.test(u.pathname)?u.href:null}catch{return null}};
function rankAvatar(group){
 const fallback=el('span','rank-avatar-fallback',firstLetterFor(group.nome)||'G');
 const src=safeUrl(group.imagem);
 if(!src)return fallback;
 const im=document.createElement('img');return fgPrepararImgFoto(im,src,fallback);
}
function rankJoinButton(group,cls='rank-join',origem='ranking'){
 // Lote /grupos: quando o grupo está no catálogo, o convite passa pelo redirect com ?src=ranking;
 // sem id no catálogo, mantém o convite direto do WhatsApp como antes.
 const id=group.grupoId||group.id;
 if(id&&groups.some(g=>String(g.id)===String(id))){
   const tracked=el('a',cls,'Conhecer ↗');tracked.href=joinUrl({id},origem);tracked.target='_blank';tracked.rel='noopener noreferrer';return tracked;
 }
 const href=safeInvite(group.link);
 if(!href)return el('span','rank-no-link','Convite indisponível');
 const link=el('a',cls,'Conhecer ↗');link.href=href;link.target='_blank';link.rel='noopener noreferrer';return link;
}
function drawRankEmpty(root,title,subtitle){root.replaceChildren();const n=el('div','rank-empty');n.append(el('strong','',title),el('p','',subtitle));root.append(n)}
function renderPodium(){
 const root=$('podiumGrid');root.replaceChildren();
 const entries=Array.isArray(podiumState.medals)?podiumState.medals:[];
 if(!entries.length){drawRankEmpty(root,'O pódio está se formando','Assim que o servidor registrar campeões, eles aparecerão aqui automaticamente.');return}
 const sorted=entries.filter(g=>g&&[1,2,3].includes(Number(g.posicao))).sort((a,b)=>({2:0,1:1,3:2}[a.posicao]??4)-({2:0,1:1,3:2}[b.posicao]??4));
 for(const g of sorted){
   const pos=Number(g.posicao),card=el('article','champion-card champion-'+pos);
   const rank=el('span','champion-position',`${medalRanks[pos]} ${pos}º LUGAR`);
   const crown=el('div','champion-crown',pos===1?'♛':'✦');
   const avatar=el('div','champion-avatar');avatar.append(rankAvatar(g));
   const name=el('h3','champion-name',g.nome||'Grupo');
   const category=el('span','champion-category',g.categoria||'Comunidade');
   const medalBox=el('div','champion-medals');
   for(const [emoji,k] of [['🥇','ouro'],['🥈','prata'],['🥉','bronze']]){const tag=el('span','',emoji+' '+niceInt(g.medalhas?.[k]||0));medalBox.append(tag)}
   const all=Number(g.medalhas?.ouro||0)+Number(g.medalhas?.prata||0)+Number(g.medalhas?.bronze||0);
   const caption=el('p','champion-caption',niceInt(all)+' medalha'+(all===1?'':'s')+' conquistada'+(all===1?'':'s'));
   card.append(rank,crown,avatar,name,category,medalBox,caption,rankJoinButton(g));
   root.append(card);
 }
 if(!root.children.length)drawRankEmpty(root,'Pódio indisponível','Ainda não existem posições para mostrar.');
}
function renderLiveRank(){
 const root=$('liveRankList');root.replaceChildren();
 const category=podiumState.liveCat;
 const data=podiumState.live&&Array.isArray(podiumState.live[category])?podiumState.live[category].slice(0,10):[];
 if(!data.length){drawRankEmpty(root,'Sem classificação neste momento','A Fabi ainda não disponibilizou dados para este ranking.');return}
 for(const [index,g] of data.entries()){
   const row=el('article','live-rank-row'),position=el('span','live-rank-position',String(g.posicao||index+1).padStart(2,'0'));
   const avatar=el('div','live-rank-avatar');avatar.append(rankAvatar(g));
   const main=el('div','live-rank-main');main.append(el('strong','',g.nome||'Grupo'),el('small','',category==='ativos'?'Classificação de atividade':'Classificação de Golds'));
   const delta=g.tendencia==='subiu'?'↑ Subiu':g.tendencia==='desceu'?'↓ Desceu':'—';
   row.append(position,avatar,main,el('span','live-rank-delta '+(g.tendencia||'estavel'),delta),rankJoinButton(g,'rank-join compact'));
   root.append(row);
 }
}
async function loadPodium(){
 const root=$('podiumGrid');drawRankEmpty(root,'Consultando os campeões…','Buscando o pódio oficial da Fabi.');
 try{
   const response=await api('/podium');
   if(!response||response.success!==true||!Array.isArray(response.podio))throw Error('Resposta inválida do ranking');
   podiumState.medals=response.podio;renderPodium();
 }catch(error){drawRankEmpty(root,'Pódio temporariamente indisponível','Não foi possível consultar o ranking agora. Toque em Atualizar campeões para tentar novamente.');}
}
async function loadLiveRank(){
 const root=$('liveRankList');drawRankEmpty(root,'Consultando classificação…','Buscando a disputa atual dos grupos.');
 try{
   const response=await api('/live-ranking');
   if(!response||response.success!==true)throw Error('Resposta inválida');
   podiumState.live=response;renderLiveRank();
 }catch(error){drawRankEmpty(root,'Ranking temporariamente indisponível','Tente atualizar mais tarde. Os dados são fornecidos pelo servidor da Fabi.');}
}
for(const button of document.querySelectorAll('[data-rank-view]'))button.addEventListener('click',()=>{
 const daily=button.dataset.rankView==='daily';
 for(const b of document.querySelectorAll('[data-rank-view]')){b.classList.toggle('active',b===button);b.setAttribute('aria-selected',String(b===button))}
 $('podiumMedalsPanel').classList.toggle('hidden',daily);$('rankTodayPanel').classList.toggle('hidden',!daily);
 if(daily&&!podiumState.live)loadLiveRank();
});
for(const button of document.querySelectorAll('[data-live-cat]'))button.addEventListener('click',()=>{
 podiumState.liveCat=button.dataset.liveCat;
 for(const b of document.querySelectorAll('[data-live-cat]')){b.classList.toggle('active',b===button);b.setAttribute('aria-selected',String(b===button))}
 renderLiveRank();
});
$('reloadPodium').addEventListener('click',loadPodium);
$('reloadLiveRank').addEventListener('click',loadLiveRank);

// Máscara amigável: (DDD) 99999-9999; a API rejeita e-mail ou número sem DDD.
const whatsappInput=$('contactWhatsApp');
function maskWhatsApp(v){
 let digits=String(v||'').replace(/\D/g,'');
 if(digits.length>11&&digits.startsWith('55'))digits=digits.slice(2);
 digits=digits.slice(0,11);
 if(digits.length<=2)return digits.length?'('+digits:'';
 if(digits.length<=6)return '('+digits.slice(0,2)+') '+digits.slice(2);
 const split=digits.length<=10?6:7;
 return '('+digits.slice(0,2)+') '+digits.slice(2,split)+'-'+digits.slice(split);
}
whatsappInput.addEventListener('input',()=>{whatsappInput.value=maskWhatsApp(whatsappInput.value);whatsappInput.setCustomValidity('')});
whatsappInput.addEventListener('blur',()=>{const digits=whatsappInput.value.replace(/\D/g,'');whatsappInput.setCustomValidity(/^[1-9][1-9](?:9\d{8}|[2-9]\d{7})$/.test(digits)?'':'Informe um WhatsApp válido com DDD.');});

/* =====================================================================
   FABI GRUPOS V51 — LOGIN OPCIONAL + MEUS GRUPOS + POLIMENTO
   A conta Fabi é opcional: quem já entrou no index ou no conectar
   enxerga aqui as comunidades cadastradas com o próprio WhatsApp.
   ===================================================================== */
const V51_PROXY=window.FABI_PROXY_BASE||'https://orange-hill-2e61.gbscabral15.workers.dev/br2.bronxyshost.com:4009/proxy';
const V51_ORIGIN=window.FABI_BACKEND_ORIGIN||'http://br2.bronxyshost.com:4009';
function v51Proxy(pathAndQuery){
  let p=String(pathAndQuery||'/');if(!p.startsWith('/'))p='/'+p;
  return V51_PROXY+'?url='+encodeURIComponent(V51_ORIGIN.replace(/\/$/,'')+p);
}
function v51LerSessaoChave(chave){
  try{const raw=localStorage.getItem(chave);if(!raw)return null;const s=JSON.parse(raw);return (s&&typeof s==='object')?s:null;}catch{return null}
}
// v3 — fonte única de identidade: fabi_session é a fonte,
// neconecta_user_session é o espelho. Junta as duas preenchendo na
// principal o que falta com a secundária (escritas antigas atualizavam
// só uma delas: salvarSessao só neconecta, troca de foto só fabi_session).
// '/flogo.jpg' não conta como avatar (não é foto da pessoa).
function v51Session(){
  const a=v51LerSessaoChave('fabi_session');
  const b=v51LerSessaoChave('neconecta_user_session');
  if(a&&a.logado===false)return null;
  if(!a&&b&&b.logado===false)return null;
  if(!a&&!b)return null;
  if(typeof window!=='undefined'&&window.FabiPerfilPuro&&typeof window.FabiPerfilPuro.fundirSessoes==='function'){
    try{const f=window.FabiPerfilPuro.fundirSessoes(a||{},b||{});if(f)return f;}catch(_){}
  }
  const valido=(u)=>{const s=String(u||'').trim();return Boolean(s)&&s!=='/flogo.jpg'&&s!=='flogo.jpg';};
  const out={logado:true};
  for(const c of ['id','nome','oneSignalExternalId','email','numero','avatar','foto','fotoPerfil','golds','rank','provider']){
    const va=a?a[c]:undefined,vb=b?b[c]:undefined;
    if(c==='avatar'||c==='foto'||c==='fotoPerfil')out[c]=valido(va)?va:(valido(vb)?vb:null);
    else out[c]=(va!==undefined&&va!==null&&va!=='')?va:vb;
  }
  if((a&&a.at)||(b&&b.at))out.at=(a&&a.at)||(b&&b.at);
  if(!out.nome&&!out.id&&!out.numero)return null;
  return out;
}
// v3 — escrita espelhada: avatar (ou sessão inteira) vai para as DUAS
// chaves, quando existirem. Não cria chave nova a partir do nada.
function v51SalvarAvatar(url){
  if(!url)return false;
  let ok=false;
  for(const chave of ['fabi_session','neconecta_user_session']){
    try{const raw=localStorage.getItem(chave);if(!raw)continue;const s=JSON.parse(raw);s.avatar=url;localStorage.setItem(chave,JSON.stringify(s));ok=true;}catch(_){}
  }
  return ok;
}
function v51EspelharSessao(sessao){
  if(!sessao||typeof sessao!=='object')return;
  // OneSignal: preserva o external_id canonico (deriva do nome/id em
  // sessao antiga) e nunca grava registroId (e a senha da conta).
  const copia=Object.assign({},sessao);
  delete copia.registroId;
  if(!copia.oneSignalExternalId&&(copia.nome||copia.id))copia.oneSignalExternalId=String(copia.nome||copia.id).trim();
  try{localStorage.setItem('fabi_session',JSON.stringify(copia));}catch(_){}
  try{localStorage.setItem('neconecta_user_session',JSON.stringify(copia));}catch(_){}
}
// v3 — resolvedor único de foto (mesma regra do resolverUrlFoto do index
// e do resolverFotoAbsoluta do módulo puro): https como está; relativo
// '/uploads/...' ou http do bot via proxy do bot; '/flogo.jpg' descartado.
function v51ResolverFotoRelativa(valor){
  const u=String(valor||'').trim();
  if(!u)return null;
  try{
    if(u.charAt(0)==='/')return v51Proxy(u);
    const m=u.match(/^https?:\/\/[^/]+(\/.*)$/);
    if(m)return v51Proxy(m[1]);
  }catch(_){}
  return null;
}
function v51ResolverFoto(url){
  try{
    if(typeof window!=='undefined'&&window.FabiPerfilPuro&&typeof window.FabiPerfilPuro.resolverFotoAbsoluta==='function'){
      const r=window.FabiPerfilPuro.resolverFotoAbsoluta(url,v51ResolverFotoRelativa);
      if(r)return r;
    }
  }catch(_){}
  const u=String(url||'').trim();
  if(!u||u==='/flogo.jpg'||u==='flogo.jpg')return null;
  if(/^https:\/\//i.test(u))return u;
  return v51ResolverFotoRelativa(u);
}
function v51ContaNumero(){
  const s=v51Session();
  return s?String(s.numero||'').replace(/\D/g,''):'';
}
function v51Nome(){const s=v51Session();return String((s&&(s.nome||s.id))||'').trim()||'Minha conta'}
function v51TokenDados(token){
  try{if(!token)return null;return JSON.parse(atob(String(token).split('.')[0].replace(/-/g,'+').replace(/_/g,'/')))}catch{return null}
}
let v51RefreshPending=null;
// v94 — motivo da última falha de autorização de grupos (null = ok):
// 'sem-conta' (sem número na sessão e sem refresh), 'sem-refresh',
// 'refresh-expirado' (401/403 na renovação), 'rede' (falha de rede ou
// resposta inválida do bot), 'indisponivel' (404: endpoint ainda não
// existe no bot em execução). Lido por v51ErroToken /
// v51TextoSessaoExpirada e exposto em window.FabiGruposV51.
let v51TokenMotivo=null;
async function v51AssegurarToken(force=false){
  try{
    const conta=v51ContaNumero();
    let atual=sessionStorage.getItem('fabi_group_token')||'';
    let dados=v51TokenDados(atual);
    // Token inválido ou de outra conta: remove E zera o payload, senão
    // o `dados` obsoleto faria a função retornar true sem token guardado.
    // Com conta vazia não dá para julgar divergência: mantém o token e
    // deixa o refresh (auto-suficiente, com o número dentro) decidir.
    if(atual&&(!dados||(conta&&String(dados.num||'')!==conta))){sessionStorage.removeItem('fabi_group_token');atual='';dados=null}
    if(!force&&dados&&Number(dados.exp)>Date.now()+120000){v51TokenMotivo=null;return true}
    // Seleção do refresh: vale se o número dele bater com a conta, ou
    // a conta estiver vazia (sessão gravada antes do fix 063e7b41), ou
    // bater com o num do token de acesso atual.
    let refresh='',refreshNum='';
    try{
      const r=JSON.parse(localStorage.getItem('fabi_group_refresh_v33')||'null');
      if(r&&String(r.token||'')){
        const rn=String(r.numero||'').replace(/\D/g,'');
        const tokenNum=dados?String(dados.num||'').replace(/\D/g,''):'';
        if(!conta||rn===conta||(tokenNum&&rn===tokenNum)){refresh=String(r.token);refreshNum=rn;}
      }
    }catch{}
    if(!refresh){
      const ok=Boolean(dados&&Number(dados.exp)>Date.now()+15000);
      v51TokenMotivo=ok?null:(!conta?'sem-conta':'sem-refresh');
      return ok;
    }
    if(v51RefreshPending)return v51RefreshPending;
    v51RefreshPending=(async()=>{
      try{
        const response=await fetch(v51Proxy('/api/grupos/renovar-token'),{
          method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({fabiGrupoRefreshToken:refresh})
        });
        const data=await response.json().catch(()=>({}));
        if(response.status===404){v51TokenMotivo='indisponivel';return false}
        if(response.status===401||response.status===403){
          localStorage.removeItem('fabi_group_refresh_v33');
          sessionStorage.removeItem('fabi_group_token');
          v51TokenMotivo='refresh-expirado';
          return false;
        }
        if(!response.ok||!data.success){v51TokenMotivo='rede';return false}
        const numResp=String(data.numero||'').replace(/\D/g,'');
        if(!data.fabiGrupoToken||!numResp||(conta&&numResp!==conta&&numResp!==refreshNum)){v51TokenMotivo='rede';return false}
        sessionStorage.setItem('fabi_group_token',data.fabiGrupoToken);
        if(data.fabiGrupoRefreshToken)localStorage.setItem('fabi_group_refresh_v33',JSON.stringify({numero:numResp,token:data.fabiGrupoRefreshToken}));
        // Conta sem número (ou divergente): o bot acabou de provar o
        // número certo — repara a sessão local com ele.
        if(!conta||numResp!==conta)v51RepararNumeroSessao(numResp);
        v51TokenMotivo=null;
        return true;
      }catch(err){v51TokenMotivo='rede';return false}
    })().finally(()=>{v51RefreshPending=null});
    return await v51RefreshPending;
  }catch(err){console.warn('[Fabi Grupos V51] renovação:',err.message);if(!v51TokenMotivo)v51TokenMotivo='rede';return false}
}
// v94 — repara o número da conta nos dois storages de sessão com o
// número VERIFICADO que veio na resposta do bot (nunca inventa número).
// Devolve true se reparou ao menos uma chave.
function v51RepararNumeroSessao(numero){
  const num=String(numero||'').replace(/\D/g,'');
  if(!num)return false;
  let reparou=false;
  for(const chave of ['fabi_session','neconecta_user_session']){
    try{
      const raw=localStorage.getItem(chave);
      if(!raw)continue;
      const s=JSON.parse(raw);
      if(!s||typeof s!=='object')continue;
      if(String(s.numero||'').replace(/\D/g,'')!==num){s.numero=num;localStorage.setItem(chave,JSON.stringify(s));reparou=true;}
    }catch(_){}
  }
  if(reparou){try{v51RenderAuth()}catch(_){}}
  return reparou;
}
// v94 — erro que os loaders lançam quando não há autorização válida:
// 'indisponivel' se o endpoint de renovação ainda não existe no bot,
// 'sessao-expirada' nos demais casos.
function v51ErroToken(){return Error(v51TokenMotivo==='indisponivel'?'indisponivel':'sessao-expirada')}
// v94 — texto honesto para a falha de autorização. `acao` é o que o
// usuário queria fazer; `retryId` é o id do botão de retry (o wiring
// já existente nos loaders cobre mgRetry / mgAdminRetry).
function v51TextoSessaoExpirada(acao,retryId){
  if(v51TokenMotivo==='rede')return 'Não foi possível renovar sua autorização agora — parece falha de rede. <button type="button" id="'+retryId+'">Tentar novamente</button>';
  if(v51TokenMotivo==='indisponivel')return 'A sincronização ainda está sendo ativada no servidor. Você já pode cadastrar e divulgar normalmente.';
  return 'Sua autorização de grupos neste aparelho expirou (sua conta continua ativa). <a href="/login?redirect=%2Fgrupos%23meus-grupos">Entre novamente</a> '+acao+' — basta um login para renovar.';
}

/* ---------- Cabeçalho: chip do usuário + menu ---------- */
function v51AvatarHTML(s,size){
  // v4: tenta CADA candidato em ordem (avatar, foto, fotoPerfil) e usa o
  // primeiro que resolve para URL válida. Antes, só o primeiro truthy era
  // tentado — um avatar='/flogo.jpg' (truthy, mas inválido) bloqueava o
  // fotoPerfil válido que vinha depois.
  let url=null;
  for(const campo of ['avatar','foto','fotoPerfil']){
    url=v51ResolverFoto(s&&s[campo]);
    if(url)break;
  }
  const letra=(v51Nome()[0]||'F').toUpperCase();
  if(url)return '<img src="'+url.replace(/"/g,'')+'" alt="" referrerpolicy="no-referrer" data-letra="'+letra.replace(/"/g,'')+'" onerror="this.replaceWith(document.createTextNode(this.dataset.letra||\'F\'))">';
  return letra;
}
function v51RenderAuth(){
  const sessao=v51Session();
  const loginBtn=$('authLoginBtn'),chip=$('userChip'),menu=$('userMenu');
  if(!loginBtn||!chip||!menu)return;
  if(!sessao){
    loginBtn.hidden=false;chip.hidden=true;
    menu.classList.remove('open');menu.hidden=true;chip.setAttribute('aria-expanded','false');
    $('meus-grupos')?.classList.add('hidden');
    return;
  }
  loginBtn.hidden=true;chip.hidden=false;
  const nome=v51Nome(),primeiro=nome.split(' ')[0].slice(0,18);
  $('userChipName').textContent=primeiro;
  $('userChipAvatar').innerHTML=v51AvatarHTML(sessao);
  $('umName').textContent=nome.length>22?nome.slice(0,21)+'…':nome;
  $('umAvatar').innerHTML=v51AvatarHTML(sessao);
  const conta=v51ContaNumero();
  $('umMeta').textContent=conta?('•••• '+String(conta).slice(-4)):'Conta Fabi';
  $('meus-grupos')?.classList.remove('hidden');
  if($('mgUserName'))$('mgUserName').textContent=primeiro;
}
function v51CloseUserMenu(){
  const menu=$('userMenu'),chip=$('userChip');
  if(!menu)return;
  menu.classList.remove('open');menu.hidden=true;
  chip?.setAttribute('aria-expanded','false');
}
function v51ToggleUserMenu(){
  const menu=$('userMenu'),chip=$('userChip');
  if(!menu||!chip)return;
  const abrir=!menu.classList.contains('open');
  if(abrir){menu.hidden=false;requestAnimationFrame(()=>menu.classList.add('open'));chip.setAttribute('aria-expanded','true')}
  else v51CloseUserMenu();
}
function v51InitAuthChrome(){
  $('userChip')?.addEventListener('click',v51ToggleUserMenu);
  $('userChip')?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();v51ToggleUserMenu()}});
  document.addEventListener('click',e=>{
    const area=$('authArea');
    if(area&&!area.contains(e.target))v51CloseUserMenu();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')v51CloseUserMenu()});
  $('umMyGroups')?.addEventListener('click',()=>{v51CloseUserMenu()});
  $('umLogout')?.addEventListener('click',async()=>{
    try{ if(typeof window.fabiOneSignalLogout==='function') await window.fabiOneSignalLogout(); }catch{}
    try{
      localStorage.removeItem('fabi_session');
      localStorage.removeItem('neconecta_user_session');
      localStorage.removeItem('fabi_group_refresh_v33');
      sessionStorage.removeItem('fabi_group_token');
    }catch{}
    v51RenderAuth();
    showSiteToast('Você saiu da conta. Pode voltar quando quiser!');
  });
  // Menu mobile
  const toggle=$('menuToggle'),nav=$('topnav');
  toggle?.addEventListener('click',()=>{
    const open=nav?.classList.toggle('open');
    toggle.setAttribute('aria-expanded',String(Boolean(open)));
    toggle.textContent=open?'✕':'☰';
  });
  nav?.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{
    nav.classList.remove('open');toggle?.setAttribute('aria-expanded','false');if(toggle)toggle.textContent='☰';
  }));
}

/* ---------- Menu inferior fixo (lote v5) ---------- */
// O componente é o mesmo do /figurinhas (fabi-bottom-nav.css); o estado
// ativo usa aria-current="page", como lá. Rank e Perfil são ligados no
// v53 (as funções abrirModalTop10/abrirModalPerfil vivem na IIFE dele).
function v51NavAtivo(id){for(const b of document.querySelectorAll('.fabi-bottom-nav__item')){if(b.id===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}}
function v51IrParaMeusGrupos(){
  if(v51Session()){
    v51NavAtivo('navMeusGrupos');
    document.getElementById('meus-grupos')?.scrollIntoView({block:'start'});
    v51CarregarMeusGrupos();
    // Lote v53: as duas fontes carregam juntas (cache de 5 min na ADM)
    // e o render é único (lista única com dedupe).
    v51CarregarMeusGruposAdmin();
  }else{
    // Anônimos não veem a seção #meus-grupos (fica hidden): o convite
    // para entrar é o login, com volta para a seção depois de entrar.
    showSiteToast('Entre com sua conta Fabi para ver seus grupos.');
    setTimeout(()=>{location.href='/login?redirect='+encodeURIComponent('/grupos#meus-grupos')},700);
  }
}
function v51InitBottomNav(){
  $('navInicio')?.addEventListener('click',()=>{v51NavAtivo('navInicio');document.getElementById('explorar')?.scrollIntoView({block:'start'})});
  $('navAdicionar')?.addEventListener('click',()=>{v51NavAtivo('navAdicionar');openModal('submit')});
  $('navMeusGrupos')?.addEventListener('click',v51IrParaMeusGrupos);
}
// Lote topo compacto (2026-12-13): o anúncio de avisos NÃO fica mais
// no topo empurrando os grupos para baixo da dobra. Ele vive no fluxo
// da grade, inserido depois dos primeiros grupos a cada render (o
// mesmo nó é movido, listeners intactos); entre renders fica
// "estacionado" depois da paginação, fora da primeira tela. Em fluxo:
// nunca cobre Entrar/Turbinar nem o menu inferior.
const PUSH_AD_APOS_CARDS=6;
function v51EstacionarAnuncioPush(){
  const card=$('fg53PushCard'),pager=$('pagination');
  if(card&&pager&&card.previousElementSibling!==pager)pager.after(card);
}
function v51InserirAnuncioPush(root){
  const card=$('fg53PushCard');
  if(!card||!root)return;
  const cards=root.querySelectorAll(':scope > .fg53-card');
  if(!cards.length){v51EstacionarAnuncioPush();return}
  cards[Math.min(PUSH_AD_APOS_CARDS,cards.length)-1].after(card);
}
// Lote vaga Fabi Free (2026-12-13): o cartão de avisos vira ANÚNCIO
// dispensável em fluxo (não cobre Entrar/Turbinar nem o menu inferior).
// Opt-in explícito: o pedido nativo só aparece ao tocar em "Ativar
// avisos". Fechar (× ou "Agora não") grava timestamp e o anúncio só
// volta depois de 7 dias; quem já ativou notificações (local, permissão
// concedida ou optedIn do OneSignal) ou negou a permissão não vê.
// A decisão pura vive em fabi-vaga-free-puro.js (testável em Node); sem
// ele, o anúncio simplesmente não aparece (nunca quebra a página).
const PUSH_GRUPOS_DISMISSED_KEY='fabi_grupos_push_dismissed';
const PUSH_GRUPOS_DISMISSED_AT_KEY='fabi_grupos_push_dismissed_at';
const PUSH_GRUPOS_ATIVO_KEY='fabi_grupos_push_ativo';
function v51PushCardNota(msg){const n=$('fg53PushNote');if(n)n.textContent=msg||''}
function v51PushDispensar(card){
  try{localStorage.setItem(PUSH_GRUPOS_DISMISSED_AT_KEY,String(Date.now()));localStorage.removeItem(PUSH_GRUPOS_DISMISSED_KEY)}catch{}
  card.hidden=true;
  // Devolve o foco a um ponto estável do catálogo, sem abrir teclado.
  const alvo=document.querySelector('.fg53-catalog-submit');
  if(alvo&&alvo.focus)alvo.focus({preventScroll:true});
}
function v51PushCardAtualizar(){
  const card=$('fg53PushCard');if(!card)return;
  const puro=window.FabiVagaFree;
  if(!puro||!puro.decidirAnuncioPush){card.hidden=true;return}
  let dispensadoEm=0,dispensadoLegado=false,ativado=false;
  try{dispensadoEm=Number(localStorage.getItem(PUSH_GRUPOS_DISMISSED_AT_KEY)||0)}catch{}
  try{dispensadoLegado=localStorage.getItem(PUSH_GRUPOS_DISMISSED_KEY)==='1'}catch{}
  try{ativado=localStorage.getItem(PUSH_GRUPOS_ATIVO_KEY)==='1'}catch{}
  const os=window.fabiBotPushReady;
  const decisao=puro.decidirAnuncioPush({
    agora:Date.now(),
    dispensadoEm:dispensadoEm,
    dispensadoLegado:dispensadoLegado,
    ativado:ativado,
    permissao:(typeof Notification!=='undefined'?Notification.permission:''),
    optedIn:!!(os&&os.User&&os.User.PushSubscription&&os.User.PushSubscription.optedIn)
  });
  if(decisao.registrarDispensaLegada){
    // Dispensa antiga sem timestamp: começa a contar os 7 dias agora,
    // sem reaparecer de surpresa para quem já tinha fechado.
    try{localStorage.setItem(PUSH_GRUPOS_DISMISSED_AT_KEY,String(Date.now()));localStorage.removeItem(PUSH_GRUPOS_DISMISSED_KEY)}catch{}
  }
  card.hidden=!decisao.mostrar;
}
function v51InitPushCard(){
  const card=$('fg53PushCard');if(!card)return;
  $('fg53PushDismiss')?.addEventListener('click',()=>v51PushDispensar(card));
  $('fg53PushLater')?.addEventListener('click',()=>v51PushDispensar(card));
  const btn=$('fg53PushEnable');if(!btn)return;
  btn.addEventListener('click',()=>{
    btn.disabled=true;btn.textContent='Ativando…';v51PushCardNota('');
    const semSdk=setTimeout(()=>{if(!window.fabiBotPushReady){btn.disabled=false;btn.textContent='Ativar avisos';v51PushCardNota('Não foi possível carregar o serviço de avisos. Tente de novo mais tarde.');}},8000);
    window.OneSignalDeferred=window.OneSignalDeferred||[];
    window.OneSignalDeferred.push(async function(OneSignal){
      clearTimeout(semSdk);
      try{
        await OneSignal.Notifications.requestPermission();
        if(typeof window.vincularOneSignalGrupos==='function')await window.vincularOneSignalGrupos();
        if(OneSignal.User&&OneSignal.User.PushSubscription&&OneSignal.User.PushSubscription.optedIn){
          try{localStorage.setItem(PUSH_GRUPOS_ATIVO_KEY,'1')}catch{}
          card.hidden=true;showSiteToast('Avisos ativados! Você será avisado sobre o seu grupo.');
        }else{
          btn.disabled=false;btn.textContent='Ativar avisos';
          v51PushCardNota('A notificação não foi ativada. Confira a permissão do navegador.');
        }
      }catch(e){
        console.warn('[Fabi Push grupos] Ativação:',e);
        btn.disabled=false;btn.textContent='Ativar avisos';
        v51PushCardNota('Não foi possível ativar as notificações neste navegador.');
      }
    });
  });
  v51PushCardAtualizar();
  v51InserirAnuncioPush($('groups'));
  document.addEventListener('fabi-bot-push-ready',()=>{v51PushCardAtualizar();const os=window.fabiBotPushReady;try{os&&os.User&&os.User.PushSubscription&&os.User.PushSubscription.addEventListener&&os.User.PushSubscription.addEventListener('change',v51PushCardAtualizar)}catch{}});
}

/* ---------- Meus grupos — LISTA ÚNICA (lote v53) ---------- */
// Uma só lista: cadastrados + ADM juntos, com dedupe. As duas fontes
// continuam sendo buscadas em paralelo (como antes), mas o render é único:
// um contador (#mgCount), um grid (#myGroupsGrid) e um só empty state.
// Um grupo cadastrado E administrado aparece UMA vez, com os dois selos
// ("Cadastrado" + "👑 ADM") e as ações combinadas.
// Chave de dedupe: ID de catálogo (24-hex) quando houver; senão o convite
// normalizado (código chat.whatsapp.com / canal); senão o JID normalizado
// (dígitos). A resposta de /meus-grupos-admin não traz o JID (o backend o
// remove por privacidade), então o convite é o fallback prático — e os
// itens ADM cadastrados sempre trazem id + convite do catálogo, então o
// merge por id cobre o caso que importa.
// Ordenação: impulsionados primeiro, depois cadastrados publicados, depois
// cadastrados não publicados (em análise / rejeitados / pausados), depois
// ADM ainda não cadastrados; dentro de cada faixa, por membros desc.
// Justificativa: o impulso pago é o que mais precisa de visibilidade e de
// acompanhamento; o publicado já rende (Ver / Impulsionar / Subir); o
// não-publicado precisa de atenção da pessoa; o ADM-não-cadastrado é
// potencial ainda não convertido. Membros desc desempatam porque grupo
// maior tende a ser o que a pessoa mais quer gerir.
let v51MeusGrupos=[];
let v51MeusGruposAdmin=[];
let v51AdminCarregado=false;
let v51AdminCarregando=false;
let v51AdminTotal=0;
let v51AdminHasMore=false;
let v51AdminLimite=50;
let v51MeusGruposCarregado=false;
let v51MeusGruposErro=null;
let v51AdminErro=null;
const V51_MG_EXIBIR_MAX=50;
const V51_STATUS={pending:'Aguardando análise',published:'Publicado',paused:'Pausado',rejected:'Rejeitado'};
function v51StatusClass(status){return ['published','pending','paused','rejected'].includes(status)?status:'pending'}
function v51NormInviteKey(invite){
  const raw=String(invite||'').trim();if(!raw)return '';
  try{
    const u=new URL(raw);
    if(u.hostname==='chat.whatsapp.com'){const code=u.pathname.replace(/\//g,'');if(code)return 'g:'+code.toLowerCase()}
    if(['whatsapp.com','www.whatsapp.com'].includes(u.hostname)){const m=u.pathname.match(/^\/channel\/([A-Za-z0-9]{12,80})\/?$/);if(m)return 'c:'+m[1].toLowerCase()}
  }catch{}
  return 'raw:'+raw.toLowerCase();
}
function v51MeusGruposKeys(g){
  // Todas as chaves que identificam o item — o merge casa se QUALQUER
  // uma coincidir. Isso importa porque as fontes não trazem os mesmos
  // campos: o ADM cadastrado traz id + convite, mas o ADM sem id só traz
  // o convite (o JID é removido da resposta por privacidade). Uma chave
  // única "prefere id" nunca casaria esses dois.
  const keys=[];
  const id=String(g?.id||'').trim();
  if(/^[a-f0-9]{24}$/i.test(id))keys.push('id:'+id.toLowerCase());
  const inv=v51NormInviteKey(g?.invite);
  if(inv)keys.push('inv:'+inv);
  const jid=String(g?.groupJid||g?.jid||g?.id||'').replace(/\D/g,'');
  if(/^\d{15,24}$/.test(jid))keys.push('jid:'+jid);
  if(!keys.length){
    const nome=String(g?.name||'').trim().toLowerCase();
    if(nome)keys.push('nome:'+nome);
  }
  return keys;
}
function v51MeusGruposKey(g){const k=v51MeusGruposKeys(g);return k.length?k[0]:''}
function v51MergeMeusGrupos(){
  const porChave=new Map();
  const registrar=(item)=>{for(const k of v51MeusGruposKeys(item))porChave.set(k,item)};
  const base=c=>({...(c||{}),cadastrado:!!(c&&(c.cadastrado||c.id)),isAdmin:false,_origem:'cadastro'});
  for(const g of v51MeusGrupos){
    if(!g)continue;
    const keys=v51MeusGruposKeys(g);if(!keys.length)continue;
    if(keys.some(k=>porChave.has(k)))continue; // duplicata dentro da fonte
    const item=base(g);
    registrar(item);
  }
  for(const a of v51MeusGruposAdmin){
    if(!a)continue;
    const keys=v51MeusGruposKeys(a);if(!keys.length)continue;
    const atual=keys.map(k=>porChave.get(k)).find(Boolean);
    if(atual){
      // Mesmo grupo nas duas fontes: uma só entrada, dados combinados.
      // O cadastro manda no status/foto/descrição/categoria; o ADM soma
      // membros (o maior vence), o selo e as ações de administrador.
      atual.isAdmin=true;atual._origem='ambos';
      atual.members=Math.max(Number(atual.members||0),Number(a.members||0));
      if(!atual.photo&&a.photo)atual.photo=a.photo;
      if(!atual.invite&&a.invite)atual.invite=a.invite;
      if(!atual.description&&a.description)atual.description=a.description;
      if(!atual.category&&a.category)atual.category=a.category;
      if(a.boostUntil&&(!atual.boostUntil||Date.parse(a.boostUntil)>Date.parse(atual.boostUntil)))atual.boostUntil=a.boostUntil;
      if(a.managed)atual.managed=true;
      if(a.requestFree)atual.requestFree=true;
      atual.views=Math.max(Number(atual.views||atual.clicks||0),Number(a.views||a.clicks||0));
      if(!atual.id&&a.id)atual.id=a.id;
      registrar(atual);
    }else{
      const item={...(a||{}),cadastrado:!!a.cadastrado,isAdmin:true,_origem:'admin'};
      registrar(item);
    }
  }
  return [...new Set(porChave.values())];
}
function v51MeusGruposRank(g){
  const boosted=Boolean(g.boostUntil&&Date.parse(g.boostUntil)>Date.now());
  if(boosted)return 0;
  if(g.cadastrado)return String(g.status||'')==='published'?1:2;
  return 3;
}
function v51OrdenarMeusGrupos(lista){
  return [...lista].sort((a,b)=>{
    const ra=v51MeusGruposRank(a),rb=v51MeusGruposRank(b);
    if(ra!==rb)return ra-rb;
    const mb=Number(b.members||0)-Number(a.members||0);
    if(mb!==0)return mb;
    return String(a.name||'').localeCompare(String(b.name||''),'pt-BR');
  });
}
async function v51CarregarMeusGrupos(){
  const grid=$('myGroupsGrid'),sync=$('mgSync');
  if(!grid)return;
  if(!v51Session()){v51MeusGrupos=[];v51MeusGruposCarregado=false;v51MeusGruposErro=null;grid.replaceChildren();return}
  // Skeleton enquanto sincroniza
  if(sync){
    sync.hidden=false;
    sync.innerHTML='<span class="spin" aria-hidden="true"></span> Sincronizando seus grupos com a conta Fabi…';
  }
  if(!grid.querySelector('.mygroup-card') && !grid.querySelector('.mg-empty')){
    const sk=document.createElement('div');
    sk.className='mg-skeleton';
    sk.id='mgSkeleton';
    sk.innerHTML='<div class="mg-skel-card"></div><div class="mg-skel-card"></div><div class="mg-skel-card"></div>';
    grid.replaceChildren(sk);
  }
  try{
    const okToken=await v51AssegurarToken();
    let token=sessionStorage.getItem('fabi_group_token')||'';
    if(!okToken&&!token)throw v51ErroToken();

    async function fetchMeus(t){
      const response=await fetch(v51Proxy('/api/grupos/meus-grupos'),{
        method:'POST',
        headers:{'Content-Type':'application/json','x-fabi-grupo-token':t,'Accept':'application/json'},
        cache:'no-store',
        body:JSON.stringify({fabiGrupoToken:t})
      });
      const data=await response.json().catch(()=>({}));
      return {response,data};
    }

    let {response,data}=await fetchMeus(token);

    if(response.status===401){
      const retry=await v51AssegurarToken(true);
      if(!retry)throw v51ErroToken();
      token=sessionStorage.getItem('fabi_group_token')||'';
      ({response,data}=await fetchMeus(token));
      if(response.status===401||!response.ok)throw v51ErroToken();
    }

    if(!response.ok||data.success===false){
      if(response.status===404)throw Error('indisponivel');
      throw Error(data.message||'falha');
    }

    // Aceita vários formatos de resposta do backend
    const lista=Array.isArray(data.grupos)?data.grupos
      :Array.isArray(data.groups)?data.groups
      :Array.isArray(data.data)?data.data
      :Array.isArray(data)?data:[];
    v51MeusGrupos=lista.filter(Boolean);
    v51MeusGruposCarregado=true;v51MeusGruposErro=null;

    if(sync){sync.hidden=true;sync.innerHTML='';}
    $('mgSkeleton')?.remove();
    v51RenderMeusGruposUnica();
    v51RenderBoostPick();
    v51AtualizarBadgeMenu();
  }catch(err){
    console.warn('[Fabi Grupos V51] meus grupos:',err.message);
    $('mgSkeleton')?.remove();
    v51MeusGruposErro=err.message;
    if(sync){
      sync.hidden=false;
      const msg=err.message==='sessao-expirada'
        ? v51TextoSessaoExpirada('para sincronizar seus grupos.','mgRetry')
        : err.message==='indisponivel'
          ? 'A sincronização ainda está sendo ativada no servidor. Você já pode cadastrar e divulgar normalmente.'
          : 'Não foi possível sincronizar agora. <button type="button" id="mgRetry">Tentar novamente</button>';
      sync.innerHTML=msg;
      $('mgRetry')?.addEventListener('click',()=>{
        sync.hidden=false;
        sync.innerHTML='<span class="spin" aria-hidden="true"></span> Sincronizando seus grupos com a conta Fabi…';
        v51CarregarMeusGrupos();
      });
    }
    // Mantém lista anterior se já tinha algo; senão mostra empty
    if(!v51MeusGrupos.length&&!v51MeusGruposAdmin.length)v51RenderMeusGruposUnica();
    else v51RenderMeusGruposUnica();
    v51RenderBoostPick();
    v51AtualizarBadgeMenu();
  }
}
function v51MeusGrupoCard(g){
  const cadastrado=!!g.cadastrado;
  const isAdmin=!!g.isAdmin;
  const status=cadastrado?String(g.status||'pending'):'nao-cadastrado';
  const boosted=Boolean(g.boostUntil&&Date.parse(g.boostUntil)>Date.now());
  const cardEl=el('article','mygroup-card'+(isAdmin?' mg-admin-card':'')+(cadastrado&&isAdmin?' mg-merged-card':''));
  cardEl.dataset.status=cadastrado?v51StatusClass(status):'nao-cadastrado';
  if(cadastrado&&isAdmin)cardEl.dataset.merged='1';
  // Cabeçalho com foto ao vivo (quando a robô sincronizou)
  const head=el('div','mygroup-head');
  const photoUrl=String(g.photo||'').trim();
  const av=el('div','mygroup-avatar');
  if(/^https?:\/\//i.test(photoUrl)||photoUrl.startsWith('/api/')){
    av.textContent=firstLetterFor(g.name)||'G';
    const img=document.createElement('img');
    av.append(fgPrepararImgFoto(img,photoUrl,null));
  }else{
    av.textContent=firstLetterFor(g.name)||'G';
  }
  const headMain=el('div','mygroup-head-main');
  const top=el('div','mygroup-top');
  top.append(el('h3','',g.name||'Comunidade sem nome'));
  if(isAdmin)top.append(el('span','mg-admin-seal','👑 ADM'));
  headMain.append(top);
  // Selos: status sempre; "Cadastrado" extra quando o card é a fusão
  // das duas fontes (o status sozinho não diria que ele também é ADM).
  const selos=el('div','mygroup-seals');
  if(cadastrado&&isAdmin)selos.append(el('span','mg-seal-cadastrado','✓ Cadastrado'));
  selos.append(el('span','mg-status '+(cadastrado?v51StatusClass(status):'nao-cadastrado'),cadastrado?(V51_STATUS[status]||status):'Não publicado'));
  headMain.append(selos);
  if(g.updatedAt||g.verifiedAt){
    const when=dateFmt(g.verifiedAt||g.updatedAt);
    if(when)headMain.append(el('small','mygroup-updated','Atualizado '+when+(g.managed?' · via Fabi':'')));
  }
  head.append(av,headMain);
  cardEl.append(head);
  const meta=el('div','mygroup-meta');
  meta.append(el('span','mg-tag',(g.type==='channel'?'📢 Canal':'👥 Grupo')+' · '+(g.category||'Outros')));
  if(g.requestFree)meta.append(el('span','mg-tag free','🛡 Solicitou Fabi Free'));
  if(boosted)meta.append(el('span','mg-tag boost','✦ Em destaque'));
  if(g.managed||g.freeEnabled)meta.append(el('span','mg-tag free','✓ Fabi conectada'));
  if(Number(g.members)>0)meta.append(el('span','mg-tag',Number(g.members).toLocaleString('pt-BR')+' membros'));
  if(Number(g.views||g.clicks||0)>0)meta.append(eyeViewsSpan(g.views||g.clicks||0,'mg-tag'));
  cardEl.append(meta);
  if(g.description)cardEl.append(el('p','mygroup-desc',String(g.description).slice(0,170)));
  const acts=el('div','mygroup-actions');
  const verPaginaGrupo=()=>{location.href=detailUrl(g.id,g.name)};
  if(cadastrado&&status==='published'){
    acts.append(createButton('Ver página do grupo',verPaginaGrupo,'mg-btn'));
    acts.append(createButton('↟ Subir grátis',()=>freeBumpGroup(g.id),'mg-btn free-bump-btn'));
    acts.append(createButton('✦ Impulsionar',()=>openModal('boost',g.id),'mg-btn primary'));
    if(isAdmin)acts.append(createButton('⚙️ Configurar',()=>v51ConfigurarGrupoAdmin(g),'mg-btn'));
  }else if(cadastrado&&status==='pending'){
    acts.append(el('span','mg-btn','⏳ Em análise pela equipe'));
    if(isAdmin)acts.append(createButton('⚙️ Configurar',()=>v51ConfigurarGrupoAdmin(g),'mg-btn'));
  }else if(cadastrado&&status==='rejected'){
    acts.append(createButton('Revisar cadastro',()=>openModal('submit'),'mg-btn primary'));
  }else if(cadastrado){
    acts.append(createButton('Ver no catálogo',()=>{location.hash='#explorar'},'mg-btn'));
    if(isAdmin)acts.append(createButton('⚙️ Configurar',()=>v51ConfigurarGrupoAdmin(g),'mg-btn'));
  }else{
    acts.append(createButton('🚀 Publicar no catálogo',()=>v51PublicarGrupoAdmin(g),'mg-btn primary'));
  }
  if(isAdmin&&g.invite){
    acts.append(createButton('Entrar no grupo',()=>window.open(String(g.invite),'_blank','noopener'),'mg-btn'));
  }
  if(g.invite){
    acts.append(createButton('Copiar convite',async()=>{
      try{await navigator.clipboard.writeText(String(g.invite));showSiteToast('Convite copiado!')}
      catch{showSiteToast('Não foi possível copiar agora.')}
    },'mg-btn'));
  }
  cardEl.append(acts);
  return cardEl;
}
function v51RenderMeusGruposUnica(){
  const grid=$('myGroupsGrid');
  if(!grid||!v51Session())return;
  const fundido=v51OrdenarMeusGrupos(v51MergeMeusGrupos());
  const carregando=!v51MeusGruposCarregado||!v51AdminCarregado;
  grid.replaceChildren();
  if(!fundido.length){
    if(carregando&&!v51MeusGruposErro&&!v51AdminErro){
      // Ainda buscando uma das fontes e nada para mostrar: skeleton.
      if(!grid.querySelector('.mg-skeleton')){
        const sk=document.createElement('div');
        sk.className='mg-skeleton';sk.id='mgSkeleton';
        sk.innerHTML='<div class="mg-skel-card"></div><div class="mg-skel-card"></div><div class="mg-skel-card"></div>';
        grid.append(sk);
      }
      return;
    }
    if(v51MeusGruposErro&&v51AdminErro){
      // v94 — as duas listas falharam por autorização expirada (e não
      // por rede nem por endpoint ausente): bloco honesto, sem retry
      // inútil — só um novo login renova a autorização deste aparelho.
      if(v51MeusGruposErro==='sessao-expirada'&&v51AdminErro==='sessao-expirada'&&v51TokenMotivo!=='rede'&&v51TokenMotivo!=='indisponivel'){
        const empty=el('div','mg-empty');
        empty.append(el('span','mg-empty-icon','🔑'));
        empty.append(el('strong','','Sua autorização de grupos expirou'));
        empty.append(el('p','','Sua conta continua ativa — só a autorização de grupos deste aparelho venceu. Entre novamente para renovar e ver suas comunidades.'));
        const row=el('div','mygroups-actions');row.style.justifyContent='center';
        const entrar=el('a','btn btn-primary','Entrar novamente');
        entrar.href='/login?redirect=%2Fgrupos%23meus-grupos';
        row.append(entrar);empty.append(row);
        grid.append(empty);
        return;
      }
      const empty=el('div','mg-empty');
      empty.append(el('span','mg-empty-icon','📶'));
      empty.append(el('strong','','Não foi possível carregar suas comunidades'));
      empty.append(el('p','','As duas listas falharam agora — nem os cadastrados nem os grupos onde você é ADM. Verifique a conexão e tente de novo.'));
      const row=el('div','mygroups-actions');row.style.justifyContent='center';
      const retry=el('button','btn btn-primary','↻ Tentar novamente');
      retry.type='button';retry.addEventListener('click',()=>v51AtualizarListaUnica(true));
      row.append(retry);empty.append(row);
      grid.append(empty);
      return;
    }
    const empty=el('div','mg-empty');
    empty.append(el('span','mg-empty-icon','🗂️'));
    empty.append(el('strong','','Nenhuma comunidade vinculada ainda'));
    empty.append(el('p','','Quando você cadastrar um grupo ou canal com o WhatsApp da sua conta Fabi, ele aparece aqui — e também aparecem os grupos onde você é ADM e a Fabi está. Um grupo que está nos dois aparece uma única vez.'));
    const row=el('div','mygroups-actions');
    row.style.justifyContent='center';
    const cta=el('button','btn btn-primary','＋ Cadastrar meu primeiro grupo');
    cta.type='button';cta.addEventListener('click',()=>openModal('submit'));
    const free=el('a','btn btn-secondary','Quero a Fabi Free ↗');
    free.href='#escolher-fabi-free';
    free.setAttribute('data-free-choice','true');
    free.addEventListener('click',e=>{
      e.preventDefault();
      if(typeof window.abrirEscolhaFree==='function'){window.abrirEscolhaFree();return}
      const estatico=document.querySelector('[data-free-choice]');
      if(estatico){estatico.click();return}
      location.href='/conectar#escolher-fabi';
    });
    row.append(cta,free);
    empty.append(row);
    grid.append(empty);
    return;
  }
  for(const g of fundido.slice(0,V51_MG_EXIBIR_MAX))grid.append(v51MeusGrupoCard(g));
  const rodape=el('div','mg-admin-foot');
  const total=fundido.length;
  const mostrando=Math.min(total,V51_MG_EXIBIR_MAX);
  rodape.append(el('span','mygroups-sub',total===1?'1 comunidade.':('Mostrando '+mostrando+' de '+total+' comunidades.')+(v51AdminHasMore?' Há mais grupos onde você é ADM — toque em “Ver mais”.':'')));
  if(total>V51_MG_EXIBIR_MAX||v51AdminHasMore){
    rodape.append(createButton('Ver mais grupos',()=>{v51AdminLimite=200;v51CarregarMeusGruposAdmin();},'mg-btn'));
  }
  rodape.append(createButton('↻ Atualizar lista',()=>v51AtualizarListaUnica(true),'mg-btn'));
  grid.append(rodape);
}
// Compat: os renders antigos agora desenham a lista única.
function v51RenderMeusGrupos(){v51RenderMeusGruposUnica()}
function v51RenderMeusGruposAdmin(){v51RenderMeusGruposUnica()}
function v51AtualizarListaUnica(forcar){
  v51CarregarMeusGrupos();
  v51CarregarMeusGruposAdmin(forcar);
}
function v51AtualizarBadgeMenu(){
  const total=v51MergeMeusGrupos().length;
  const badge=$('umCount');
  if(badge)badge.textContent=String(total);
  const cc=$('mgCount');
  if(cc)cc.textContent=String(total);
  // Ids da versão de duas seções (removidos no HTML v53); guarda por segurança.
  const ccad=$('mgCountCadastrados');if(ccad)ccad.textContent=String(v51MeusGrupos.length);
  const cadm=$('mgCountAdmin');if(cadm)cadm.textContent=v51AdminCarregado?String(v51AdminTotal):'–';
}
function v51AtualizarContadorAdmin(){v51AtualizarBadgeMenu()}

/* ---------- Meus grupos — fonte "Sou ADM" ---------- */
// Grupos do WhatsApp em que a pessoa é administradora (e a Fabi está),
// vindos de POST /api/grupos/meus-grupos-admin. Na lista única, esta fonte
// é fundida com a de cadastrados (v51MergeMeusGrupos); não há mais grade
// nem empty state próprios.
async function v51CarregarMeusGruposAdmin(forcar){
  const grid=$('myGroupsGrid'),sync=$('mgSyncAdmin');
  if(!grid)return;
  if(!v51Session()){v51MeusGruposAdmin=[];v51AdminCarregado=false;v51AdminErro=null;grid.replaceChildren();return}
  if(v51AdminCarregando)return;
  v51AdminCarregando=true;
  if(sync){
    sync.hidden=false;
    sync.innerHTML='<span class="spin" aria-hidden="true"></span> Procurando os grupos onde você é ADM…';
  }
  if(!grid.querySelector('.mygroup-card')&&!grid.querySelector('.mg-empty')&&!grid.querySelector('.mg-skeleton')){
    const sk=document.createElement('div');
    sk.className='mg-skeleton';sk.id='mgAdminSkeleton';
    sk.innerHTML='<div class="mg-skel-card"></div><div class="mg-skel-card"></div><div class="mg-skel-card"></div>';
    grid.replaceChildren(sk);
  }
  try{
    const okToken=await v51AssegurarToken();
    let token=sessionStorage.getItem('fabi_group_token')||'';
    if(!okToken&&!token)throw v51ErroToken();
    async function fetchAdmin(t){
      const response=await fetch(v51Proxy('/api/grupos/meus-grupos-admin'),{
        method:'POST',
        headers:{'Content-Type':'application/json','x-fabi-grupo-token':t,'Accept':'application/json'},
        cache:'no-store',
        body:JSON.stringify({fabiGrupoToken:t,limite:v51AdminLimite,atualizar:!!forcar})
      });
      const data=await response.json().catch(()=>({}));
      return {response,data};
    }
    let {response,data}=await fetchAdmin(token);
    if(response.status===401){
      const retry=await v51AssegurarToken(true);
      if(!retry)throw v51ErroToken();
      let token=sessionStorage.getItem('fabi_group_token')||'';
      ({response,data}=await fetchAdmin(token));
      if(response.status===401||!response.ok)throw v51ErroToken();
    }
    if(!response.ok||data.success===false){
      if(response.status===404)throw Error('indisponivel');
      throw Error(data.message||'falha');
    }
    const lista=Array.isArray(data.grupos)?data.grupos:[];
    v51MeusGruposAdmin=lista.filter(Boolean);
    v51AdminTotal=Number(data.total||v51MeusGruposAdmin.length)||0;
    v51AdminHasMore=!!data.hasMore;
    v51AdminCarregado=true;v51AdminErro=null;
    if(sync){sync.hidden=true;sync.innerHTML='';}
    $('mgAdminSkeleton')?.remove();
    v51RenderMeusGruposUnica();
    v51AtualizarBadgeMenu();
  }catch(err){
    console.warn('[Fabi Grupos V51] meus grupos (admin):',err.message);
    $('mgAdminSkeleton')?.remove();
    v51AdminErro=err.message;
    if(sync){
      sync.hidden=false;
      const msg=err.message==='sessao-expirada'
        ? v51TextoSessaoExpirada('para ver os grupos onde você é ADM.','mgAdminRetry')
        : err.message==='indisponivel'
          ? 'A lista de grupos administrados ainda está sendo ativada no servidor.'
          : 'Não foi possível buscar os grupos onde você é ADM agora. <button type="button" id="mgAdminRetry">Tentar novamente</button>';
      sync.innerHTML=msg;
      $('mgAdminRetry')?.addEventListener('click',()=>{
        sync.hidden=false;
        sync.innerHTML='<span class="spin" aria-hidden="true"></span> Procurando os grupos onde você é ADM…';
        v51CarregarMeusGruposAdmin(true);
      });
    }
    v51RenderMeusGruposUnica();
    v51AtualizarBadgeMenu();
  }finally{
    v51AdminCarregando=false;
  }
}
function v51PublicarGrupoAdmin(g){
  // Pré-preenche o cadastro com o nome (e o convite, quando houver); o
  // openModal('submit') já dispara a verificação do convite sozinho.
  const inv=$('inviteWhatsApp');if(inv)inv.value=String(g.invite||'');
  const nome=$('fg53Name');if(nome)nome.value=String(g.name||'');
  openModal('submit');
  showSiteToast('Pré-preenchido com "'+String(g.name||'grupo')+'" — confira e envie.');
}
function v51ConfigurarGrupoAdmin(g){
  // Card fundido (cadastrado + ADM): abre o cadastro pré-preenchido para
  // a pessoa revisar/editar os dados da divulgação — mesmo formulário do
  // "Publicar no catálogo", agora para um grupo que já está no catálogo.
  const inv=$('inviteWhatsApp');if(inv)inv.value=String(g.invite||'');
  const nome=$('fg53Name');if(nome)nome.value=String(g.name||'');
  openModal('submit');
  showSiteToast('Editando o cadastro de "'+String(g.name||'grupo')+'" — confira e envie.');
}

/* ---------- Planos de destaque ---------- */
let v51PendingPlan='week';
function v51InitBoostPlans(){
  document.querySelectorAll('[data-boost-plan]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      v51PendingPlan=btn.dataset.boostPlan||'week';
      const publicados=(v51MeusGrupos||[]).filter(g=>g&&g.status==='published');
      const alvo=publicados.find(g=>groups.some(x=>String(x.id)===String(g.id)))||publicados[0];
      if(alvo){
        const sel=$('boostPlan');if(sel)sel.value=v51PendingPlan;
        openModal('boost',alvo.id);
        if(sel)sel.value=v51PendingPlan;
        return;
      }
      document.getElementById('explorar')?.scrollIntoView({block:'start'});
      showSiteToast('Escolha o grupo que deseja destacar e toque em ✦ Patrocinar.');
      setTimeout(()=>{
        document.querySelectorAll('.boost-card-btn').forEach(b=>{
          b.classList.add('hint-pulse');
          setTimeout(()=>b.classList.remove('hint-pulse'),3600);
        });
      },600);
    });
  });
}
function v51RenderBoostPick(){
  const chips=$('boostPickChips'),title=$('boostPickTitle'),text=$('boostPickText');
  if(!chips)return;
  const publicados=(v51MeusGrupos||[]).filter(g=>g&&g.status==='published');
  chips.replaceChildren();
  if(!publicados.length){
    $('freeBumpChips')?.replaceChildren();
    if(title)title.textContent='Qual comunidade vai ganhar destaque?';
    if(text)text.textContent='Toque em um dos planos e escolha o grupo no catálogo — qualquer pessoa pode impulsionar, sem virar administradora.';
    return;
  }
  if(title)title.textContent='Impulsione uma das suas comunidades';
  if(text)text.textContent='Escolha qual das suas publicadas vai aparecer no topo, como anúncio e nos Destaques do Dia.';
  for(const g of publicados.slice(0,4)){
    const chip=document.createElement('button');
    chip.type='button';chip.className='bp-chip';
    chip.textContent='✦ '+(g.name||'Comunidade').slice(0,26);
    chip.title=g.name||'Impulsionar comunidade';
    chip.addEventListener('click',()=>{const sel=$('boostPlan');if(sel)sel.value=v51PendingPlan;openModal('boost',g.id)});
    chips.append(chip);
  }
  const freeChips=$('freeBumpChips');
  if(freeChips){
    freeChips.replaceChildren();
    for(const g of publicados.slice(0,4)){
      const chip=document.createElement('button');chip.type='button';chip.className='bp-chip free-bump-chip';
      chip.textContent='↟ '+(g.name||'Comunidade').slice(0,26);chip.title='Subir '+(g.name||'comunidade')+' gratuitamente';
      chip.addEventListener('click',()=>freeBumpGroup(g.id));freeChips.append(chip);
    }
  }
}
function v51AtualizarFomo(){
  const alvo=$('boostFomoText');
  if(!alvo)return;
  const emDestaque=(groups||[]).filter(isBoosted).length;
  alvo.textContent=emDestaque>0
    ? (emDestaque===1?'⏳ 1 comunidade já está em destaque — garanta a sua':'⏳ '+emDestaque+' comunidades em destaque — garanta a sua')
    : '🔥 Seja a primeira comunidade em destaque desta semana';
}

/* ---------- Contadores animados ---------- */
function v51Contar(alvo,final){
  if(!alvo)return;
  const dur=1200,inicio=performance.now(),fmt=n=>Number(n).toLocaleString('pt-BR');
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches){alvo.textContent=fmt(final);return}
  function passo(t){
    const p=Math.min(1,(t-inicio)/dur);
    alvo.textContent=fmt(Math.round(final*(1-Math.pow(1-p,3))));
    if(p<1)requestAnimationFrame(passo);
  }
  requestAnimationFrame(passo);
}
function v51AtualizarContadores(){
  const total=Number($('totalGroups')?.textContent.replace(/\D/g,''))||groups.length;
  const cats=Number($('totalCategories')?.textContent.replace(/\D/g,''))||new Set(groups.map(g=>g.category||'Outros')).size;
  v51Contar($('statTotalGroups'),total);
  v51Contar($('statTotalCats'),cats);
}

/* ---------- Reveal on scroll ---------- */
function v51InitReveal(){
  const alvos=document.querySelectorAll('.reveal, .hero-copy, .hero-art, .how-intro, .how-steps, .catalog-title, .free-content, .free-graphic, .faq-intro, .faq-list, .final-cta, .podium-heading-copy, .podium-grid');
  alvos.forEach(el=>{if(!el.classList.contains('reveal'))el.classList.add('reveal')});
  if(!('IntersectionObserver' in window)){document.querySelectorAll('.reveal').forEach(e=>e.classList.add('is-visible'));return}
  const obs=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.add('is-visible');obs.unobserve(entry.target)}
    });
  },{rootMargin:'0px 0px -8% 0px',threshold:.08});
  document.querySelectorAll('.reveal').forEach(e=>obs.observe(e));
  // Garante visibilidade imediata do que já está na tela.
  setTimeout(()=>document.querySelectorAll('.reveal').forEach(e=>{
    const r=e.getBoundingClientRect();
    if(r.top<window.innerHeight&&r.bottom>0)e.classList.add('is-visible');
  }),60);
}

v51InitAuthChrome();
v51RenderAuth();
v51InitBoostPlans();
v51InitBottomNav();
v51InitPushCard();
v51InitReveal();
// Lote v5: voltar do login com #meus-grupos rola para a seção (que o
// v51RenderAuth acabou de exibir para quem está logado).
if(location.hash==='#meus-grupos'&&v51Session())setTimeout(()=>document.getElementById('meus-grupos')?.scrollIntoView({block:'start'}),400);
window.addEventListener('storage',e=>{
  if(e.key==='fabi_session'||e.key==='neconecta_user_session'){v51RenderAuth();v51CarregarMeusGrupos();v51CarregarMeusGruposAdmin()}
});

loadPodium();

window.FabiGruposPublic={get groups(){return groups},openDetails,detailUrl,joinUrl,openSubmit:()=>openModal('submit'),showToast:showSiteToast,reload:loadGroups};
// Lote topo-perfil: o v51.js é uma IIFE — sem este export, as funções
// v51* NÃO existem como globais e o v53 (que as chama via typeof) as
// considerava ausentes: resolverFotoRelativa sempre null (foto relativa
// nunca resolvia no modal), atualizarFotoDaConta e trocarFotoPerfil
// mortos, e a renovação de token pulada. O v53 lê tudo por
// window.FabiGruposV51 (com guarda, caso o v51 ainda não tenha carregado).
window.FabiGruposV51={v51Proxy,v51Session,v51ContaNumero,v51AssegurarToken,v51RepararNumeroSessao,v51ErroToken,v51TextoSessaoExpirada,get v51TokenMotivo(){return v51TokenMotivo},v51SalvarAvatar,v51RenderAuth,v51CloseUserMenu,v51Nome,v51ResolverFoto,v51CarregarMeusGrupos,v51CarregarMeusGruposAdmin,v51RenderMeusGruposUnica,v51MergeMeusGrupos,v51OrdenarMeusGrupos,v51MeusGruposKey,v51FindGroup,v51NormGroupRef,v51AtualizarListaUnica};
loadGroups().then(()=>{
  try{
    v51AtualizarContadores();
    v51AtualizarFomo();
  }catch(err){console.warn('[Fabi Grupos V51]',err.message)}
  if(v51Session()){v51CarregarMeusGrupos();v51CarregarMeusGruposAdmin()}
}).catch(()=>{});
})();

