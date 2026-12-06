(()=>{
'use strict';
const PROXY_HOST='https://orange-hill-2e61.gbscabral15.workers.dev';
const BACKEND='http://br2.bronxyshost.com:4009';
const BACKEND_HOST=BACKEND.replace(/^https?:\/\//,'').replace(/\/$/,'');
const API_URL=PROXY_HOST+'/'+BACKEND_HOST+'/proxy?url=';

// Mesmo padrão usado no conectar.html:
// o destino COMPLETO vai dentro do parâmetro ?url= do Worker.
function proxyUrl(target){
  return API_URL+encodeURIComponent(String(target||''));
}
const CATALOG_URL='/assets/pokemons.json';
let LOCAL_CATALOG=null;
const APP_ID='6ba779b7-14c6-4a31-b955-0c8567a9039b';
const state={profile:null,ranking:[],market:null,tradeTarget:null,notifications:[],boss:null,hall:null,hallStale:false,hallUpdatedAt:0,unread:0,groupHighlights:null,groupHighlightsLoading:false,tab:'world',biome:'random',busy:false,query:'',rarity:'all',timer:null,rankTimer:null,notifTimer:null,bossTimer:null,hallTimer:null,rankMode:'global',hallFilter:'all',hallExpanded:[],pixWatch:null,focusAuction:null,bossPokemonUid:null,bossReadyAt:0,bossAuto:null};
setInterval(()=>{if(document.hidden||state.tab!=='boss')return;const b=document.querySelector('[data-action="boss-quick"]');if(!b)return;const until=Math.max(state.bossReadyAt,Date.parse(state.boss?.active?.me?.nextAttackAt||0)||0),seconds=Math.max(0,Math.ceil((until-Date.now())/1000));b.textContent=seconds?`⏳ Próximo ataque em ${seconds}s`:'⚡ Ataque rápido · escolher por mim';b.disabled=state.busy||seconds>0||!(state.boss?.eligiblePokemon||[]).some(p=>p.available);document.querySelectorAll('[data-action="boss-attack"]').forEach(x=>{x.disabled=state.busy||seconds>0;});},1000);
const TAB_IDS=['world','collection','farm','missions','arena','boss','season','ranking','hall','market','shop','achievements','drops','training'];
let modalVersion=0,modalReturnFocus=null,hallRequest=null;
const pendingReads=new Set();
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fmt=n=>Number(n||0).toLocaleString('pt-BR');
const pct=n=>`${Math.round(Number(n||0)*100)}%`;
const R_LABEL={common:'Comum',uncommon:'Incomum',rare:'Raro',epic:'Épico',legendary:'Lendário',mythical:'Mítico'};
const R_EMOJI={common:'⚪',uncommon:'🔵',rare:'🟣',epic:'🟠',legendary:'🟡',mythical:'🔴'};
const gameIcon=(name,cls='')=>`<img class="pk-game-icon ${cls}" src="/assets/game-${name}.svg" alt="" aria-hidden="true" loading="lazy">`;
const rarityIcon=rarity=>gameIcon('rarity-'+(rarity||'common'),'pk-rarity-icon');
// O primeiro gesto libera o áudio antes de qualquer chamada de rede.
let soundOn=true,audioContext=null,audioMaster=null,audioReady=null,lastSound=0,bossLoading=false;
const activeSoundNodes=new Set();
try{soundOn=localStorage.getItem('pk_sound')!=='0'}catch(_){}
function syncSound(){
  const b=$('#pkSoundBtn');if(!b)return;
  b.innerHTML=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4 6 8H3v8h3l5 4Z"/>${soundOn?'<path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>':'<path d="m16 9 6 6m0-6-6 6"/>'}</svg>`;
  b.title=soundOn?'Efeitos ligados · clique para silenciar':'Efeitos desligados · clique para ativar';
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(soundOn));
}
function unlockAudio(){
  if(!soundOn||document.hidden)return Promise.resolve(false);
  try{
    const C=window.AudioContext||window.webkitAudioContext;if(!C)return Promise.resolve(false);
    if(!audioContext||audioContext.state==='closed'){
      audioContext=new C();audioMaster=audioContext.createGain();audioMaster.gain.value=.9;audioMaster.connect(audioContext.destination);
    }
    if(audioContext.state==='running')return Promise.resolve(true);
    if(!audioReady)audioReady=audioContext.resume().then(()=>audioContext.state==='running').catch(()=>false).finally(()=>{audioReady=null});
    return audioReady;
  }catch(_){return Promise.resolve(false)}
}
function stopSounds(){
  for(const node of activeSoundNodes){try{node.stop()}catch(_){}}
  activeSoundNodes.clear();
}
async function sound(kind='click'){
  if(!soundOn||document.hidden)return;
  const requestedAt=Date.now();if(kind==='click'&&requestedAt-lastSound<80)return;lastSound=requestedAt;
  if(!await unlockAudio()||!soundOn||document.hidden||Date.now()-requestedAt>800)return;
  try{
    const patterns={click:[660,880],attack:[240,130,85],hit:[160,110],win:[523,659,784,1047],loss:[392,294,196,147],miss:[220,165],throw:[440,660,880],capture:[659,784,988,1318]};
    const notes=patterns[kind]||patterns.click,step=kind==='click'?.045:.095,duration=kind==='click'?.09:.18;
    notes.forEach((hz,i)=>{
      const o=audioContext.createOscillator(),g=audioContext.createGain(),t=audioContext.currentTime+.005+i*step;
      o.type=['attack','hit','throw'].includes(kind)?'triangle':'sine';o.frequency.setValueAtTime(hz,t);
      if(kind==='attack'||kind==='throw')o.frequency.exponentialRampToValueAtTime(hz*.55,t+duration);
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(kind==='click'?.24:.25,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      o.connect(g);g.connect(audioMaster);activeSoundNodes.add(o);
      o.onended=()=>{activeSoundNodes.delete(o);o.disconnect();g.disconnect()};o.start(t);o.stop(t+duration+.02);
    });
  }catch(_){}
}
// Uma única faixa para toda a jornada; trocar de aba não reinicia a música.
let musicOn=true,musicAudio=null,musicPending=null,musicStarted=false,musicUnavailable=false;
try{musicOn=localStorage.getItem('pk_music')!=='0'}catch(_){}
function syncMusic(){
  const b=$('#pkMusicBtn');if(!b)return;
  const playing=musicAudio&&!musicAudio.paused&&!musicUnavailable;
  b.innerHTML=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="16" rx="3" ry="3"/>${musicOn?'':'<path d="m3 3 18 18"/>'}</svg>`;
  b.setAttribute('aria-pressed',String(musicOn));b.dataset.playing=String(!!playing);
  b.title=musicUnavailable?'Música indisponível · clique para tentar novamente':musicOn?(playing?'Música tocando · clique para pausar':'Música ligada · inicia ao tocar na página'):'Música pausada · clique para ativar';
  b.setAttribute('aria-label',b.title);
}
function getMusic(){
  if(!musicAudio){
    musicAudio=new Audio('/pocket-adventure-loop.mp3');musicAudio.id='pkBackgroundMusic';musicAudio.loop=true;musicAudio.preload='none';musicAudio.volume=.2;
    musicAudio.addEventListener('playing',()=>{musicStarted=true;musicUnavailable=false;syncMusic()});
    musicAudio.addEventListener('pause',syncMusic);
    musicAudio.addEventListener('error',()=>{musicUnavailable=true;syncMusic()});
  }
  return musicAudio;
}
function playMusic(explicit=false){
  if(!musicOn||document.hidden||(musicUnavailable&&!explicit))return;
  const audio=getMusic();if(!audio.paused||musicPending)return;
  if(musicUnavailable&&explicit){musicUnavailable=false;audio.load()}
  try{
    musicPending=Promise.resolve(audio.play()).then(()=>{if(!musicOn||document.hidden)audio.pause()}).catch(e=>{
      if(e.name!=='NotAllowedError'&&e.name!=='AbortError')musicUnavailable=true;
      if(explicit&&e.name!=='AbortError')toast(musicUnavailable?'Não foi possível carregar a música. Tente novamente mais tarde.':'Toque novamente para iniciar a música.','err');
    }).finally(()=>{musicPending=null;syncMusic()});
  }catch(_){musicUnavailable=true;syncMusic()}
}
function toggleMusic(){
  if(musicUnavailable){musicOn=true;playMusic(true)}
  else{musicOn=!musicOn;if(musicOn)playMusic(true);else musicAudio?.pause()}
  try{localStorage.setItem('pk_music',musicOn?'1':'0')}catch(_){}syncMusic();
}
function primeAudio(e){if(!e.isTrusted)return;if(soundOn)void unlockAudio();if(!e.target.closest('#pkMusicBtn'))playMusic()}
document.addEventListener('pointerdown',primeAudio,{capture:true,passive:true});
document.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key))primeAudio(e)},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopSounds();musicAudio?.pause()}else if(musicStarted)playMusic()});
window.addEventListener('pagehide',()=>musicAudio?.pause());
window.addEventListener('pageshow',()=>{if(musicStarted)playMusic()});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled||!e.isTrusted)return;
  if(b.id==='pkMusicBtn'){toggleMusic();sound('click');return}
  if(b.id==='pkSoundBtn'){
    soundOn=!soundOn;try{localStorage.setItem('pk_sound',soundOn?'1':'0')}catch(_){}syncSound();
    if(soundOn){void unlockAudio().then(ready=>{if(ready)sound('click');else toast('O navegador não liberou o áudio. Toque novamente no controle de som.','err')})}else stopSounds();
    return;
  }
  if(['boss-attack','battle-move'].includes(b.dataset.action)){if(!state.busy)sound('attack');return}
  sound(b.dataset.action==='capture'?'throw':'click');
},true);
function syncBossBeacon(){
  let b=$('#pkBossBeacon');if(!b){b=document.createElement('button');b.id='pkBossBeacon';b.type='button';b.className='pk-boss-beacon';b.dataset.action='tab';b.dataset.tab='boss';document.body.appendChild(b)}
  const boss=state.boss?.active;
  b.hidden=!(boss?.status==='active'&&Number(boss.currentHp)>0&&Number(boss.remainingMs)>0&&state.tab!=='boss');
  if(!b.hidden){b.innerHTML=`<span class="pk-beacon-icon" aria-hidden="true">👹</span><span><small>INCURSÃO AO VIVO</small><strong>${esc(boss.name)}</strong><em>${fmt(boss.currentHp)} HP · Entrar na batalha →</em></span>`;b.setAttribute('aria-label',`Boss ativo: ${boss.name}. Entrar na batalha`)}
  syncSound();
}
const TYPE_PT={normal:'Normal',fire:'Fogo',water:'Água',electric:'Elétrico',grass:'Planta',ice:'Gelo',fighting:'Lutador',poison:'Veneno',ground:'Terra',flying:'Voador',psychic:'Psíquico',bug:'Inseto',rock:'Pedra',ghost:'Fantasma',dark:'Sombrio',dragon:'Dragão',steel:'Aço',fairy:'Fada'};

async function loadLocalCatalog(){
  if(LOCAL_CATALOG)return LOCAL_CATALOG;
  const res=await fetch(CATALOG_URL,{cache:'no-store'});
  if(!res.ok)throw new Error(`Catálogo local HTTP ${res.status}`);
  const data=await res.json();
  if(!data||typeof data!=='object')throw new Error('Catálogo local inválido.');
  LOCAL_CATALOG=data;
  return data;
}
function localSpecies(id){
  if(!LOCAL_CATALOG)return null;
  if(Array.isArray(LOCAL_CATALOG))return LOCAL_CATALOG.find(x=>Number(x?.id)===Number(id))||null;
  return LOCAL_CATALOG[String(id)]||LOCAL_CATALOG[Number(id)]||null;
}


function session(){
  let s={};
  for(const key of ['fabi_session','neconecta_user_session']){
    try{const x=JSON.parse(localStorage.getItem(key)||'null');if(x&&typeof x==='object')s={...s,...x};}catch(_){ }
  }
  return {numero:String(s.numero||s.telefone||s.phone||'').replace(/\D/g,''),nome:String(s.nome||s.username||s.name||'Treinador').slice(0,80),groupId:s.groupId||s.grupoId||s.grupo||null,credential:s.id||'',avatar:s.avatar||s.foto||s.fotoPerfil||'/flogo.jpg'};
}
function backendTarget(path){
  if(!path)return BACKEND;
  if(/^https?:\/\//i.test(path))return path;
  return BACKEND.replace(/\/$/,'')+(String(path).startsWith('/')?'':'/')+String(path);
}
function targetWithAuth(path){
  const u=session();
  const target=new URL(backendTarget(path));
  if(u.numero)target.searchParams.set('numero',u.numero);
  if(u.nome)target.searchParams.set('nome',u.nome);
  if(u.groupId)target.searchParams.set('groupId',u.groupId);
  if(playerSession.token)target.searchParams.set('playerToken',playerSession.token);
  return target.toString();
}
function endpoint(path){return proxyUrl(backendTarget(path))}
function withAuth(path){return proxyUrl(targetWithAuth(path))}
async function api(path,opts={}){
  const method=(opts.method||'GET').toUpperCase();
  const u=session();
  let body=opts.body||null;

  if(method!=='GET'&&method!=='HEAD'){
    body={playerToken:playerSession.token,...(body||{}),contaNumero:u.numero,nomeUsuario:u.nome,nomeConta:u.nome,groupId:(body&&body.groupId)||u.groupId||undefined};
  }

  // GET não envia headers personalizados: evita preflight CORS desnecessário.
  const requestOptions={method,mode:'cors'};
  if(method!=='GET'&&method!=='HEAD'){
    requestOptions.headers={'Content-Type':'application/json',...(opts.headers||{})};
    requestOptions.body=body?JSON.stringify(body):undefined;
  }

  let res,raw;const controller=new AbortController();requestOptions.signal=controller.signal;
  const timeout=setTimeout(()=>controller.abort(),20000);
  try{
    res=await fetch(method==='GET'?withAuth(path):endpoint(path),requestOptions);
    raw=await res.text();
  }catch(fetchErr){
    const e=new Error(fetchErr.name==='AbortError'?'A conexão demorou demais. Tente novamente.':'Falha ao acessar o Proxy da Fabi.');
    e.cause=fetchErr;
    e.stage='proxy';
    throw e;
  }finally{clearTimeout(timeout)}

  let data;
  try{
    data=raw?JSON.parse(raw):{};
  }catch(_){
    const e=new Error(`Resposta inválida do backend (HTTP ${res.status}).`);
    e.status=res.status;
    e.preview=raw.slice(0,180);
    e.stage='backend-response';
    throw e;
  }

  if(!res.ok||(data.success===false&&!(String(path).split('?')[0]==='/api/pokemon-adventure/capture'&&typeof data.fled==='boolean'&&data.profile&&!data.error))){
    const e=new Error(data.error||data.message||`Backend respondeu HTTP ${res.status}.`);
    e.status=res.status;
    e.remainingMs=data.remainingMs;
    e.energyCost=data.energyCost;
    e.stage='backend';
    throw e;
  }
  return data;
}
function imageUrl(sp){
  const id=Number(sp?.id||sp?.speciesId||0);
  return id?proxyUrl(`${BACKEND}/pokemon/images/artwork_${id}.png`):'/flogo.jpg';
}
function fallback(sp){
  const id=Number(sp?.id||sp?.speciesId||0);
  const local=id?localSpecies(id):null;
  return sp?.artworkFallback||sp?.artwork||local?.artwork||local?.sprite||'/flogo.jpg';
}
function timeLeft(iso){const ms=Date.parse(iso||0)-Date.now();if(ms<=0)return'PRONTO';const h=Math.floor(ms/3600000),m=Math.ceil((ms%3600000)/60000);return h?`${h}h ${m}min`:`${Math.max(1,m)}min`}
function xpNeed(l){return 100+(Math.max(1,Number(l))-1)*45}
function seasonTimeLeft(iso){const ms=Math.max(0,Date.parse(iso||0)-Date.now());const d=Math.ceil(ms/86400000);if(d>=2)return `${d}d`;const h=Math.ceil(ms/3600000);return h?`${h}h`:'encerrando';}
function toast(msg,type='ok'){const w=$('#pkToastWrap');if(!w)return;const t=document.createElement('div');t.className='pk-toast'+(type==='err'?' err':'');t.textContent=msg;w.appendChild(t);setTimeout(()=>t.remove(),4200)}
const busyButtons=new Set();
function setBusy(v){
  state.busy=v;
  if(v){$$('[data-action]').forEach(b=>{if(b.tagName==='BUTTON'&&!b.disabled&&!['tab','close','closecine','notif-open','notif-enable','notif-read-all','hall-refresh'].includes(b.dataset.action)){b.disabled=true;busyButtons.add(b)}})}
  else{busyButtons.forEach(b=>{if(b.isConnected)b.disabled=false});busyButtons.clear()}
}
function rarityLabel(r){return R_LABEL[r]||r}
function typesLabel(arr){return (arr||[]).map(t=>TYPE_PT[t]||t).join(' / ')}

async function initOneSignal(){
  const u=session();if(!u.numero)return;
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  window.OneSignalDeferred.push(async OneSignal=>{
    try{
      await OneSignal.init({appId:APP_ID,serviceWorkerPath:'/sw.js',serviceWorkerParam:{scope:'/'},notifyButton:{enable:false},allowLocalhostAsSecureOrigin:true});
      if(OneSignal.login) await OneSignal.login(u.numero);
      syncNotifButton(OneSignal.Notifications?.permission===true);
    }catch(e){console.warn('[Pokemon OneSignal]',e)}
  });
}
async function requestNotifications(){
  const u=session();if(!u.numero){toast('Entre na sua conta primeiro.','err');return}
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  window.OneSignalDeferred.push(async OneSignal=>{
    try{
      if(OneSignal.login)await OneSignal.login(u.numero);
      if(OneSignal.Notifications?.requestPermission)await OneSignal.Notifications.requestPermission();
      const granted=OneSignal.Notifications?.permission===true;
      await api('/api/pokemon-adventure/notifications',{method:'POST',body:{enabled:granted}});
      syncNotifButton(granted);toast(granted?'Avisos Pokémon ativados.':'Permissão de notificação não foi concedida.',granted?'ok':'err');
    }catch(e){toast(e.message,'err')}
  });
}
function syncNotifButton(on=$('#pkNotifBtn')?.classList.contains('push-enabled')){
  const b=$('#pkNotifBtn');if(!b)return;
  b.classList.toggle('active',!!on);
  b.classList.toggle('push-enabled',!!on);
  const label=b.querySelector('span');if(label)label.textContent='Notificações';
  let badge=$('#pkNotifBadge');
  if(!badge){badge=document.createElement('b');badge.id='pkNotifBadge';badge.className='pk-notif-badge';b.appendChild(badge)}
  badge.textContent=state.unread>99?'99+':String(state.unread||0);
  badge.hidden=!state.unread;
}


function notificationIcon(type){
  if(String(type).includes('auction'))return '🔨';
  if(String(type).includes('trade'))return '🔄';
  if(String(type).includes('arena'))return '⚔️';
  if(String(type).includes('rank'))return '🏆';
  if(String(type).includes('boss'))return '👹';
  if(String(type).includes('farm'))return '🌱';
  if(String(type).includes('box'))return '📦';
  if(String(type).includes('energy'))return '⚡';
  if(String(type).includes('recover'))return '💚';
  if(String(type).includes('purchase'))return '✅';
  return '🔔';
}
function ago(iso){const ms=Math.max(0,Date.now()-Date.parse(iso||0)),m=Math.floor(ms/60000);if(m<1)return'agora';if(m<60)return`${m} min`;const h=Math.floor(m/60);if(h<24)return`${h}h`;return`${Math.floor(h/24)}d`}
function notificationsHTML(){
  const rows=state.notifications||[];
  return `<div class="pk-modal-top"><div><div class="pk-eyebrow">🔔 CENTRAL POKÉMON</div><h2 style="margin:8px 0 0">Notificações</h2></div><button class="pk-modal-close" data-action="close">✕</button></div>
  <div class="pk-notif-toolbar"><button class="pk-secondary" data-action="notif-enable">Ativar push no celular</button>${state.unread?'<button class="pk-ghost" data-action="notif-read-all">Marcar tudo como lido</button>':''}</div>
  <div class="pk-notif-list">${rows.length?rows.map(n=>`<button class="pk-notif-item ${n.read?'':'unread'}" data-action="notif-open" data-id="${esc(n.id)}" data-url="${esc(n.url||'')}"><span class="pk-notif-icon">${notificationIcon(n.type)}</span><span><b>${esc(n.title)}</b><small>${esc(n.message)}</small><em>${esc(ago(n.createdAt))}</em></span></button>`).join(''):'<div class="pk-empty"><b>Nenhuma notificação ainda</b>Bosses, Arena, ranking, baús, trocas e leilões aparecerão aqui.</div>'}</div>`
}
async function loadNotifications(silent=true){
  try{
    const d=await api('/api/pokemon-adventure/notifications/inbox?limit=60');
    const rows=d.rows||[];state.unread=Math.max(0,Number(d.unread||0)-rows.filter(n=>pendingReads.has(String(n.id))&&!n.read).length);
    state.notifications=rows.map(n=>pendingReads.has(String(n.id))?{...n,read:true}:n);syncNotifButton(d.pushEnabled!==false);
    return d;
  }catch(e){if(!silent)toast(e.message,'err');return null}
}
async function openNotifications(){
  openModal(notificationsHTML());
  const revision=modalVersion;
  const data=await loadNotifications(true);
  if(revision!==modalVersion||!$('#pkModal').classList.contains('open'))return;
  if(data)updateModal(notificationsHTML());
  else toast('Não foi possível atualizar as notificações.','err');
}
function scrollActivePanel(){
  requestAnimationFrame(()=>{
    const panel=$('.pk-panel.active');
    panel?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  });
}
function scrollToCapture(){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(state.tab!=='world'||$('#pkCinematic').classList.contains('open'))return;
    const target=$('#pkCaptureControls')||$('.pk-panel.active');if(!target)return;
    target.focus({preventScroll:true});
    const offset=($('.pk-topnav')?.getBoundingClientRect().height||0)+16;
    window.scrollTo({top:Math.max(0,window.scrollY+target.getBoundingClientRect().top-offset),behavior:'auto'});
  }));
}
function returnToCapture(){
  state.tab='world';startBossLive(false);startHallLive(false);
  try{sessionStorage.setItem('pk_last_tab','world');const u=new URL(location.href);u.searchParams.set('tab','world');history.replaceState(null,'',u)}catch(_){}
  render();scrollToCapture();
}
async function switchTab(tab,scroll=true){
  if(!TAB_IDS.includes(tab))return;
  state.tab=tab;
  closeModal();
  try{sessionStorage.setItem('pk_last_tab',tab);const u=new URL(location.href);u.searchParams.set('tab',tab);u.searchParams.delete('trade');u.searchParams.delete('auction');history.replaceState(null,'',u)}catch(_){}
  startBossLive(tab==='boss');startHallLive(tab==='hall');
  render();
  if(scroll)scrollActivePanel();
  if(tab==='market'&&!state.market)await loadMarket(false);
  if(tab==='boss')await loadBoss(false);
  if(tab==='hall')await loadHall(false);
  if(tab==='ranking')await loadRanking(false);
  if(state.profile&&['farm','collection','season','training'].includes(tab)){try{const d=await api('/api/pokemon-adventure/profile');state.profile=d.profile;if(state.tab===tab)render()}catch(e){toast(e.message,'err')}}
}
document.addEventListener('pk:navigate',e=>{switchTab(e.detail?.tab,true).catch(e=>toast(e.message||'Não foi possível abrir esta área.','err'))});
document.addEventListener('pk:ready',()=>{syncSound();syncMusic();document.dispatchEvent(new CustomEvent('pk:tabchange',{detail:{tab:state.tab}}))});
async function shareAuction(a){
  const url=a?.shareUrl||`https://fabibot.com.br/pokemon-auction.html?a=${encodeURIComponent(a?.id||'')}`;
  const poke=a?.pokemon?.name||a?.species?.name||'Pokémon';
  const text=`🔨 ${poke} está em leilão no Fabi Pokémon Adventure!`;
  try{
    if(navigator.share)await navigator.share({title:`Leilão Pokémon · ${poke}`,text,url});
    else{await navigator.clipboard.writeText(url);toast('Link do leilão copiado!')}
  }catch(e){if(e?.name!=='AbortError')toast('Não foi possível compartilhar.','err')}
}
let playerSession={};
try{playerSession=JSON.parse(localStorage.getItem('pk_player_session')||'{}')}catch(_){}
function savePlayerSession(d){playerSession={token:d.token,guest:d.guest,account:session().numero};localStorage.setItem('pk_player_session',JSON.stringify(playerSession));if(d.guest)localStorage.setItem('pk_guest_token',d.token);}
function avatarUrl(value){
  const v=String(value||'').trim();
  if(!v||v==='/flogo.jpg'||v==='flogo.jpg')return '/flogo.jpg';
  if(/^data:image\/(jpeg|png|webp);base64,/i.test(v))return v;
  if(/^(javascript|data|blob):/i.test(v))return '/flogo.jpg';
  if(v.startsWith('//'))return 'https:'+v;
  if(/^https?:\/\//i.test(v)){
    const u=new URL(v);
    if(/^\/uploads\//i.test(u.pathname)&&['fabibot.com.br','www.fabibot.com.br','fabibot.vercel.app'].includes(u.hostname))return proxyUrl(BACKEND+u.pathname+u.search);
    return u.protocol==='http:'?proxyUrl(v):v;
  }
  const clean=v.replace(/^\.\//,'').replace(/^\//,'');
  if(/^(uploads|perfil|perfis|avatars?|fotos?|imagens)\//i.test(clean))return proxyUrl(BACKEND+'/'+clean);
  return '/'+clean;
}
function playerAvatar(value,name='Treinador'){return `<img class="pk-player-avatar" src="${esc(avatarUrl(value))}" alt="Foto de ${esc(name)}" width="44" height="44" data-fallback="/flogo.jpg" loading="lazy">`}
function registerCTA(){return `<aside class="pk-join-note"><span>💬</span><div><b>Sua aventura também pode continuar no WhatsApp.</b><p>Crie uma conta Fabi para participar dos Pokémon Drops nos grupos e acessar trocas. Ao entrar em uma conta sem coleção, levamos seu progresso de convidado com você.</p><a href="/login.html?redirect=%2Fpokemon#registration" class="pk-link-btn pk-ghost">Criar minha conta</a> <a href="/login.html?redirect=%2Fpokemon" class="pk-link-btn pk-ghost">Já tenho conta</a><small>Enquanto for convidado, conserve os dados deste navegador para voltar ao jogo.</small></div></aside>`}
function renderLogin(){
 $('#pkApp').innerHTML=`<section class="pk-hero pk-onboarding"><div class="pk-eyebrow">SEU PRÓXIMO PARCEIRO ESTÁ ESPERANDO</div><h1 class="pk-title">Uma aventura.<br><span>Do seu jeito.</span></h1><p class="pk-subtitle">Explore, capture e construa sua coleção. Comece agora como convidado.</p><form id="pkGuestForm" class="pk-identity-form"><label>Nome do treinador<input id="pkGuestName" required minlength="2" maxlength="32" autocomplete="nickname" placeholder="Como quer ser chamado?"></label><label>Sua foto <small>opcional · JPG, PNG ou WebP</small><input id="pkGuestPhoto" type="file" accept="image/jpeg,image/png,image/webp"></label><button class="pk-primary" type="submit">Começar minha aventura →</button><p id="pkGuestError" role="alert"></p></form>${registerCTA()}<a href="/pokemon-guia.html">Conhecer o jogo antes de começar</a></section>`;
 $('#pkGuestForm').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const photo=await preparePhoto($('#pkGuestPhoto').files[0]);const d=await api('/api/pokemon-adventure/session',{method:'POST',body:{guest:true,name:$('#pkGuestName').value.trim()}});savePlayerSession(d);state.profile=d.profile;if(photo){try{const updated=await api('/api/pokemon-adventure/identity',{method:'POST',body:{name:$('#pkGuestName').value.trim(),avatar:photo}});state.profile=updated.profile}catch(err){toast('Convidado criado. Você pode tentar enviar a foto novamente em Editar perfil.','err')}}await boot();}catch(err){$('#pkGuestError').textContent=err.message;b.disabled=false;}});
}
function renderError(e){$('#pkApp').innerHTML=`<section class="pk-card"><h2>Vamos retomar sua aventura</h2><p>${esc(e.message)}</p><div class="pk-actions"><button class="pk-primary" data-action="reload">Tentar novamente</button><a class="pk-ghost pk-link-btn" href="/login.html?redirect=%2Fpokemon">Entrar na conta</a></div></section>`;}
async function preparePhoto(file){if(!file)return null;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Escolha JPG, PNG ou WebP de até 5 MB.');const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Não foi possível abrir essa foto. Escolha outra imagem.');});try{const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d'),size=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,256,256);return c.toDataURL('image/jpeg',.85);}finally{bitmap.close();}}
function editIdentity(){const x=state.profile.identity||{};openModal(`<div class="pk-modal-top"><h2>Seu cartão de treinador</h2><button class="pk-modal-close" data-action="close" aria-label="Fechar">✕</button></div><form id="pkIdentityForm" class="pk-identity-form">${playerAvatar(x.avatar,x.name)}<label>Nome público<input id="pkIdentityName" required minlength="2" maxlength="32" value="${esc(x.name||state.profile.userName)}"></label><label>Alterar foto<input id="pkIdentityPhoto" type="file" accept="image/jpeg,image/png,image/webp"></label><p>Seu nome e sua foto aparecem no perfil e nos rankings.${x.guest?'':' A foto também será atualizada na sua conta Fabi.'}</p><button type="submit" class="pk-primary">Salvar perfil</button><p id="pkIdentityError" role="alert"></p></form>`);bindFallbacks();$('#pkIdentityForm').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const avatar=await preparePhoto($('#pkIdentityPhoto').files[0]);const d=await api('/api/pokemon-adventure/identity',{method:'POST',body:{name:$('#pkIdentityName').value.trim(),avatar}});state.profile=d.profile;if(!d.profile.identity?.guest){for(const key of ['fabi_session','neconecta_user_session']){try{const cached=JSON.parse(localStorage.getItem(key)||'null');if(cached){cached.avatar=avatarUrl(d.profile.identity.avatar);localStorage.setItem(key,JSON.stringify(cached));}}catch(_){}}}state.ranking=[];state.hall=null;closeModal();render();toast('Perfil atualizado!');}catch(err){$('#pkIdentityError').textContent=err.message;b.disabled=false;}});}
function welcomeHTML(p){const w=p.welcomeJourney;if(!w||w.completed)return '';return `<section class="pk-welcome"><div class="pk-card-head"><div><div class="pk-eyebrow">BOAS-VINDAS · UMA ÚNICA JORNADA</div><h2>Sete dias. Um novo amigo.</h2><p>Volte em 7 dias diferentes. Se faltar, seu progresso continua. No dia 7, Eevee entra para a equipe.</p></div><strong>${w.claimed}/7</strong></div><ol class="pk-welcome-days">${w.days.map(d=>`<li class="${d.claimed?'done':d.day===w.claimed+1?'next':''}"><small>DIA ${d.day}</small><span aria-hidden="true">${d.claimed?'✓':d.day===7?'🦊':'🎁'}</span><b>${esc(d.label)}</b></li>`).join('')}</ol><div class="pk-actions"><button class="pk-primary" data-action="welcome-claim" ${w.canClaim?'':'disabled'}>${w.canClaim?'Receber presente de hoje':'Recebido! Volte amanhã'}</button><small>Virada do dia: horário de Manaus.</small></div></section>`}

async function boot(){
  const u=session();
  const user=$('#pkUser');
  if(user)user.innerHTML=u.numero
    ?`<span class="pk-dot"></span><strong>${esc(u.nome)}</strong><span>· conta ${esc(u.numero.slice(-4).padStart(4,'•'))}</span>`
    :'<span class="pk-dot"></span><strong>Visitante</strong>';

  // O catálogo é 100% estático e vem da própria Vercel.
  try{
    await loadLocalCatalog();
  }catch(e){
    e.message='Catálogo Pokémon: '+(e.message||'não foi possível carregar /assets/pokemons.json');
    renderError(e);
    return;
  }

  if(!u.numero&&!playerSession.token){renderLogin();return}
  if(u.numero)initOneSignal();

  // Health é somente diagnóstico: nunca mais bloqueia a abertura do jogo.
  api('/api/pokemon-adventure/health')
    .then(h=>console.log('[Pokémon Adventure][health]',h))
    .catch(e=>console.warn('[Pokémon Adventure][health]',e.message));

  try{
    if(u.numero&&(!playerSession.token||playerSession.guest||playerSession.account!==u.numero)){const d=await api('/api/pokemon-adventure/session',{method:'POST',body:{credential:u.credential,guestToken:localStorage.getItem('pk_guest_token')}});savePlayerSession(d);if(d.migration==='existing-account')toast('Sua conta já tem uma coleção. Mantivemos o progresso dela.');if(d.migration==='transferred')toast('Sua aventura de convidado agora está na sua conta!');}
    const d=await api('/api/pokemon-adventure/profile');
    state.profile=d.profile;
    const qs=new URLSearchParams(location.search),tradeSlug=qs.get('trade'),auctionId=qs.get('auction'),tab=qs.get('tab'),legacy=qs.get('legacy');
    if(tab&&['world','collection','farm','missions','arena','boss','season','ranking','hall','market','shop','achievements','drops'].includes(tab))state.tab=tab;
    if(state.tab==='hall'&&['all','collection','pokedex','golds','strongest','achievements','arena','boss','finalHits'].includes(legacy||''))state.hallFilter=legacy;
    if(!tab&&!tradeSlug&&!auctionId)state.tab='world';
    if(state.tab==='market'&&!tradeSlug&&!auctionId)await loadMarket(true);
    if(state.tab==='boss')await loadBoss(true);
    if(state.tab==='hall')await loadHall(true);
    if(state.tab==='ranking')await loadRanking(true);
    if(tradeSlug){state.tab='market';await loadMarket(true);await loadTradeTargetBySlug(tradeSlug);}
    if(auctionId){state.tab='market';state.focusAuction=auctionId;await loadMarket(true);}
    render();
    if(qs.get('editProfile')==='1')editIdentity();
    startClock();
    clearInterval(state.farmTimer);state.farmTimer=setInterval(async()=>{if(document.hidden||state.busy||state.tab!=='farm'||$('#pkModal').getAttribute('aria-hidden')==='false')return;try{const d=await api('/api/pokemon-adventure/profile');if(state.tab==='farm'&&!state.busy){state.profile=d.profile;render()}}catch(_){}},60000);
    startLiveRanking();
    startBossLive(state.tab==='boss');
    startHallLive(state.tab==='hall');
    await loadNotifications(true).catch(e=>console.warn('[Pokémon] Avisos indisponíveis:',e.message));
    await loadBoss(true).catch(e=>console.warn('[Pokémon] Boss indisponível:',e.message));
    clearInterval(state.notifTimer);state.notifTimer=setInterval(()=>loadNotifications(true),30000);
    if(tradeSlug||auctionId||tab)setTimeout(scrollActivePanel,120);
  }catch(e){
    e.message='Perfil Pokémon: '+(e.message||'falha ao carregar');
    renderError(e);
  }
}
function render(){
  const p=state.profile;if(!p)return;
  const a=$('#pkApp');
  const ident=p.identity||{};$('#pkUser').innerHTML=`<button class="pk-identity-button" data-action="edit-identity">${playerAvatar(ident.avatar,ident.name)}<span><b>${esc(ident.name||p.userName)}</b><small>${ident.guest?'Convidado · ':''}Editar perfil</small></span></button>`;
  if(ident.slug)localStorage.setItem('pk_own_slug',ident.slug);
  document.dispatchEvent(new CustomEvent('pk:tabchange',{detail:{tab:state.tab}}));
  syncBossBeacon();
  if(!p.collection?.length){a.innerHTML=goldSummaryHTML(p)+starterHTML(p);bindFallbacks();return}
  const need=xpNeed(p.trainer.level),xpPct=Math.min(100,(p.trainer.xp/need)*100);
  const panels={training:trainingHTML,drops:dropsHTML,world:worldHTML,collection:collectionHTML,farm:farmHTML,missions:missionsHTML,arena:arenaHTML,boss:bossHTML,season:seasonHTML,ranking:rankingHTML,hall:hallHTML,market:marketHTML,shop:shopHTML,achievements:achievementsHTML};
  const content=(panels[state.tab]||worldHTML)(p);
  a.innerHTML=`${state.tab==='world'?goldSummaryHTML(p)+heroHTML(p,xpPct)+welcomeHTML(p)+(p.identity?.guest?registerCTA():''):''}${['drops','shop'].includes(state.tab)?'':resourcesHTML(p)}${state.tab==='world'?quickHTML(p):''}<div class="pk-panel active" id="pkActivePanel" data-panel="${state.tab}">${content}</div>`;
  bindFallbacks();
  // V28: mede a área de CONTEÚDO do iframe, não documentElement.scrollHeight.
  // O último inclui o próprio viewport do iframe, provocando crescimento +24px sem fim.
  if(state.tab==='drops'){
    const iframe=$('#pkApp .pk-drop-frame');
    iframe?.addEventListener('load',()=>{
      try{
        const inner=iframe.contentDocument;
        const content=inner.querySelector('.wrap');
        if(!content)return;
        let queued=false;
        const resize=()=>{
          if(!iframe.isConnected){observer?.disconnect();return}
          const natural=Math.ceil(content.getBoundingClientRect().height);
          const height=Math.max(360,Math.min(2200,natural+12));
          const current=parseFloat(iframe.style.height)||iframe.getBoundingClientRect().height;
          if(Math.abs(current-height)>3)iframe.style.height=height+'px';
        };
        const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;resize()})};
        const observer=window.ResizeObserver?new ResizeObserver(schedule):null;
        observer?.observe(content);
        resize();
      }catch(_){/* Sem acesso ao frame, a página continua navegável por link direto. */}
    },{once:true});
  }
  if(state.tab==='world'&&state.groupHighlights===null&&!state.groupHighlightsLoading)loadGroupHighlights();
  if(state.busy)setBusy(true);
}
function getGlobalGolds(p){const value=p?.goldSummary?.globalGolds;if(value===null||value===undefined)return 0;const amount=Number(value);return Number.isFinite(amount)?Math.max(0,amount):0}
function goldSummaryHTML(p){const g=p.goldSummary||{},rank=g.globalRank?`#${fmt(g.globalRank)}`:'—',top=g.isGlobalTop3?'<b>🏆 Você está no Top 3 global!</b>':'<span>Continue jogando para subir no ranking global.</span>';return `<section class="pk-card" style="margin:0 0 14px;border-color:rgba(255,206,86,.42);background:linear-gradient(135deg,rgba(255,206,86,.12),rgba(91,68,170,.12))" aria-label="Resumo global de Golds"><div class="pk-card-head"><div><div class="pk-eyebrow">✨ POKÉGOLDS · VISÃO GERAL</div><h2 style="margin:5px 0">${fmt(getGlobalGolds(p))} Golds globais</h2><p style="margin:4px 0;color:var(--muted)">${top}</p></div><div class="pk-icon">🏆</div></div><div class="pk-profile-line"><span class="pk-pill">Grupo atual: ${fmt(g.groupGolds||0)} Golds</span><span class="pk-pill">${fmt(g.groupsCount||0)} grupo(s) somados</span><span class="pk-pill">Ranking global: ${rank}</span></div><small style="display:block;margin-top:10px;color:var(--muted)">Seu saldo global soma suas carteiras existentes sem apagar nem duplicar os Golds por grupo.</small></section>`}
function groupHighlightsHTML(){
  const d=state.groupHighlights;
  if(d===null)return '<section class="pk-card pk-group-rank-card"><div class="pk-card-head"><div><div class="pk-eyebrow">◉ RANKING DOS GRUPOS</div><h3>Carregando os destaques de hoje…</h3></div><div class="pk-icon">🏆</div></div></section>';
  const rows=[['maisAtivo','🔥','MAIS ATIVO DO DIA','Atividade'],['maisRico','💎','MAIS RICO DO DIA','Golds']].map(([key,icon,label,kind])=>({group:d?.[key],icon,label,kind})).filter(x=>x.group);
  if(!rows.length)return '';
  return `<section class="pk-card pk-group-rank-card"><div class="pk-card-head"><div><div class="pk-eyebrow">◉ RANKING DOS GRUPOS</div><h3>🏆 Destaques do dia</h3><p>Os grupos que estão movimentando a comunidade Fabi.</p></div><div class="pk-icon">🏆</div></div><div class="pk-group-rank-grid">${rows.map(({group,icon,label,kind})=>{const stats=group.stats||{},value=kind==='Atividade'?`${fmt(stats.atividade)} interações`:`${fmt(stats.totalGolds)} Golds`;return `<article class="pk-group-rank-item"><div class="pk-group-rank-label">${icon} ${label}</div><strong>${esc(group.nome||'Grupo em destaque')}</strong><span>${value} · ${fmt(group.participantes||stats.membrosAtivos||stats.membros||0)} membros</span>${group.link?`<a class="pk-ghost pk-link-btn" href="${esc(group.link)}" target="_blank" rel="noopener">Entrar no grupo ↗</a>`:''}</article>`}).join('')}</div><small class="pk-group-rank-foot">Destaque válido por ${timeLeft(d.expiraEm)} · atualizado automaticamente após o fechamento diário.</small></section>`;
}
async function loadGroupHighlights(){
  if(state.groupHighlightsLoading)return;
  state.groupHighlightsLoading=true;
  try{const data=await api('/api/grupos/destaques');state.groupHighlights=data.destaques||{};}
  catch(_){state.groupHighlights={};}
  finally{state.groupHighlightsLoading=false;if(state.tab==='world')render();}
}

function starterHTML(p){const starters=[{id:1,name:'Bulbasaur',type:'Planta / Veneno'},{id:4,name:'Charmander',type:'Fogo'},{id:7,name:'Squirtle',type:'Água'},{id:25,name:'Pikachu',type:'Elétrico'}];return `<section class="pk-hero"><div class="pk-eyebrow">◉ POKÉMON ADVENTURE</div><h1 class="pk-title">Escolha quem vai iniciar <span>sua história.</span></h1><p class="pk-subtitle">Seu primeiro parceiro começa no nível 5. A partir daqui, sua coleção cresce com exploração, treino, missões, baús gratuitos e Arena.</p><div class="pk-starters">${starters.map(x=>`<button class="pk-starter" data-action="starter" data-id="${x.id}"><img src="${imageUrl(x)}" data-fallback="/flogo.jpg" alt="${x.name}"><strong>${x.name}</strong><span>${x.type}</span></button>`).join('')}</div><div class="pk-card" style="margin-top:14px"><div class="pk-card-head"><div><h3>Progressão separada dos Golds</h3><p>Baús aleatórios continuam gratuitos/ganhos jogando. Os pacotes comunitários PIX têm espécies fixas mostradas antes do pagamento, e não alteram chances de captura, CP ou ranking.</p></div><div class="pk-icon">${gameIcon('compass')}</div></div></div></section>`}
function heroHTML(p,xpPct){const c=p.champion;return `<section class="pk-hero"><div class="pk-hero-grid"><div><div class="pk-eyebrow">◉ FABI POKÉMON ADVENTURE</div><h1 class="pk-title">Explore. Capture. <span>Evolua.</span></h1><p class="pk-subtitle">Cada região consome energia, os grupos podem receber Pokémon Drops e seu perfil público mostra as maiores conquistas da jornada.</p><div class="pk-profile-line"><span class="pk-pill">Nível ${p.trainer.level} · ${esc(p.trainer.title)}</span><span class="pk-pill">${p.league?.icon||'🏆'} ${esc(p.league?.label||'Liga')} · ${fmt(p.trainer.arenaRating)}</span><span class="pk-pill">🏁 ${esc(p.season?.id||'Temporada')} · ${fmt(p.season?.points||0)} pts</span><span class="pk-pill">📚 ${fmt(p.stats.uniquePokemon)} espécies</span><span class="pk-pill">⭐ Score ${fmt(p.stats.score)}</span><span class="pk-pill">🔥 ${fmt(p.trainer.streak)}d</span></div><div class="pk-actions" style="margin-top:12px"><a class="pk-ghost pk-link-btn" href="${esc(p.social?.profileUrl||'#')}" target="_blank" rel="noopener">${gameIcon('profile')} Perfil público</a><a class="pk-ghost pk-link-btn" href="/pokemon.html?tab=drops" data-action="tab" data-tab="drops">${gameIcon('gift')} Caixas & Drops</a></div><div class="pk-xp"><span style="width:${xpPct}%"></span></div></div>${c?championHTML(c):'<div class="pk-champion"><div class="pk-champion-copy"><small>Parceiro principal</small><h3>Nenhum selecionado</h3><p>Abra sua coleção e escolha um Pokémon.</p></div></div>'}</div></section>`}
function championHTML(c){return `<div class="pk-champion"><img src="${imageUrl(c.species)}" data-fallback="${esc(fallback(c.species))}" alt="${esc(c.name)}"><div class="pk-champion-copy"><small>⭐ Parceiro principal</small><h3>${c.shiny?'✨ ':''}${esc(c.name)}</h3><p>Lv.${c.level} · CP ${fmt(c.cp)}<br>${esc(rarityLabel(c.rarity))} · ${esc(typesLabel(c.types))}</p><div class="pk-actions"><button class="pk-ghost" data-action="openmon" data-uid="${esc(c.uid)}">Detalhes</button></div></div></div>`}
function resourcesHTML(p){const r=p.resources;return `<section class="pk-resources"><div class="pk-resource pk-energy"><small>${gameIcon('energy')} Energia</small><strong>${r.energy}/${r.maxEnergy}</strong></div><div class="pk-resource"><small>${gameIcon('ball-poke')} Poké Ball</small><strong>${fmt(r.pokeballs)}</strong></div><div class="pk-resource"><small>${gameIcon('ball-great')} Great Ball</small><strong>${fmt(r.greatballs)}</strong></div><div class="pk-resource"><small>${gameIcon('ball-ultra')} Ultra Ball</small><strong>${fmt(r.ultraballs)}</strong></div><button class="pk-resource pk-resource-btn" data-action="tab" data-tab="shop"><small>${gameIcon('stardust')} Golds</small><strong>${fmt(getGlobalGolds(p))}</strong><em>usar</em></button><div class="pk-resource"><small>${gameIcon('ticket')} Tickets</small><strong>${fmt(r.trainingTickets)}</strong></div></section>`}
function quickHTML(p){return `<section class="pk-quick" aria-label="Ações rápidas">
 <button data-action="quick-hunt"><span aria-hidden="true">${gameIcon('compass')}</span><span><b>Nova aventura</b><small>Explorar uma região · energia 1</small></span><span aria-hidden="true">↗</span></button>
 <button data-action="tab" data-tab="training"><span aria-hidden="true">${gameIcon('training')}</span><span><b>Centro de Treino</b><small>Escolha seu Pokémon e evolua seus atributos</small></span><span aria-hidden="true">↗</span></button>
 </section>`}

function worldHTML(p){return `${groupHighlightsHTML()}<div class="pk-grid"><section class="pk-card pk-col-8"><div class="pk-card-head"><div><h3>${gameIcon('map')} Mapa de Exploração</h3><p>Escolha uma região. Quanto maior o custo, maior o bônus potencial de raridade.</p></div><div class="pk-icon">${gameIcon('compass')}</div></div>${worldEventHTML(p)}${radarHTML(p)}${p.activeEncounter?encounterHTML(p.activeEncounter):biomesHTML(p)}</section><aside class="pk-card pk-col-4"><div class="pk-card-head"><div><h3>${gameIcon('gift')} Central de Baús</h3><p>Todos são gratuitos e recarregam com o tempo.</p></div><div class="pk-icon">${gameIcon('chest-supply')}</div></div><div class="pk-chests">${chestHTML(p,'supply',gameIcon('chest-supply'),'Baú de Suprimentos',p.boxCooldowns.supplyReadyAt,'4h','Itens garantidos · 12% Pokémon')}${chestHTML(p,'expedition',gameIcon('chest-expedition'),'Baú de Expedição',p.boxCooldowns.expeditionReadyAt,'8h','Pokémon garantido · até Épico')}${chestHTML(p,'daily',gameIcon('chest-daily'),'Baú Diário',p.boxCooldowns.dailyReadyAt,'24h','Pokémon garantido · pode vir Lendário/Mítico')}</div><div class="pk-actions"><button class="pk-ghost" data-action="notif">${gameIcon('bell')} Avisar quando ficar pronto</button></div></aside></div>`}
function worldEventHTML(p){const e=p.worldEvent||{};return `<div class="pk-world-event"><i class="fa-solid fa-bolt"></i><div><b>${esc(e.title||'Evento do mundo')}</b><span>${esc(e.description||'Um evento especial está acontecendo hoje.')}</span></div></div>`}
function radarHTML(p){const r=p.radar||{charge:0,max:5};const pc=Math.min(100,(r.charge/r.max)*100);return `<div class="pk-radar"><div class="pk-radar-top"><b>${gameIcon('radar')} Radar de Exploração</b><span>${r.charge}/${r.max}</span></div><div class="pk-radar-bar"><span style="width:${pc}%"></span></div><div style="color:var(--muted);font-size:.66rem;margin-top:7px">Ao completar o Radar, a próxima aventura recebe promoção de raridade e chance Shiny melhorada.</div></div>`}
function biomesHTML(p){return `<div class="pk-biomes">${Object.entries(p.biomes||{}).map(([id,b])=>`<article class="pk-biome-card"><div class="pk-biome-top"><strong>${b.icon} ${esc(b.label)}</strong><em>⚡ ${b.energyCost||1}</em></div><span>${esc(b.desc||'Região de exploração.')}</span>${b.rareBoost?`<small>+${Math.round(b.rareBoost*100)}% bônus de promoção</small>`:''}<button class="pk-biome-go" data-action="hunt-biome" data-biome="${id}" ${Number(p.resources.energy||0)<Number(b.energyCost||1)?'disabled':''}>${Number(p.resources.energy||0)<Number(b.energyCost||1)?'Energia insuficiente':'Explorar agora'}</button></article>`).join('')}</div>`}
function encounterHTML(e){
  const s=e.species||{},rarity=String(s.rarity||'common'),needsBattle=['legendary','mythical'].includes(rarity),weakened=e.weakened===true;
  return `<div class="pk-encounter">
    <div class="pk-rarity">${e.shiny?'✨ SHINY · ':''}${rarityIcon(rarity)} ${esc(rarityLabel(rarity))}</div>
    <img src="${imageUrl(s)}" data-fallback="${esc(fallback(s))}" alt="${esc(s.name)}">
    <h2>${esc(s.name)}</h2>
    <div style="color:var(--muted);font-size:.74rem">${esc(typesLabel(s.types))} · ${esc(pct((e.captureChances||{}).poke||0))} com Poké Ball</div>
    ${e.radarBoosted?'<div class="pk-pill" style="margin:10px auto 0;width:max-content">📡 Radar ativado</div>':''}
    <div id="pkCaptureControls" tabindex="-1" aria-label="Tentativa de captura">
    ${weakened?`<div class="pk-weakened">${gameIcon('swords')} Enfraquecido · +18% de chance de captura</div>`:needsBattle?'<div class="pk-wild-warning">🔥 Lendário/Mítico: vença uma batalha antes de tentar capturar.</div>':`<div class="pk-wild-hint">${gameIcon('swords')} Batalhar é opcional, mas enfraquecer aumenta a captura em +18%.</div>`}
    <div class="pk-actions" style="justify-content:center;margin:12px 0">
      ${!weakened?`<button class="pk-secondary" data-action="wild-battle">${gameIcon('swords')} Batalhar para enfraquecer</button>`:''}
    </div>
    <div class="pk-ball-grid">
      ${[['poke',gameIcon('ball-poke'),'Poké Ball'],['great',gameIcon('ball-great'),'Great Ball'],['ultra',gameIcon('ball-ultra'),'Ultra Ball']].map(([k,ic,n])=>`<button class="pk-ball" data-action="capture" data-ball="${k}" ${(needsBattle&&!weakened)?'disabled':''}><strong>${ic} ${n}</strong><span>${pct(Math.min(.98,Number(e.captureChances?.[k]||0)+(weakened?.18:0)))}</span></button>`).join('')}
    </div>
    <div style="margin-top:10px;color:var(--muted);font-size:.66rem">Tentativas: ${e.attempts||0}/${e.maxAttempts||3} · encontro expira em 10 min</div>
    </div>
  </div>`
}
function chestHTML(p,type,icon,name,readyAt,cooldown,note){const ready=Date.parse(readyAt)<=Date.now();let odds='';if(type==='daily')odds='<span>55% Incomum</span><span>32% Raro</span><span>8% Épico</span><span>4% Lendário</span><span>1% Mítico</span>';else if(type==='expedition')odds='<span>32% Comum</span><span>40% Incomum</span><span>25% Raro</span><span>3% Épico</span>';return `<div class="pk-chest ${ready?'ready':''}"><div class="pk-chest-row"><div class="pk-chest-icon">${icon}</div><div class="pk-chest-copy"><b>${name}</b><span>${esc(note)} · recarga ${cooldown}</span><span class="pk-chest-time" data-ready-at="${esc(readyAt)}">${ready?'PRONTO':timeLeft(readyAt)}</span></div></div>${odds?`<div class="pk-odds">${odds}</div>`:''}<div class="pk-actions"><button class="${ready?'pk-primary':'pk-ghost'}" data-action="box" data-box="${type}" ${ready?'':'disabled'}>${ready?'Abrir agora':'Recarregando'}</button></div></div>`}
function collectionHTML(p){let list=p.collection||[];const q=state.query.trim().toLowerCase();if(q)list=list.filter(x=>`${x.name} ${x.number} ${(x.types||[]).join(' ')}`.toLowerCase().includes(q));if(state.rarity!=='all')list=list.filter(x=>x.rarity===state.rarity);list=list.slice().sort((a,b)=>b.cp-a.cp);return `<div class="pk-v36-feature pk-v36-pokedex"><div class="pk-v36-feature-copy"><span>ARQUIVO DO TREINADOR</span><h2>Sua Pokédex</h2><p>Descubra, colecione e evolua sua equipe.</p></div><img src="/assets/v36-pokedex-art.svg" alt="" loading="lazy"></div><div class="pk-training-banner"><div><b>Quer deixar seus Pokémon mais fortes?</b><span>O Centro de Treino agora tem escolha rápida de Pokémon, atributo e tipo de treino.</span></div><button class="pk-primary" data-action="tab" data-tab="training">${gameIcon('training')} Treinar equipe</button></div><section class="pk-card"><div class="pk-card-head"><div><h3>📚 Sua Pokédex</h3><p>${p.stats.uniquePokemon} espécies · ${p.stats.totalPokemon} Pokémon individuais</p></div><div class="pk-icon">📚</div></div><div class="pk-search-row"><input class="pk-search" data-field="query" value="${esc(state.query)}" placeholder="Buscar por nome, número ou tipo"><select class="pk-select" data-field="rarity"><option value="all">Todas as raridades</option>${Object.keys(R_LABEL).map(k=>`<option value="${k}" ${state.rarity===k?'selected':''}>${R_LABEL[k]}</option>`).join('')}</select></div>${list.length?`<div class="pk-collection">${list.map(x=>monCard(x,p.championUid)).join('')}</div>`:'<div class="pk-empty"><b>Nenhum Pokémon encontrado</b>Altere os filtros ou faça novas aventuras.</div>'}</section>`}
function monCard(x,champ){
  const rec=x.recovery||{},recovering=rec.recovering===true;
  return `<button class="pk-mon ${recovering?'recovering':''}" data-action="openmon" data-uid="${esc(x.uid)}">
    ${x.shiny?'<span class="pk-shiny">✨ Shiny</span>':''}
    ${champ===x.uid?'<span class="pk-champ">⭐ Parceiro</span>':''}
    ${recovering?`<span class="pk-recovery-chip">💚 ${esc(timeLeft(rec.readyAt))}</span>`:''}
    <div class="pk-mon-img"><img src="${imageUrl(x.species)}" data-fallback="${esc(fallback(x.species))}" alt="${esc(x.name)}"></div>
    <div class="pk-mon-body"><strong>${rarityIcon(x.rarity)} ${esc(x.name)}</strong><div class="pk-mon-meta"><span>Lv.${x.level}</span><span>CP ${fmt(x.cp)}</span></div></div>
  </button>`
}
function farmTime(ms){if(ms<=0)return 'PRONTO';const m=Math.ceil(ms/60000);return m<60?`${m} min`:`${Math.ceil(m/60)}h`}
function farmHTML(p){const f=p.farm||{};const pantry=f.pantry||{};return `<div class="pk-grid"><section class="pk-card pk-col-8"><div class="pk-card-head"><div><h3>🌱 Fazenda Pokémon</h3><p>Use Golds para plantar. Colha berries e alimente seu parceiro para aumentar Laço e melhorar Treino Intensivo.</p></div><div class="pk-icon">🌱</div></div><div class="pk-actions"><button class="pk-primary" data-action="harvest-all" ${(f.plots||[]).some(x=>x.crop?.ready)?'':'disabled'}>Colher tudo que está pronto</button></div><div class="pk-pantry">${Object.entries(f.crops||{}).map(([k,c])=>`<span>${c.icon} ${c.label}: <b>${fmt(pantry[k]||0)}</b></span>`).join('')}</div><div class="pk-farm-grid">${(f.plots||[]).map(plot=>{if(plot.locked)return `<div class="pk-plot locked"><b>🔒 Canteiro ${plot.id}</b><span>Desbloqueie subindo seu nível.</span></div>`;if(plot.crop){return `<div class="pk-plot ${plot.crop.ready?'ready':''}"><b>${plot.crop.config.icon} ${plot.crop.config.label}</b><span>${plot.crop.ready?'Pronto para colher':`Pronto em ${farmTime(plot.crop.remainingMs)}`}</span><button class="${plot.crop.ready?'pk-primary':'pk-ghost'}" data-action="harvest" data-plot="${plot.id}" ${plot.crop.ready?'':'disabled'}>${plot.crop.ready?'Colher agora':'Crescendo…'}</button>${!plot.crop.ready?`<progress max="100" value="${Math.max(0,Math.min(100,100*(Date.now()-Date.parse(plot.crop.plantedAt))/(Date.parse(plot.crop.readyAt)-Date.parse(plot.crop.plantedAt))))}" aria-label="Crescimento da plantação"></progress><button class="pk-ghost" data-action="water" data-plot="${plot.id}" ${plot.crop.wateredAt?'disabled':''}>${plot.crop.wateredAt?'💧 Regada':'💧 Regar · cresce 15% mais rápido'}</button>`:''}</div>`}return `<div class="pk-plot"><b>▫️ Canteiro ${plot.id}</b><span>Escolha o que plantar</span><div class="pk-crop-buttons">${Object.entries(f.crops||{}).map(([k,c])=>`<button data-action="plant" data-plot="${plot.id}" data-crop="${k}" title="${c.label}">${c.icon}<small>${c.cost}✨</small></button>`).join('')}</div></div>`}).join('')}</div></section><aside class="pk-card pk-col-4"><div class="pk-card-head"><div><h3>✨ Para que serve o Golds?</h3><p>Agora ele é a moeda de progresso da jornada.</p></div><div class="pk-icon">✨</div></div><ul class="pk-help-list"><li>🌱 Plantar berries na Fazenda</li><li>🏋️ Treino Intensivo</li><li>🌟 Evoluir Pokémon</li><li>🔴 Comprar Balls e Tickets</li><li>🔬 Pesquisa com Pokémon garantido</li></ul><button class="pk-primary" data-action="tab" data-tab="shop">Abrir Loja de Golds</button></aside></div>`}
const TRAIN_FOCUS=[['balanced','Equilibrado','Treino distribuído'],['attack','Ataque','Força ofensiva'],['defense','Defesa','Resistência'],['hp','HP','Vida máxima'],['speed','Velocidade','Agilidade'],['specialAttack','Atq. especial','Poder de golpes especiais'],['specialDefense','Def. especial','Resistência especial']];
function trainingHTML(p){
 const list=(p.collection||[]).slice().sort((a,b)=>Number(b.cp||0)-Number(a.cp||0));
 const daily=p.daily||{},normal=Math.max(0,3-Number(daily.trainings||0)),intense=Math.max(0,2-Number(daily.intensiveTrainings||0));
 return `<section class="pk-card pk-training-center">
 <div class="pk-card-head"><div><div class="pk-eyebrow">${gameIcon('training')} SEU CENTRO DE TREINO</div><h2>Fortaleça sua equipe</h2><p>Escolha um Pokémon. Depois defina o atributo e confirme o treino. Todo o progresso é salvo na sua coleção.</p></div><div class="pk-icon">${gameIcon('training')}</div></div>
 <div class="pk-training-metrics"><span><b>${normal}</b> treinos normais restantes grátis</span><span><b>${fmt(p.resources?.trainingTickets||0)}</b> tickets disponíveis</span><span><b>${intense}</b> intensivos restantes</span><span><b>${fmt(getGlobalGolds(p))}</b> Golds</span></div>
 <div class="pk-training-tip"><b>Como funciona?</b><p>Normal: 3 vezes grátis por dia; depois usa um Ticket. Intensivo: custa 500 de Golds, até 2 vezes por dia, e aumenta mais os atributos. Tickets agora custam 6.300 de Golds na loja e têm limite de 2 compras por dia. Pokémon em recuperação precisam descansar antes.</p></div>
 <div class="pk-training-team">${list.map(mon=>{const recovering=mon.recovery?.recovering===true;return `<button type="button" class="pk-training-mon" data-action="train-guide" data-uid="${esc(mon.uid)}" ${recovering?'disabled':''}>
 <img src="${imageUrl(mon.species)}" data-fallback="${esc(fallback(mon.species))}" alt="${esc(mon.name)}"><span><b>${esc(mon.name)}</b><small>Lv.${fmt(mon.level)} · CP ${fmt(mon.cp)} · ${esc(rarityLabel(mon.rarity))}</small><em>${recovering?'Em recuperação':'Selecionar para treinar'}</em></span><strong aria-hidden="true">›</strong></button>`}).join('')}</div>
 </section>`;
}
function trainingGuideHTML(x,p){
 const daily=p.daily||{},normal=Math.max(0,3-Number(daily.trainings||0)),intense=Math.max(0,2-Number(daily.intensiveTrainings||0)),dust=Number(getGlobalGolds(p)),ticket=Number(p.resources?.trainingTickets||0);
 const recovering=x.recovery?.recovering===true;
 return `<div class="pk-modal-top"><div><div class="pk-eyebrow">${gameIcon('training')} CENTRO DE TREINO</div><h2 style="margin:7px 0 0">Treinar ${esc(x.name)}</h2></div><button class="pk-modal-close" data-action="close">✕</button></div>
 <div class="pk-training-selected"><img src="${imageUrl(x.species)}" data-fallback="${esc(fallback(x.species))}" alt="${esc(x.name)}"><div><b>${esc(x.name)}</b><span>Lv.${fmt(x.level)} · CP ${fmt(x.cp)}</span><small>${recovering?'Este Pokémon precisa terminar sua recuperação.':'Escolha um atributo antes de confirmar.'}</small></div></div>
 <div class="pk-training-tip"><b>Escolha o foco</b><p>O treino equilibrado aumenta um dos seis atributos. Os demais priorizam o atributo escolhido.</p></div>
 <div class="pk-training-focus-list">${TRAIN_FOCUS.map(([id,name,desc],i)=>`<label class="pk-training-focus"><input type="radio" name="pkTrainingFocus" value="${id}" ${i===0?'checked':''}><span><b>${name}</b><small>${desc}</small></span></label>`).join('')}</div>
 <div class="pk-training-actions"><button class="pk-primary" type="button" data-action="train-confirm" data-mode="standard" data-uid="${esc(x.uid)}" ${recovering||(normal<=0&&ticket<=0)?'disabled':''}>${normal?'Treinar gratuitamente':ticket?'Usar 1 Ticket':'Sem treinos disponíveis'}</button>
 <button class="pk-secondary" type="button" data-action="train-confirm" data-mode="intensive" data-uid="${esc(x.uid)}" ${recovering||!intense||dust<500?'disabled':''}>Intensivo · 500 Golds</button></div>
 <div class="pk-training-tip"><p>Hoje: ${normal} normal(is) grátis, ${ticket} ticket(s), ${intense} intensivo(s). Saldo: ${fmt(dust)} de Golds.</p></div>`;
}
function dropsHTML(){return `<section class="pk-drops-native" aria-label="Minha carteira de drops"><iframe class="pk-drop-frame" title="Carteira de drops e caixas da comunidade" loading="eager" src="/pokemon-drops?embed=1&v=30"></iframe></section>`;}
function neonShopItemHTML(i,p){
 const ticket=i.id==='ticket1';
 const ticketUsed=Math.max(0,Math.min(2,Number(p?.daily?.ticketBuys||0)));
 const soldOut=ticket&&ticketUsed>=2;
 const icon=({pokeball5:'ball-poke',great2:'ball-great',ultra1:'ball-ultra',ticket1:'ticket',energy2:'energy'})[i.id]||'golds';
 const limit=ticket?`<div class="pk-ticket-tag">Limite diário · ${ticketUsed}/2</div><div class="pk-ticket-progress"><span>${soldOut?'Limite atingido; volte amanhã':`${2-ticketUsed} compra(s) restante(s) hoje`}</span><div class="pk-ticket-bar"><i style="width:${ticketUsed*50}%"></i></div></div>`:'';
 return `<article class="pk-shop-item${ticket?' pk-shop-item-ticket':''}"><i aria-hidden="true">${gameIcon(icon)}</i><div><b>${esc(i.label)}</b><span>${esc(i.description)}</span>${limit}</div><button data-action="gold-buy" data-item="${esc(i.id)}" ${soldOut?'disabled':''} aria-label="${soldOut?'Limite diário atingido':`Comprar ${esc(i.label)} com ${fmt(i.cost)} de Golds`}">${soldOut?'Esgotado hoje':`${fmt(i.cost)} ${gameIcon('stardust')}`}</button></article>`;
}
function shopHTML(p){const sh=p.shop||{},golds=getGlobalGolds(p);
 return `<div class="pk-grid pk-shop-v28">
  <section class="pk-card pk-col-12 pk-shop-hero"><div class="pk-shop-hero-copy"><div class="pk-eyebrow">${gameIcon('stardust')} SUA LOJA</div><h2>Loja da Jornada</h2><p>Use os Golds conquistados nas aventuras para obter itens e pesquisas. Cada recompensa é mostrada antes do resgate.</p></div><div class="pk-shop-metrics"><span><small>Seu saldo global</small><b>${fmt(golds)}</b><em>${gameIcon('stardust')} Golds</em></span><span><small>Itens</small><b>${(sh.goldItems||[]).length}</b><em>para sua jornada</em></span><span><small>Pesquisas</small><b>${(sh.researchOffers||[]).length}</b><em>disponíveis hoje</em></span></div></section>
  <section class="pk-card pk-col-12 pk-shop-panel"><div class="pk-card-head"><div><h3>${gameIcon('stardust')} Itens da jornada</h3><p>Escolha o item e resgate diretamente com seu saldo global.</p></div><div class="pk-balance">${fmt(golds)} ${gameIcon('stardust')}</div></div><div class="pk-shop-grid">${((sh.goldItems||[]).length?(sh.goldItems||[]).map(i=>neonShopItemHTML(i,p)).join(''):'<p class="pk-safe-note">Nenhum item disponível agora.</p>')}</div></section>
 <section class="pk-card pk-col-12 pk-shop-research"><div class="pk-card-head"><div><h3>${gameIcon('map')} Pesquisa do dia</h3><p>Saiba exatamente qual Pokémon receberá antes de resgatar.</p></div></div><div class="pk-research-grid">${(sh.researchOffers||[]).map(o=>`<article class="pk-research"><img src="${imageUrl(o.species)}" data-fallback="${esc(fallback(o.species))}" alt="${esc(o.species.name)}"><div><small>${esc(rarityLabel(o.rarity))}</small><b>${esc(o.species.name)}</b><span>${fmt(o.cost)} Golds</span></div><button data-action="research-buy" data-offer="${esc(o.id)}">Resgatar</button></article>`).join('')||'<p class="pk-safe-note">Volte mais tarde para conferir novas pesquisas.</p>'}</div></section>
 </div>`;
}

function missionsHTML(p){const all=[...(p.missions?.daily||[]).map(x=>({...x,kind:'Diária'})),...(p.missions?.weekly||[]).map(x=>({...x,kind:'Semanal'}))];return `<div class="pk-grid"><section class="pk-card pk-col-7"><div class="pk-card-head"><div><h3>📋 Missões</h3><p>Recompensas ganhas jogando. Missões diárias e semanais renovam automaticamente.</p></div><div class="pk-icon">📋</div></div>${all.map(m=>missionHTML(m)).join('')}</section><aside class="pk-card pk-col-5"><div class="pk-card-head"><div><h3>🎯 Progresso</h3><p>Seu histórico nesta jornada.</p></div><div class="pk-icon">📈</div></div>${[['Aventuras',p.counters.hunts],['Capturas',p.counters.captures],['Treinos',p.counters.trainings],['Batalhas',p.counters.battles],['Vitórias',p.counters.wins],['Evoluções',p.counters.evolutions]].map(([n,v])=>`<div class="pk-rank-row"><div>•</div><div class="pk-rank-user"><b>${n}</b></div><div>${fmt(v)}</div></div>`).join('')}</aside></div>`}
function missionHTML(m){const done=Number(m.progress||0)>=Number(m.target||1);const pc=Math.min(100,(Number(m.progress||0)/Math.max(1,Number(m.target||1)))*100);return `<div class="pk-mission"><div class="pk-mission-top"><div><b>${m.kind} · ${esc(m.title)}</b><p>${esc(m.description)}</p></div><div>${m.claimed?'✅':done?'🎁':'⏳'}</div></div><div class="pk-progress"><span style="width:${pc}%"></span></div><div class="pk-reward">${Math.min(m.progress||0,m.target||1)}/${m.target} · ${esc(m.rewardText||'')}</div>${done&&!m.claimed?`<div class="pk-actions"><button class="pk-primary" data-action="claim" data-id="${esc(m.id)}">Coletar recompensa</button></div>`:''}</div>`}
function arenaHTML(p){
  if(p.activeBattle)return `<div class="pk-v36-feature pk-v36-arena"><div class="pk-v36-feature-copy"><span>COMBATE AO VIVO</span><h2>Batalha em andamento</h2><p>Escolha sua estratégia e avance.</p></div><img src="/assets/v36-arena-art.svg" alt="" loading="lazy"></div><section class="pk-card"><div class="pk-card-head"><div><h3>⚔️ Batalha em andamento</h3><p>Escolha o golpe. Velocidade define quem age primeiro em cada turno.</p></div><div class="pk-icon">⚔️</div></div>${battleHTML(p.activeBattle)}</section>`;
  const c=p.champion,rec=c?.recovery||{},r=p.arenaRecord||{};
  return `<div class="pk-v36-feature pk-v36-arena"><div class="pk-v36-feature-copy"><span>DESAFIO DOS CAMPEÕES</span><h2>Arena Pokémon</h2><p>Prepare sua equipe para o próximo confronto.</p></div><img src="/assets/v36-arena-art.svg" alt="" loading="lazy"></div><section class="pk-card"><div class="pk-card-head"><div><h3>⚔️ Arena dos Treinadores</h3><p>O matchmaking prioriza Pokémon reais de outros treinadores com força parecida e evita repetir os últimos adversários.</p></div><div class="pk-icon">⚔️</div></div>
  <div class="pk-arena-record"><div><small>Ataque</small><strong>${fmt(r.attackWins||0)}V · ${fmt(r.attackLosses||0)}D</strong></div><div><small>Defesa</small><strong>${fmt(r.defenseWins||0)}V · ${fmt(r.defenseLosses||0)}D</strong></div><div><small>Total</small><strong>${fmt(r.totalWins||0)}V · ${fmt(r.totalLosses||0)}D</strong></div></div>
  ${c?`<div class="pk-arena-board"><div class="pk-fighter"><img src="${imageUrl(c.species)}" data-fallback="${esc(fallback(c.species))}"><b>${esc(c.name)}</b><div style="color:var(--muted);font-size:.7rem;margin-top:4px">Lv.${c.level} · CP ${fmt(c.cp)}</div>${rec.recovering?`<div class="pk-recovery-note">💚 Recuperando · ${esc(timeLeft(rec.readyAt))}</div>`:''}</div><div class="pk-vs">VS</div><div class="pk-fighter"><div style="height:130px;display:grid;place-items:center;font-size:3rem">🎲</div><b>Treinador adversário</b><div style="color:var(--muted);font-size:.7rem;margin-top:4px">Pokémon real quando houver jogador compatível</div></div></div>
  <div class="pk-actions" style="justify-content:center">
    ${rec.recovering?`<button class="pk-secondary" data-action="recover" data-uid="${esc(c.uid)}">✨ Recuperar agora · ${fmt(rec.goldsCost||rec.stardustCost)} Golds</button>`:`<button class="pk-primary" data-action="battle-start" ${p.daily.battles>=5?'disabled':''}>${p.daily.battles>=5?'Limite diário atingido':`Encontrar adversário · ${p.daily.battles}/5`}</button>`}
  </div>`:'<div class="pk-empty"><b>Escolha seu parceiro principal</b>Abra sua Pokédex e marque um Pokémon com ⭐.</div>'}
  <div class="pk-safe-note">💡 Quando outro treinador enfrenta seu Pokémon, o resultado também entra no seu histórico defensivo e aparece nas notificações.</div>
  </section>`
}
function rankingHTML(){return `<section class="pk-card pk-v32-section"><div class="pk-v32-banner"><img src="/assets/v32-ranking-hero.svg" alt="Ranking Pokémon" loading="lazy"></div><div class="pk-card-head"><div><div class="pk-live">● AO VIVO · 15s</div><h3>🏆 Ranking Pokémon</h3><p>Global mede toda a jornada. Temporada reinicia o placar competitivo periodicamente.</p></div><div class="pk-rank-switch"><button class="${state.rankMode==='global'?'active':''}" data-action="rank-mode" data-mode="global">Global</button><button class="${state.rankMode==='season'?'active':''}" data-action="rank-mode" data-mode="season">Temporada</button></div></div>${state.ranking.length?`<div class="pk-ranking">${state.ranking.map(r=>rankRow(r)).join('')}</div>`:'<div class="pk-empty"><b>Carregando ranking…</b>Buscando os treinadores mais fortes.</div>'}</section>`}
function rankRow(r){const medal=r.position===1?'🥇':r.position===2?'🥈':r.position===3?'🥉':`${r.position}º`;return `<div class="pk-rank-row"><div class="pk-rank-pos">${medal}</div><div class="pk-rank-user"><a class="pk-rank-person" href="/pokemon-profile.html?p=${encodeURIComponent(r.slug||'')}">${playerAvatar(r.avatar,r.userName)}<b>${esc(r.userName)}</b></a><span>${r.league?.icon||'🏆'} ${esc(r.league?.label||'Liga')} · Arena ${fmt(r.arenaRating)} · ${fmt(r.uniquePokemon)} espécies</span></div><div class="pk-rank-best">${r.best?`<img src="${imageUrl(r.best.species)}" data-fallback="${esc(fallback(r.best.species))}"><span>${esc(r.best.name)}<br>${state.rankMode==='season'?`${fmt(r.seasonPoints)} pts`:`Score ${fmt(r.score)}`}</span>`:`<span>${state.rankMode==='season'?`${fmt(r.seasonPoints)} pts`:`Score ${fmt(r.score)}`}</span>`}</div></div>`}

function marketTime(ms){ms=Math.max(0,Number(ms)||0);const h=Math.floor(ms/3600000),m=Math.ceil((ms%3600000)/60000);return h?`${h}h ${m}min`:`${Math.max(1,m)}min`}
function auctionCard(a){
  const poke=a.pokemon||{name:a.species?.name,rarity:a.species?.rarity,species:a.species};
  const current=Number(a.currentBid||0),min=current?current+Math.max(10,Math.ceil(current*.05)):Number(a.startBid||0),focus=String(state.focusAuction||'')===String(a.id);
  return `<article class="pk-auction-card ${a.isLeader?'leader':''} ${focus?'focus':''}" data-auction-card="${esc(a.id)}">
    <div class="pk-auction-img"><img src="${imageUrl(poke.species||a.species)}" data-fallback="${esc(fallback(poke.species||a.species))}" alt="${esc(poke.name||'Pokémon')}"></div>
    <div class="pk-auction-copy"><small>${a.kind==='daily'?'🏛️ LEILÃO DA LIGA':'👤 LEILÃO DE JOGADOR'}</small><h4>${poke.shiny?'✨ ':''}${esc(poke.name||a.species?.name||'Pokémon')}</h4><p>${esc(rarityLabel(poke.rarity||a.species?.rarity))}${poke.cp?` · CP ${fmt(poke.cp)}`:''}<br>👤 ${esc(a.sellerName||'Liga Fabi')} · ⏳ ${esc(marketTime(a.remainingMs))}</p><strong>${fmt(current||a.startBid)} ✨</strong>${a.currentBidderName?`<span>Líder: ${esc(a.currentBidderName)}</span>`:''}</div>
    <div class="pk-auction-action">
      ${a.isMine?'<span class="pk-own-auction">Seu leilão</span>':`<button class="pk-primary" data-action="auction-bid" data-auction="${esc(a.id)}" data-min="${min}">${a.isLeader?'Aumentar lance':'Dar lance'} · ${fmt(min)}✨</button>`}
      <button class="pk-ghost" data-action="auction-share" data-auction="${esc(a.id)}">🔗 Compartilhar</button>
    </div>
  </article>`
}
function tradeCard(t,p){
  const incoming=t.incoming===true;
  return `<article class="pk-trade-card"><header><span>${incoming?'📥 RECEBIDA':'📤 ENVIADA'}</span><small>${esc(t.id)}</small></header><div class="pk-trade-vs"><div><img src="${imageUrl(t.offer.species)}" data-fallback="${esc(fallback(t.offer.species))}"><b>${esc(t.offer.name)}</b><small>${esc(t.fromName)}</small></div><strong>⇄</strong><div><img src="${imageUrl(t.request.species)}" data-fallback="${esc(fallback(t.request.species))}"><b>${esc(t.request.name)}</b><small>${esc(t.toName)}</small></div></div>${incoming?`<div class="pk-actions"><button class="pk-primary" data-action="trade-resolve" data-id="${esc(t.id)}" data-accept="1">Aceitar</button><button class="pk-danger" data-action="trade-resolve" data-id="${esc(t.id)}" data-accept="0">Recusar</button></div>`:'<div class="pk-safe-note">Aguardando resposta do outro treinador.</div>'}</article>`
}
function marketHTML(p){if(p.identity?.guest)return registerCTA();
  const m=state.market;
  if(!m)return `<section class="pk-card"><div class="pk-card-head"><div><h3>🔄 Mercado Pokémon</h3><p>Carregando trocas e leilões...</p></div><div class="pk-icon">🔄</div></div></section>`;
  const eligible=m.eligiblePokemon||[];
  return `<div class="pk-grid">
    <section class="pk-card pk-col-8"><div class="pk-card-head"><div><h3>🔨 Leilões ao vivo</h3><p>Todo dia a Liga coloca Pokémon conhecidos no leilão. Jogadores também podem vender os próprios Pokémon por Golds.</p></div><button class="pk-ghost" data-action="market-refresh">Atualizar</button></div>
      <div class="pk-auction-grid">${(m.auctions||[]).length?(m.auctions||[]).map(auctionCard).join(''):'<div class="pk-empty"><b>Nenhum leilão ativo</b>Volte mais tarde.</div>'}</div>
      <div class="pk-market-form"><h4>Colocar meu Pokémon no leilão</h4><div class="pk-market-fields"><select id="pkAuctionPokemon">${eligible.map(x=>`<option value="${esc(x.uid)}">${x.shiny?'✨ ':''}${esc(x.name)} · CP ${fmt(x.cp)}</option>`).join('')}</select><input id="pkAuctionStart" type="number" min="50" value="250" placeholder="Lance inicial"><select id="pkAuctionHours"><option value="6">6 horas</option><option value="12" selected>12 horas</option><option value="24">24 horas</option></select><button class="pk-primary" data-action="auction-create" ${eligible.length?'':'disabled'}>Criar leilão</button></div><small>Taxa da Liga: 5% somente se vender. Pokémon parceiro, em recuperação ou já negociado não pode ser listado.</small></div>
    </section>
    <aside class="pk-card pk-col-4"><div class="pk-card-head"><div><h3>🔄 Troca direta</h3><p>Procure um treinador pelo nome ou código do perfil público.</p></div><div class="pk-icon">🤝</div></div>
      <div class="pk-trade-search"><input id="pkTradeSearch" placeholder="Nome ou código do perfil"><button class="pk-secondary" data-action="trade-search">Buscar</button></div>
      <div id="pkTradeTarget">${state.tradeTarget?tradeTargetHTML(state.tradeTarget,eligible):'<div class="pk-safe-note">Abra o perfil de outro treinador ou pesquise aqui para montar uma proposta.</div>'}</div>
    </aside>
    <section class="pk-card pk-col-12"><div class="pk-card-head"><div><h3>📨 Propostas pendentes</h3><p>Pokémon usados em uma proposta ficam bloqueados até a resposta.</p></div></div><div class="pk-trades-grid">${(m.trades||[]).length?(m.trades||[]).map(t=>tradeCard(t,p)).join(''):'<div class="pk-empty"><b>Nenhuma proposta pendente</b>Quando alguém quiser trocar com você, aparecerá aqui.</div>'}</div></section>
  </div>`
}
function tradeTargetHTML(target,eligible){
  const list=target.tradeCollection||[];
  return `<div class="pk-trade-target"><div class="pk-target-head"><b>${esc(target.userName)}</b><a href="/pokemon-profile.html?p=${encodeURIComponent(target.slug)}" target="_blank">ver perfil</a></div><label>Você oferece</label><select id="pkTradeOwn">${eligible.map(x=>`<option value="${esc(x.uid)}">${esc(x.name)} · CP ${fmt(x.cp)}</option>`).join('')}</select><label>Você quer</label><select id="pkTradeWant">${list.map(x=>`<option value="${esc(x.uid)}">${x.shiny?'✨ ':''}${esc(x.name)} · CP ${fmt(x.cp)}</option>`).join('')}</select><button class="pk-primary" data-action="trade-create" data-slug="${esc(target.slug)}" ${eligible.length&&list.length?'':'disabled'}>Enviar proposta</button></div>`
}
async function loadMarket(silent=false){if(state.profile?.identity?.guest){state.market=null;if(state.tab==='market')render();return;}try{const d=await api('/api/pokemon-adventure/market');state.market=d;if(d.profile)state.profile=d.profile;if(state.tab==='market'){render();if(state.focusAuction)setTimeout(()=>document.querySelector(`[data-auction-card="${CSS.escape(state.focusAuction)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'}),120)}}catch(e){if(!silent)toast(e.message,'err')}}
async function loadTradeTargetBySlug(slug){
  try{
    const pub=await fetch(proxyUrl(`${BACKEND}/api/pokemon-adventure/public-profile/${encodeURIComponent(slug)}`),{mode:'cors'});
    const raw=await pub.json();
    if(!pub.ok||raw.success===false)throw new Error(raw.error||'Perfil não encontrado.');
    if(String(raw.profile?.slug||'')===String(state.profile?.social?.publicSlug||''))throw new Error('Escolha outro treinador para propor troca.');
    state.tradeTarget=raw.profile;
    if(state.tab==='market')render();
  }catch(e){toast(e.message,'err')}
}
async function loadTradeTarget(q){try{const d=await api('/api/pokemon-adventure/profiles/search?q='+encodeURIComponent(q));const row=(d.rows||[])[0];if(!row){toast('Treinador não encontrado.','err');return}const pub=await fetch(proxyUrl(`${BACKEND}/api/pokemon-adventure/public-profile/${encodeURIComponent(row.slug)}`),{mode:'cors'});const raw=await pub.json();if(!pub.ok||raw.success===false)throw new Error(raw.error||'Perfil não encontrado.');state.tradeTarget=raw.profile;render()}catch(e){toast(e.message,'err')}}

function bossCountdown(ms){ms=Math.max(0,Number(ms)||0);const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),sec=Math.floor((ms%60000)/1000);return h?`${h}h ${String(m).padStart(2,'0')}m`:`${m}m ${String(sec).padStart(2,'0')}s`}
function bossScheduleHTML(d){
  return `<div class="pk-boss-schedule">${(d?.schedule||[]).map(x=>`<div><span>${x.icon}</span><b>${String(x.hour).padStart(2,'0')}:00</b><small>${esc(x.label)} · ${x.durationHours}h</small></div>`).join('')}</div>`
}
function bossRankHTML(b){
  const rows=b?.leaderboard||[];
  return `<div class="pk-boss-rank">${rows.length?rows.slice(0,10).map(x=>`<div class="${x.isMe?'me':''}"><span>${x.position===1?'🥇':x.position===2?'🥈':x.position===3?'🥉':x.position+'.'}</span><a class="pk-rank-person" href="/pokemon-profile.html?p=${encodeURIComponent(x.slug||'')}">${playerAvatar(x.avatar,x.userName)}<b>${esc(x.userName)}</b></a><strong>${fmt(x.damage)} dano</strong><small>${fmt(x.attacks)} ataques</small></div>`).join(''):'<div class="pk-empty"><b>Ninguém atacou ainda</b>O primeiro golpe pode ser seu.</div>'}</div>`
}
function bossHTML(p){
  const d=state.boss;
  if(!d)return `<section class="pk-card"><div class="pk-card-head"><div><h3>👹 World Boss</h3><p>Carregando incursão global…</p></div><div class="pk-icon">👹</div></div></section>`;
  const b=d.active||d.next||d.featured;
  if(!b)return `<section class="pk-card"><div class="pk-card-head"><div><h3>👹 World Boss</h3><p>Nenhuma incursão disponível.</p></div></div>${bossScheduleHTML(d)}</section>`;
  const cooldown=Math.max(0,Math.ceil((Math.max(state.bossReadyAt,Date.parse(b.me?.nextAttackAt||0)||0)-Date.now())/1000));
  const active=b.status==='active',defeated=b.status==='defeated',pct=Math.max(0,Math.min(100,Number(b.hpPct||0)*100));
  const eligible=(d.eligiblePokemon||[]).filter(x=>x.available);
  if(!state.bossPokemonUid||!eligible.some(x=>x.uid===state.bossPokemonUid))state.bossPokemonUid=eligible[0]?.uid||null;
  const mon=eligible.find(x=>x.uid===state.bossPokemonUid)||eligible[0]||null;
  return `<div class="pk-grid">
    <section class="pk-card pk-col-8 pk-boss-main ${active?'active':''}">
      <div class="pk-card-head"><div><div class="pk-live">${active?'● AO VIVO · VIDA COMPARTILHADA':defeated?'● DERROTADO':'● PRÓXIMA INCURSÃO'}</div><h3>${b.slotIcon||'👹'} ${esc(b.name)}</h3><p>${esc(b.slotLabel)} · Lv.${fmt(b.level)} · CP ${fmt(b.cp)}</p></div><div class="pk-icon">👹</div></div>
      <div class="pk-boss-hero"><img src="${imageUrl(b.species)}" data-fallback="${esc(fallback(b.species))}" alt="${esc(b.name)}"><div>
        <div class="pk-boss-hp-head"><b>${active||defeated?'Vida global':'Vida prevista'}</b><span>${fmt(b.currentHp)} / ${fmt(b.maxHp)} HP</span></div>
        <div class="pk-boss-hp"><span style="width:${pct}%"></span></div>
        <div class="pk-boss-meta"><span>👥 ${fmt(b.participants)} participantes</span><span>💪 Comunidade ${fmt(b.community?.totalPower||0)}</span><span>⏳ ${active?bossCountdown(b.remainingMs):defeated?'Finalizado':`começa em ${bossCountdown(b.remainingMs)}`}</span></div>
        ${b.finalHitter?`<div class="pk-final-hit">🌟 Golpe final: <b>${esc(b.finalHitter.userName)}</b></div>`:''}
      </div></div>
      ${active?`<div class="pk-boss-controls"><button class="pk-primary pk-boss-quick" data-action="boss-quick" ${!eligible.length||cooldown?'disabled':''}>${cooldown?`⏳ Próximo ataque em ${cooldown}s`:'⚡ Ataque rápido · escolher por mim'}</button><div class="pk-autoboss" aria-label="Controle automático"><div><b>🔁 Autoataque do Boss</b><small>${state.bossAuto?.enabled?'ATIVO — a Fabi está lutando por você · '+fmt(state.bossAuto.attacks||0)+' golpes automáticos':'Ative uma vez e a Fabi lutará por você por até 45 minutos.'}</small></div><button type="button" class="pk-autoboss-toggle" data-action="boss-auto" data-enabled="${state.bossAuto?.enabled?'0':'1'}">${state.bossAuto?.enabled?'🛑 Parar':'▶️ Ativar autoataque'}</button></div><p class="pk-safe-note">Ataque rápido = um golpe. Autoataque = golpes periódicos com cooldown, até o fim do Boss ou se não houver Pokémon disponíveis. Sem gastar itens para recuperar.</p><label>Seu Pokémon</label><select id="pkBossPokemon" data-field="bossPokemon">${eligible.map(x=>`<option value="${esc(x.uid)}" ${x.uid===state.bossPokemonUid?'selected':''}>${x.shiny?'✨ ':''}${esc(x.name)} · CP ${fmt(x.cp)} · HP ${fmt(x.raidHp)}/${fmt(x.raidMaxHp)}</option>`).join('')}</select>
        ${mon?`<div class="pk-boss-moves">${(mon.moves||[]).map((m,i)=>`<button data-action="boss-attack" data-move="${i}" ${cooldown?'disabled':''}><b>${esc(m.name)}</b><small>${esc(TYPE_PT[m.type]||m.type)} · Poder ${fmt(m.power)} · ${Math.round(Number(m.accuracy||0)*100)}%</small></button>`).join('')}</div>`:'<div class="pk-empty"><b>Nenhum Pokémon disponível</b>Use outro Pokémon da coleção ou acelere uma recuperação com Golds.</div>'}
      </div>`:`<div class="pk-safe-note">${defeated?'A comunidade venceu esta incursão. As recompensas são processadas automaticamente.':'O Boss ainda não chegou. Você receberá aviso 15 minutos antes e no início da incursão.'}</div>`}
      ${active&&b.me?`<div class="pk-boss-me"><span>Seu dano <b>${fmt(b.me.damage)}</b></span><span>Posição <b>#${fmt(b.me.rank)}</b></span><span>Melhor golpe <b>${fmt(b.me.bestHit)}</b></span></div>`:''}
      <div class="pk-boss-feed">${(b.lastHits||[]).map(x=>`<div>${x.final?'🌟':'💥'} <b>${esc(x.userName)}</b> · ${esc(x.pokemonName)} · ${fmt(x.damage)} dano <small>${esc(ago(x.at))}</small></div>`).join('')||'<div class="pk-safe-note">Os últimos ataques aparecerão aqui em tempo real.</div>'}</div>
    </section>
    <aside class="pk-card pk-col-4"><div class="pk-card-head"><div><h3>🏆 Ranking temporário</h3><p>Atualiza enquanto todos atacam a mesma vida.</p></div></div>${bossRankHTML(b)}
      <div class="pk-boss-reward-info"><b>🎁 Recompensas</b><p>São proporcionais ao dano. Se a comunidade derrotar o Boss, todos os participantes recebem <strong>2×</strong>. Top 3 recebem bônus e o golpe final ganha prêmio extra.</p></div>
    </aside>
    <section class="pk-card pk-col-12"><div class="pk-card-head"><div><h3>🕒 Horários fixos · Manaus</h3><p>Três incursões globais por dia.</p></div></div>${bossScheduleHTML(d)}</section>
    ${(d.recoveringPokemon||[]).length?`<section class="pk-card pk-col-12"><div class="pk-card-head"><div><h3>💚 Pokémon em recuperação</h3><p>Você pode esperar gratuitamente ou gastar Golds para acelerar.</p></div></div><div class="pk-recover-grid">${d.recoveringPokemon.slice(0,8).map(x=>`<div><b>${esc(x.name)}</b><span>${esc(timeLeft(x.recovery.readyAt))}</span><button class="pk-secondary" data-action="recover" data-uid="${esc(x.uid)}">Recuperar · ${fmt((x.recovery.goldsCost||x.recovery.stardustCost))}✨</button></div>`).join('')}</div></section>`:''}
  </div>`
}
function hallValue(cat,row){
  if(cat==='collection')return `${fmt(row.totalPokemon)} Pokémon`;
  if(cat==='pokedex')return `${fmt(row.uniquePokemon)} espécies`;
  if(cat==='golds'||cat==='stardust')return `${fmt(row.golds||row.stardust||0)} Golds`;
  if(cat==='strongest')return `${esc(row.strongest?.name||'Pokémon')} · CP ${fmt(row.strongest?.cp||0)}`;
  if(cat==='achievements')return `${fmt(row.achievements)} conquistas`;
  if(cat==='arena')return `${fmt(row.arenaRating)} rating`;
  if(cat==='boss')return `${fmt(row.bossDamage)} dano`;
  if(cat==='finalHits')return `${fmt(row.bossFinalHits)} golpes finais`;
  return fmt(row.score||0)
}
const HALL_THEMES={
 collection:{art:'collection',color:'mint',hint:'Reúna o maior número de Pokémon'},
 pokedex:{art:'pokedex',color:'azure',hint:'Descubra novas espécies'},
 golds:{art:'golds',color:'violet',hint:'Acumule Golds'},
 strongest:{art:'strongest',color:'amber',hint:'Alcance os maiores valores de CP'},
 achievements:{art:'achievements',color:'rose',hint:'Desbloqueie conquistas especiais'},
 arena:{art:'arena',color:'cyan',hint:'Conquiste vitórias competitivas'},
 boss:{art:'boss',color:'ruby',hint:'Destaque-se contra os chefes'},
 finalHits:{art:'finalHits',color:'gold',hint:'Acerte o golpe final nos bosses'}
};
function hallProfileUrl(r){return r?.slug?'/pokemon-profile.html?p='+encodeURIComponent(String(r.slug)) : ''}
function hallPerson(r,content,cls=''){
  const url=hallProfileUrl(r);
  return url?`<a class="${cls}" href="${url}">${content}</a>`:`<div class="${cls}">${content}</div>`;
}
document.addEventListener('change',event=>{
  const select=event.target;
  if(select?.id!=='hv34CategorySelect')return;
  const currentY=window.scrollY;
  const currentTop=select.getBoundingClientRect().top;
  state.hallFilter=select.value||'all';
  render();
  // Ao trocar categoria, mantenha a escolha visível sem saltar ao topo.
  requestAnimationFrame(()=>{
    const next=document.getElementById('hv34CategorySelect');
    if(next){const delta=next.getBoundingClientRect().top-currentTop;window.scrollTo({top:Math.max(0,currentY+delta),behavior:'auto'});}
  });
});
function hallMedal(n){return n===1?'ouro':n===2?'prata':n===3?'bronze':'participante'}
function hallArt(key){const which=HALL_THEMES[key]?.art||'collection';return `<img src="/assets/hall-v33-${which}.svg" alt="" loading="lazy" width="40" height="40">`}
function hallPodiumSpot(catKey,cat,r){
  if(!r)return '';
  const pos=Number(r.position||0);
  const medal=hallMedal(pos);
  return hallPerson(r,`<span class="hv33-medal hv33-medal-${medal}" aria-label="${pos}º lugar">${pos}º</span><span class="hv33-avatar-ring">${playerAvatar(r.avatar,r.userName)}</span><span class="hv33-podium-name">${esc(r.userName||'Treinador')}</span><span class="hv33-podium-score">${hallValue(catKey,r)}</span>`, `hv33-podium-spot hv33-${medal}`);
}
function hallCard(key,cat){
  const rows=Array.isArray(cat?.rows)?cat.rows:[];
  const leader=rows[0]||null;
  const expanded=state.hallExpanded.includes(key);
  const n=expanded?Math.min(rows.length,10):Math.min(rows.length,5);
  const palette=HALL_THEMES[key]?.color||'mint';
  const winner=leader?hallPerson(leader,`<span class="hv33-crown" aria-hidden="true">♛</span><span class="hv33-winner-avatar">${playerAvatar(leader.avatar,leader.userName)}</span><span class="hv33-winner-name"><small>LÍDER DA CATEGORIA</small><b>${esc(leader.userName||'Treinador')}</b></span><strong class="hv33-winner-score">${hallValue(key,leader)}</strong>`, 'hv33-category-winner'):'<div class="hv33-category-empty">Nenhum recorde nesta categoria ainda.</div>';
  const followers=rows.slice(1,n).map(r=>{
    const pos=Number(r.position||0);
    return hallPerson(r,`<span class="hv33-row-position hv33-rank-${pos<=3?pos:'rest'}">${pos<=3?['','Ⅰ','Ⅱ','Ⅲ'][pos]:pos+'º'}</span><span class="hv33-row-avatar">${playerAvatar(r.avatar,r.userName)}</span><span class="hv33-row-name">${esc(r.userName||'Treinador')}</span><strong class="hv33-row-metric">${hallValue(key,r)}</strong>`, 'hv33-competitor');
  }).join('');
  const more=rows.length>3?`<button type="button" class="hv33-more" data-action="hall-expand" data-hall-expand="${esc(key)}" aria-expanded="${expanded}">${expanded?'Mostrar menos':`Ver classificação completa`} <span aria-hidden="true">${expanded?'⌃':'⌄'}</span></button>`:'';
  return `<article class="hv33-category-card hv33-theme-${palette}${expanded?' hv34-expanded':''}" id="hv33-category-${esc(key)}"><div class="hv33-category-head"><span class="hv33-category-image">${hallArt(key)}</span><div class="hv33-category-title"><small>GALERIA DE RECORDES</small><h3>${esc(cat.title||'Categoria')}</h3><p>${esc(cat.description||HALL_THEMES[key]?.hint||'')}</p></div><span class="hv33-category-trophy" aria-hidden="true">✦</span></div>${winner}<div class="hv33-competitor-list">${followers}</div>${more}</article>`;
}
function hallHTML(){
 const categories=state.hall?.categories;
 const entries=categories?Object.entries(categories).filter(([,cat])=>cat&&typeof cat==='object'):[];
 if(!entries.length){
   if(state.hallError)return `<section class="pk-card hv33-container"><div class="hv33-error"><img src="/assets/hall-v33-temple.svg" alt="" width="180" height="110"><h2>O Hall está indisponível</h2><p>Não foi possível buscar os recordes agora. Sua coleção não foi afetada.</p><button class="pk-primary" data-action="hall-refresh">Tentar novamente</button></div></section>`;
   return `<section class="pk-card hv33-container"><div class="hv33-loading" aria-live="polite"><div class="hv33-loading-ring"></div><h2>Abrindo o Hall da Fama…</h2><p>Preparando a galeria de campeões.</p></div></section>`;
 }
 const active=state.hallFilter!=='all'&&categories[state.hallFilter]?state.hallFilter:'all';
 const focusKey=active==='all'?((entries.find(([,cat])=>cat.rows?.length)||entries[0])[0]):active;
 const focusCat=categories[focusKey];
 const focusRows=[...(focusCat?.rows||[])].sort((x,y)=>(Number(x.position||999)-Number(y.position||999))).slice(0,3);
 const cards=entries.filter(([key])=>active==='all'||key===active);
 const leadersCount=entries.filter(([,cat])=>cat.rows?.length).length;
 const filterButtons=[['all','Todas as categorias'],...entries.map(([key,cat])=>[key,cat.title||key])];
 return `<section class="pk-card pk-hall-shell pk-v32-section hv33-container">
   <div class="hv33-hero"><img class="hv33-hero-art" src="/assets/hall-v33-temple.svg" alt="" fetchpriority="high"><div class="hv33-hero-content"><span class="hv33-eyebrow"><span class="hv33-live-dot"></span> GALERIA DOS MAIORES TREINADORES</span><h1>Hall da <em>Fama</em></h1><p>As maiores conquistas da comunidade, registradas em cada categoria.</p><div class="hv33-hero-facts"><span>${entries.length} categorias</span><span>${leadersCount} com recordes</span><span>Atualização automática</span></div></div></div>
   <div class="hv33-intro"><div><span class="hv33-kicker">DESTAQUES DA COMUNIDADE</span><h2>O pódio dos campeões</h2><p>Exibindo os líderes de <strong>${esc(focusCat?.title||'categoria')}</strong>. Escolha outra categoria abaixo para explorar seus recordes.</p></div><button class="hv33-refresh" type="button" data-action="hall-refresh" aria-label="Atualizar recordes"><span aria-hidden="true">↻</span> Atualizar</button></div>
   <div class="hv33-podium" aria-label="Três primeiros colocados de ${esc(focusCat?.title||'categoria')}">${[1,0,2].map(i=>hallPodiumSpot(focusKey,focusCat,focusRows[i])).join('')}${!focusRows.length?'<div class="hv33-category-empty">Ainda não há recordes nesta categoria.</div>':''}</div>
   <div class="hv33-explore-head"><div><span class="hv33-kicker">ARQUIVO DE LENDAS</span><h2>Todas as conquistas</h2></div><span class="hv33-updated"><span aria-hidden="true">●</span> ${state.hallStale?`Dados salvos · ${state.hallUpdatedAt?new Date(state.hallUpdatedAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'data n/d'}`:'Resultados ao vivo'}</span></div>
   <div class="hv33-filter-wrap"><label class="hv33-mobile-selector" for="hv34CategorySelect"><span>ESCOLHER CATEGORIA</span><select id="hv34CategorySelect" aria-label="Selecionar categoria do Hall da Fama">${filterButtons.map(([key,title])=>`<option value="${esc(key)}" ${active===key?'selected':''}>${esc(title)}</option>`).join('')}</select></label><div class="hv33-filter-strip" aria-label="Filtrar categorias do Hall da Fama">${filterButtons.map(([key,title])=>`<button class="hv33-filter${active===key?' active':''}" type="button" data-action="hall-filter" data-hall-filter="${esc(key)}" aria-pressed="${active===key}">${key!=='all'?hallArt(key):'<span class="hv33-all-diamonds" aria-hidden="true">✥</span>'}<span>${esc(title)}</span></button>`).join('')}</div></div>
   <div class="hv33-card-grid">${cards.map(([key,cat])=>hallCard(key,cat)).join('')}</div>
   <footer class="hv33-footer"><span class="hv33-footer-art" aria-hidden="true">✦</span><div><b>Seu nome também pode estar aqui.</b><p>Explore, conquiste e supere novos recordes da comunidade Pokémon.</p></div><button type="button" data-action="tab" data-tab="world" class="pk-primary">Voltar à jornada</button></footer>
 </section>`;
}
async function loadBoss(silent=false){
  if(bossLoading)return null;bossLoading=true;
  try{
    const d=await api('/api/pokemon-adventure/boss');state.boss=d;if(d.profile)state.profile=d.profile;try{const auto=await api('/api/pokemon-adventure/boss/auto');state.bossAuto=auto.auto||null}catch(_){}
    syncBossBeacon();if(state.tab==='boss')render();return d;
  }catch(e){if(!silent)toast(e.message,'err');const b=$('#pkBossBeacon');if(b)b.hidden=true;return null}finally{bossLoading=false}
}
function startBossLive(on=true){
  clearInterval(state.bossTimer);state.bossTimer=null;
  state.bossTimer=setInterval(()=>{if(!document.hidden)loadBoss(true)},on?5000:15000);
}
function startHallLive(on=true){
  clearInterval(state.hallTimer);state.hallTimer=null;
  if(on)state.hallTimer=setInterval(()=>{if(!document.hidden&&!$('#pkModal').classList.contains('open'))loadHall(true)},60000);
}
const HALL_CACHE_KEY='fabi_pokemon_hall_cache_v1';
function readHallCache(){
  try{
    const saved=JSON.parse(localStorage.getItem(HALL_CACHE_KEY)||'null');
    if(saved&&saved.hall&&saved.hall.categories&&typeof saved.hall.categories==='object')return saved;
  }catch(_){}
  return null;
}
function saveHallCache(hall,updatedAt){
  try{localStorage.setItem(HALL_CACHE_KEY,JSON.stringify({hall,updatedAt}))}catch(_){}
}
async function loadHall(silent=false){
  if(hallRequest)return hallRequest;
  if(!state.hall){
    const cached=readHallCache();
    if(cached){state.hall=cached.hall;state.hallUpdatedAt=Number(cached.updatedAt)||0;state.hallStale=true;if(state.tab==='hall')render()}
  }
  state.hallError=false;
  hallRequest=(async()=>{try{
    const d=await api('/api/pokemon-adventure/hall-of-fame?limit=10');
    if(!d.hall?.categories)throw new Error('O Hall retornou dados incompletos.');
    state.hall=d.hall;state.hallStale=false;state.hallUpdatedAt=Date.now();saveHallCache(d.hall,state.hallUpdatedAt);return d;
  }catch(e){state.hallError=!state.hall;if(state.hall)state.hallStale=true;if(!silent&&!state.hall)toast(e.message,'err');return null}
  finally{if(state.tab==='hall')render()}})();
  try{return await hallRequest}finally{hallRequest=null}
}
function achievementsHTML(p){return `<section class="pk-card"><div class="pk-card-head"><div><h3>🏅 Conquistas</h3><p>Marcos permanentes da sua jornada.</p></div><div class="pk-icon">🏅</div></div><div class="pk-ach-grid">${(p.achievements||[]).map(a=>`<div class="pk-ach ${a.unlocked?'unlocked':''}"><b>${a.unlocked?'🏆':'🔒'} ${esc(a.title)}</b><p>${esc(a.desc)}</p><small>${esc(a.rewardText||'')}</small></div>`).join('')}</div></section>`}
function detailHTML(x,p){
  const ev=x.evolution;
  const base=(x.species&&x.species.stats)||x.baseStats||{};
  const stats=x.currentStats&&Number(x.currentStats.hp)>0?x.currentStats:base;
  const ivTotal=Number.isFinite(Number(x.iv?.total))?Number(x.iv.total):Math.round((Object.values(x.ivs||{}).reduce((a,b)=>a+Number(b||0),0)/90)*100);
  const rec=x.recovery||{recovering:false};
  return `<div class="pk-modal-top"><div><div class="pk-eyebrow">${x.shiny?'✨ SHINY · ':''}${esc(rarityLabel(x.rarity))}</div><h2 style="margin:8px 0 0">${esc(x.name)} <span style="color:var(--muted);font-size:.7em">#${esc(x.number)}</span></h2></div><button class="pk-modal-close" data-action="close">✕</button></div>
  <div class="pk-detail-hero"><img src="${imageUrl(x.species)}" data-fallback="${esc(fallback(x.species))}" alt="${esc(x.name)}"><div><p style="color:var(--muted);line-height:1.6;font-size:.78rem">${esc(typesLabel(x.types))}<br>Lv.${x.level} · XP ${fmt(x.xp)} · CP ${fmt(x.cp)}<br>IV ${Math.max(0,ivTotal)}%</p><div class="pk-actions"><button class="pk-primary" data-action="champion" data-uid="${esc(x.uid)}">⭐ Definir parceiro</button>${ev&&x.level>=Number(ev.minLevel||999)?`<button class="pk-secondary" data-action="evolve" data-uid="${esc(x.uid)}">🌟 Evoluir para ${esc(ev.name)}</button>`:''}</div></div></div>
  <div class="pk-training-cta"><button class="pk-primary" data-action="train-guide" data-uid="${esc(x.uid)}">${gameIcon('training')} Abrir treino guiado</button><small>Selecione o atributo e confirme antes de gastar recursos.</small></div>
  <div class="pk-stats">${[['HP',stats.hp],['Ataque',stats.attack],['Defesa',stats.defense],['Atq. Especial',stats.specialAttack],['Def. Especial',stats.specialDefense],['Velocidade',stats.speed]].map(([n,v])=>`<div class="pk-stat"><span>${n}</span><b>${fmt(v||0)}</b></div>`).join('')}</div>
  ${rec.recovering?`<div class="pk-recovery-box"><div><b>💚 Em recuperação</b><span>Disponível em ${esc(timeLeft(rec.readyAt))}. Enquanto isso não pode treinar nem batalhar.</span></div><button class="pk-secondary" data-action="recover" data-uid="${esc(x.uid)}">✨ Acelerar · ${fmt(rec.goldsCost||rec.stardustCost)} Golds</button></div>`:''}
  <div class="pk-card" style="margin-top:12px"><div class="pk-card-head"><div><h3>💚 Cuidado e Laço</h3><p>Laço ${x.care?.bond||0}/100 · Humor ${x.care?.mood||50}/100. Saciedade ${x.care?.fullness||0}%. Berries marcadas com ♥ são favoritas e dão um bônus mais longo. Aguarde 15 minutos entre refeições.</p></div></div><div class="pk-berry-row">${Object.entries(p.farm?.pantry||{}).filter(([,v])=>v>0).map(([k,v])=>`<button class="pk-ghost" data-action="feed" data-uid="${esc(x.uid)}" data-berry="${k}" ${x.care?.canFeed===false?'disabled':''}>${x.care?.favorites?.includes(k)?'♥ ':''}${esc(p.farm?.crops?.[k]?.label||k)} ×${v}</button>`).join('')||'<span style="color:var(--muted);font-size:.72rem">Sua despensa está vazia. Visite a Fazenda.</span>'}</div></div>
  <div class="pk-card" style="margin-top:12px"><div class="pk-card-head"><div><h3>🏋️ Centro de Treino</h3><p>Treino normal: 3 grátis/dia e depois Tickets. Intensivo: 500✨, até 2/dia, com ganhos maiores.</p></div></div><div class="pk-train-grid">${[['balanced','Equilibrado'],['attack','Ataque'],['defense','Defesa'],['hp','HP'],['speed','Velocidade'],['specialAttack','Atq. Esp.'],['specialDefense','Def. Esp.']].map(([k,n])=>`<div><b>${n}</b><button data-action="train" data-mode="standard" data-uid="${esc(x.uid)}" data-focus="${k}" ${rec.recovering?'disabled':''}>Normal</button><button class="intensive" data-action="train" data-mode="intensive" data-uid="${esc(x.uid)}" data-focus="${k}" ${rec.recovering?'disabled':''}>Intensivo · 500✨</button></div>`).join('')}</div></div>`
}

function battleHTML(b){
  if(!b)return '';
  const own=b.own||{},opp=b.opponent?.pokemon||{},ownPct=Math.max(0,Math.min(100,(Number(own.hp||0)/Math.max(1,Number(own.maxHp||1)))*100)),oppPct=Math.max(0,Math.min(100,(Number(opp.hp||0)/Math.max(1,Number(opp.maxHp||1)))*100));
  return `<div class="pk-turn-battle">
    <div class="pk-battle-side">
      <div class="pk-battle-pokemon"><img src="${imageUrl(own.species)}" data-fallback="${esc(fallback(own.species))}"><div><strong>${esc(own.name)}</strong><span>Lv.${own.level} · CP ${fmt(own.cp)}</span></div></div>
      <div class="pk-hp-line"><b>${fmt(own.hp)}/${fmt(own.maxHp)} HP</b><div><span style="width:${ownPct}%"></span></div></div>
    </div>
    <div class="pk-battle-center"><span>TURNO ${fmt(b.turn||1)}</span><b>VS</b><small>${esc(b.mode==='wild'?'Pokémon selvagem':b.opponent?.userName||'Treinador')}</small></div>
    <div class="pk-battle-side opponent">
      <div class="pk-battle-pokemon"><img src="${imageUrl(opp.species)}" data-fallback="${esc(fallback(opp.species))}"><div><strong>${esc(opp.name)}</strong><span>Lv.${opp.level} · CP ${fmt(opp.cp)}</span></div></div>
      <div class="pk-hp-line enemy"><b>${fmt(opp.hp)}/${fmt(opp.maxHp)} HP</b><div><span style="width:${oppPct}%"></span></div></div>
    </div>
    <div class="pk-moves">${(own.moves||[]).map((m,i)=>`<button data-action="battle-move" data-move="${i}"><span>${esc(m.name)}</span><small>${esc(TYPE_PT[m.type]||m.type)} · Poder ${fmt(m.power)} · ${Math.round(Number(m.accuracy||0)*100)}%</small></button>`).join('')}</div>
    <div class="pk-battle-log">${(b.log||[]).length?(b.log||[]).slice(-6).map(x=>`<p>${esc(x)}</p>`).join(''):'<p>A batalha começou. Escolha seu primeiro golpe.</p>'}</div>
  </div>`
}

function battleResultHTML(d){
  const b=d.battle||{},r=d.result||b.result||{},win=r.win===true,mode=r.mode||b.mode;
  return `<div class="pk-modal-top"><div><div class="pk-eyebrow">${mode==='wild'?'🌿 BATALHA SELVAGEM':'⚔️ ARENA'}</div><h2 style="margin:8px 0 0">${win?'🏆 Vitória!':'💥 Seu Pokémon foi derrotado'}</h2></div><button class="pk-modal-close" data-action="close">✕</button></div>
  <div class="pk-battle-result ${win?'win':'loss'}"><div class="pk-result-icon">${win?'🏆':'💚'}</div>
  <p>${mode==='wild'?(win?'O Pokémon selvagem foi enfraquecido. Suas chances de captura aumentaram em +18%.':'O Pokémon selvagem escapou. Seu parceiro precisa se recuperar antes de outra batalha.'):(win?`Você venceu a Arena. Rating: ${fmt(r.ratingBefore)} → ${fmt(r.ratingAfter)}.`:`Você perdeu a Arena. Rating: ${fmt(r.ratingBefore)} → ${fmt(r.ratingAfter)}.`)}</p>
  ${r.recovery?.recovering?`<div class="pk-recovery-box"><div><b>Recuperação iniciada</b><span>${esc(timeLeft(r.recovery.readyAt))}</span></div><button class="pk-secondary" data-action="recover" data-uid="${esc(b.own?.uid||'')}">✨ Acelerar · ${fmt((r.recovery.goldsCost||r.recovery.stardustCost))} Golds</button></div>`:''}
  <div class="pk-actions" style="justify-content:center"><button class="pk-primary" data-action="battle-done" data-mode="${esc(mode)}">${mode==='wild'&&win?'Voltar para capturar':'Continuar'}</button></div></div>`
}

function seasonHTML(p){
  const sp=p.seasonPass||{},tiers=sp.tiers||[],progressInTier=Math.max(0,Number(sp.points||0)-((Number(sp.unlockedTier||1)-1)*50)),pctTier=Math.min(100,(progressInTier/50)*100);
  const product=(p.shop?.pixProducts||[]).find(x=>x.id==='seasonPass');
  return `<section class="pk-card pk-season-card">
    <div class="pk-card-head"><div><div class="pk-live">● TEMPORADA ATIVA · 28 DIAS</div><h3>🎫 ${esc(sp.title||'Temporada 01 · Origem')}</h3><p>Explore, batalhe e cuide dos seus parceiros para avançar. Cada temporada tem ${tiers.length} níveis.</p></div><div class="pk-icon">🎫</div></div>
    <div class="pk-season-summary"><div><small>Pontos</small><strong>${fmt(sp.points||0)}</strong></div><div><small>Nível do Passe</small><strong>${fmt(sp.unlockedTier||1)}/30</strong></div><div><small>Termina em</small><strong>${esc(sp.endAt?seasonTimeLeft(sp.endAt):'—')}</strong></div><div><small>Premium</small><strong>${sp.premium?'Ativo ✅':'Não ativo'}</strong></div></div>
    <div class="pk-actions"><button class="pk-primary" data-action="season-all" ${tiers.some(t=>t.unlocked&&(!t.free.claimed||(sp.premium&&t.premium.available&&!t.premium.claimed)))?'':'disabled'}>Coletar recompensas disponíveis</button><span>${sp.unlockedTier>=tiers.length?'Passe completo!':`${50-progressInTier} pontos para o próximo nível`}</span></div><div class="pk-season-progress"><span style="width:${pctTier}%"></span></div>
    <div class="pk-safe-note">A trilha grátis entrega recursos conquistáveis. O Premium é opcional e entrega apenas cosméticos, títulos e molduras — não aumenta CP, dano, captura ou ranking.</div>
    ${!sp.premium&&product?`<div class="pk-season-premium"><div><b>✨ Passe Premium ${esc(sp.id||'S01')}</b><span>${esc(product.description||'Recompensas cosméticas fixas.')}</span></div><button class="pk-primary" data-action="pix-buy" data-product="seasonPass">Ativar · R$ ${Number(product.price||9.9).toFixed(2).replace('.',',')}</button></div>`:''}
    <div class="pk-pass-grid">${tiers.map(t=>`<article class="pk-pass-tier ${t.unlocked?'unlocked':'locked'}"><header><b>Nível ${t.tier}</b><span>${fmt(t.requiredPoints)} pts</span></header>
      <div class="pk-pass-track"><small>GRÁTIS</small><p>${esc(t.free?.label||'—')}</p><button data-action="season-claim" data-tier="${t.tier}" data-track="free" ${!t.unlocked||t.free?.claimed?'disabled':''}>${t.free?.claimed?'Coletado ✓':t.unlocked?'Coletar':'Bloqueado'}</button></div>
      <div class="pk-pass-track premium"><small>PREMIUM</small><p>${esc(t.premium?.label||'Cosmético em níveis especiais')}</p>${t.premium?.available?`<button data-action="season-claim" data-tier="${t.tier}" data-track="premium" ${!sp.premium||!t.unlocked||t.premium?.claimed?'disabled':''}>${t.premium?.claimed?'Coletado ✓':sp.premium&&t.unlocked?'Coletar':'Bloqueado'}</button>`:'<span class="pk-pass-empty">—</span>'}</div>
    </article>`).join('')}</div>
  </section>`
}
function bindFallbacks(){$$('img[data-fallback]').forEach(img=>{img.onerror=()=>{const fb=img.dataset.fallback;if(fb&&img.src!==fb){img.onerror=null;img.src=fb}else img.src='/flogo.jpg'}})}
function updateModal(html){
  const c=$('#pkModalCard');const focus=document.activeElement;
  const action=focus?.dataset?.action,id=focus?.dataset?.id;
  c.innerHTML=html;c.querySelectorAll('.pk-modal-close').forEach(b=>{b.type='button';b.setAttribute('aria-label','Fechar janela')});bindFallbacks();
  const same=action&&Array.from(c.querySelectorAll('[data-action]')).find(b=>b.dataset.action===action&&b.dataset.id===id);
  (same||c.querySelector('.pk-modal-close')||c).focus({preventScroll:true});
}
function openModal(html){
  const m=$('#pkModal');if(!m.classList.contains('open'))modalReturnFocus=document.activeElement;
  modalVersion++;m.classList.add('open');m.setAttribute('aria-hidden','false');document.body.classList.add('pk-modal-open');
  $('.pk-topnav').inert=true;$('#pkPage').inert=true;const beacon=$('#pkBossBeacon');if(beacon)beacon.inert=true;
  updateModal(html);
}
function closeModal(){
  const m=$('#pkModal');const returnWild=state.tab==='arena'&&!!m?.querySelector('[data-action="battle-done"][data-mode="wild"]');modalVersion++;if(!m?.classList.contains('open'))return;
  m.classList.remove('open');m.setAttribute('aria-hidden','true');document.body.classList.remove('pk-modal-open');
  $('.pk-topnav').inert=false;$('#pkPage').inert=false;const beacon=$('#pkBossBeacon');if(beacon)beacon.inert=false;
  if(modalReturnFocus?.isConnected)modalReturnFocus.focus({preventScroll:true});modalReturnFocus=null;
  if(returnWild)returnToCapture();
}
document.addEventListener('click',e=>{if(e.target.closest('[data-action="close"]')||e.target===$('#pkModal')){e.preventDefault();e.stopImmediatePropagation();closeModal()}},true);
document.addEventListener('keydown',e=>{
  const m=$('#pkModal');if(!m?.classList.contains('open'))return;
  if(e.key==='Escape'){e.preventDefault();closeModal();return}
  if(e.key==='Tab'){const items=Array.from(m.querySelectorAll('button:not(:disabled),a[href],input,select,textarea,[tabindex="0"]')).filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}
});

async function refresh(silent=false){try{const d=await api('/api/pokemon-adventure/profile');state.profile=d.profile;render()}catch(e){if(!silent)toast(e.message,'err')}}
async function action(path,body,success){if(state.busy)return;setBusy(true);try{const d=await api(path,{method:'POST',body});state.profile=d.profile||state.profile;if(success)await success(d);else render();return d}catch(e){toast(e.message,'err');throw e}finally{setBusy(false)}}
async function loadRanking(silent=false){try{const d=await api('/api/pokemon-adventure/ranking?limit=40&mode='+encodeURIComponent(state.rankMode));state.ranking=d.ranking||[];if(state.tab==='ranking')render()}catch(e){if(!silent)toast(e.message,'err')}}
function startLiveRanking(){clearInterval(state.rankTimer);state.rankTimer=setInterval(()=>loadRanking(true),15000)}

async function chestCinematic(type,data){const box={supply:[gameIcon('chest-supply'),'Baú de Suprimentos'],expedition:[gameIcon('chest-expedition'),'Baú de Expedição'],daily:[gameIcon('chest-daily'),'Baú Diário']}[type]||[gameIcon('chest-supply'),'Baú'];const cine=$('#pkCinematic'),stage=$('#pkCineStage');cine.classList.add('open');cine.setAttribute('aria-hidden','false');stage.innerHTML=`<div class="pk-cine-rays"></div><div class="pk-chest-anim opening">${box[0]}</div><h2 class="pk-cine-title">Abrindo ${box[1]}…</h2><p class="pk-cine-sub">Sincronizando sua recompensa.</p>`;await sleep(900);$('.pk-chest-anim',stage)?.classList.add('reveal');await sleep(550);const p=data.pokemon;stage.innerHTML=`<div class="pk-reveal-card">${p?`<div class="pk-rarity">${p.shiny?'✨ SHINY · ':''}${rarityIcon(p.rarity)} ${esc(rarityLabel(p.rarity))}</div><img src="${imageUrl(p.species)}" data-fallback="${esc(fallback(p.species))}" alt="${esc(p.name)}"><h2 style="margin:0 0 4px">${esc(p.name)}</h2><div style="color:var(--muted);font-size:.75rem">Lv.${p.level} · CP ${fmt(p.cp)}</div>`:'<div style="font-size:4rem">✨</div><h2>Recompensa coletada</h2>'}<div class="pk-reward-list">${rewardPills(data.rewards)}${(p?.duplicateGolds||p?.duplicateStardust)?`<span class="pk-duplicate-dust">${gameIcon('stardust')} Espécie repetida! +${fmt(p.duplicateGolds||p.duplicateStardust)} Golds</span>`:''}</div><div class="pk-actions" style="justify-content:center"><button class="pk-primary" data-action="closecine">Continuar jornada</button></div></div>`;bindFallbacks()}
function rewardPills(r={}){const labels={pokeballs:gameIcon('ball-poke')+' Poké Ball',greatballs:gameIcon('ball-great')+' Great Ball',ultraballs:gameIcon('ball-ultra')+' Ultra Ball',golds:gameIcon('stardust')+' Golds',stardust:gameIcon('stardust')+' Golds',trainingTickets:gameIcon('ticket')+' Ticket',energy:gameIcon('energy')+' Energia'};return Object.entries(r).filter(([,v])=>v).map(([k,v])=>`<span>${labels[k]||k} +${fmt(v)}</span>`).join('')}
async function captureCinematic(ball,data){const cine=$('#pkCinematic'),stage=$('#pkCineStage');cine.classList.add('open');cine.setAttribute('aria-hidden','false');stage.innerHTML=`<div class="pk-capture-ball">${ball==='ultra'?'🟡':ball==='great'?'🔵':'🔴'}</div><h2 class="pk-cine-title">Tentando capturar…</h2><p class="pk-cine-sub">Aguarde o resultado.</p>`;await sleep(1500);sound(data.success?'capture':data.fled?'loss':'miss');if(data.success){stage.innerHTML=`<div class="pk-reveal-card"><div class="pk-capture-success" style="font-size:2.8rem">✓</div><h2>${data.pokemon.shiny?'✨ ':''}${esc(data.pokemon.name)} capturado!</h2><img src="${imageUrl(data.pokemon.species)}" data-fallback="${esc(fallback(data.pokemon.species))}"><div class="pk-reward-list"><span>Lv.${data.pokemon.level}</span><span>CP ${fmt(data.pokemon.cp)}</span><span>${esc(rarityLabel(data.pokemon.rarity))}</span>${data.pokemon.duplicateGolds?`<span class="pk-duplicate-dust">${gameIcon('stardust')} Repetido: +${fmt(data.pokemon.duplicateGolds)} Golds</span>`:''}</div><div class="pk-actions" style="justify-content:center"><button class="pk-primary" data-action="closecine" data-next="world">Adicionar à equipe</button></div></div>`}else{stage.innerHTML=`<div class="pk-reveal-card"><div class="pk-capture-fail" style="font-size:2.8rem">${data.fled?'💨':'!'}</div><h2>${data.fled?'O Pokémon fugiu!':'Ele escapou da Ball.'}</h2><p class="pk-cine-sub">${data.fled?'Faça outra aventura para encontrar um novo Pokémon.':`Você ainda tem ${data.remaining} tentativa(s).`}</p><div class="pk-actions" style="justify-content:center"><button class="pk-primary" data-action="closecine" data-next="${data.fled?'world':'capture'}">Continuar</button></div></div>`}bindFallbacks()}
async function huntCinematic(d){const cine=$('#pkCinematic'),stage=$('#pkCineStage');cine.classList.add('open');cine.setAttribute('aria-hidden','false');stage.innerHTML=`<div class="pk-cine-rays"></div><div style="font-size:4rem">🧭</div><h2 class="pk-cine-title">Explorando ${esc(d.adventure?.biome||'região')}…</h2><p class="pk-cine-sub">Rastreando sinais e pegadas.</p>`;await sleep(850);stage.innerHTML=`<div class="pk-reveal-card"><div class="pk-rarity">${d.encounter.shiny?'✨ SHINY · ':''}${esc(rarityLabel(d.encounter.species.rarity))}</div><img src="${imageUrl(d.encounter.species)}" data-fallback="${esc(fallback(d.encounter.species))}"><h2>${esc(d.encounter.species.name)}</h2><p class="pk-cine-sub">Um Pokémon selvagem apareceu!</p><div class="pk-actions" style="justify-content:center"><button class="pk-primary" data-action="closecine" data-next="capture">Tentar captura</button></div></div>`;bindFallbacks()}
function closeCine(next){const c=$('#pkCinematic');c.classList.remove('open');c.setAttribute('aria-hidden','true');if(next==='capture'||next==='world')returnToCapture();else render()}

async function openPix(productId){try{const d=await action('/api/pokemon-adventure/shop/pix/create',{productId},()=>{});const tx=d.transactionId;openModal(`<div class="pk-modal-top"><div><div class="pk-eyebrow">💚 COMPRA FIXA · PIX</div><h2>${esc(d.product.label)}</h2></div><button class="pk-modal-close" data-action="close">✕</button></div><div class="pk-pix-modal">${d.qrCode?`<img src="${esc(d.qrCode)}" alt="QR Code PIX">`:''}<p>R$ ${Number(d.product.price).toFixed(2).replace('.',',')} · expira em 30 min</p><textarea readonly id="pkPixCode">${esc(d.copyPaste||'')}</textarea><div class="pk-actions"><button class="pk-primary" data-action="copy-pix">Copiar PIX</button><button class="pk-ghost" data-action="pix-status" data-tx="${esc(tx)}">Já paguei</button></div><div id="pkPixState" class="pk-safe-note">Aguardando pagamento. O backend também verifica automaticamente a cada 30 segundos.</div></div>`);startPixWatch(tx);}catch(_){} }
function startPixWatch(tx){clearInterval(state.pixWatch);let n=0;state.pixWatch=setInterval(async()=>{if(++n>120){clearInterval(state.pixWatch);return}try{const d=await api('/api/pokemon-adventure/shop/pix/'+encodeURIComponent(tx));const box=$('#pkPixState');if(box)box.textContent=d.transaction.status==='approved'?'✅ Pagamento aprovado e item liberado.':`Status: ${d.transaction.status}`;if(d.transaction.status==='approved'){clearInterval(state.pixWatch);state.profile=d.profile||state.profile;toast('Compra aprovada!');setTimeout(()=>{closeModal();render()},900)}}catch(_){}},5000)}
async function click(e){const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const act=el.dataset.action;
  if(state.busy&&!['tab','close','closecine','notif-open','notif-enable','notif-read-all','hall-refresh'].includes(act))return;
  if(act==='edit-identity'){editIdentity();return}
  const communityActions={'welcome-claim':['welcome/claim','Presente recebido!'],'water':['farm/water','Canteiro regado!'],'harvest-all':['farm/harvest-all','Colheita guardada na despensa!'],'season-all':['season/claim-all','Recompensas do passe recebidas!']};
  if(communityActions[act]){const [route,msg]=communityActions[act];try{await action('/api/pokemon-adventure/'+route,{plot:Number(el.dataset.plot)},()=>{toast(msg);if(act==='welcome-claim')sound('win');render()})}catch(_){}return}
  if(act==='tab'){e.preventDefault();await switchTab(el.dataset.tab,true);return}
  if(act==='biome'){state.biome=el.dataset.biome;render();return}
  if(act==='quick-hunt'){try{const d=await action('/api/pokemon-adventure/hunt',{biome:'random'},()=>{});await huntCinematic(d)}catch(_){}return}
  if(act==='hunt-biome'){try{const d=await action('/api/pokemon-adventure/hunt',{biome:el.dataset.biome||'random'},()=>{});await huntCinematic(d)}catch(_){}return}
  if(act==='hall-filter'){state.hallFilter=el.dataset.hallFilter||'all';render();return}
  if(act==='hall-expand'){const k=el.dataset.hallExpand;if(k){const list=state.hallExpanded||[];state.hallExpanded=list.includes(k)?list.filter(x=>x!==k):[...list,k];render()}return}
  if(act==='rank-mode'){state.rankMode=el.dataset.mode||'global';state.ranking=[];await loadRanking(true);render();return}
  if(act==='boss-auto'){
    const enabled=el.dataset.enabled==='1';
    try{const result=await action('/api/pokemon-adventure/boss/auto',{enabled},()=>{});state.bossAuto=result.auto||null;toast(enabled?'Autoataque ligado: até 45 minutos por incursão.':'Autoataque parado.');await loadBoss(true);render();}
    catch(e){toast(e.message,'err');}return;
  }
  if(act==='boss-attack'||act==='boss-quick'){
    const uid=state.bossPokemonUid||$('#pkBossPokemon')?.value;
    if(act==='boss-attack'&&!uid){toast('Escolha um Pokémon disponível.','err');return}
    try{
      const d=await action('/api/pokemon-adventure/boss/attack',{pokemon:act==='boss-quick'?null:uid,moveIndex:act==='boss-quick'?null:Number(el.dataset.move||0)},()=>{});
      if(!d)return;
      state.bossReadyAt=Date.now()+(d.cooldownMs||8000);
      sound(d.boss?.status==='defeated'?'win':d.knockedOut?'loss':d.miss?'miss':'hit');
      state.profile=d.profile||state.profile;state.boss=await api('/api/pokemon-adventure/boss');
      const parts=[d.miss?'Seu ataque errou.':`${d.move.name}: ${fmt(d.damage)} de dano${d.critical?' · CRÍTICO!':''}`];
      if(d.knockedOut)parts.push('Seu Pokémon caiu e entrou em recuperação.');
      if(d.boss?.status==='defeated')parts.push('WORLD BOSS DERROTADO!');
      toast(parts.join(' '),d.knockedOut?'err':'ok');syncBossBeacon();render();
    }catch(e){if(e.remainingMs)state.bossReadyAt=Date.now()+e.remainingMs;toast(e.message,'err');render()}
    return
  }
  if(act==='hall-refresh'){await loadHall(false);return}


  if(act==='market-refresh'){await loadMarket(false);return}
  if(act==='auction-create'){
    const pokemon=$('#pkAuctionPokemon')?.value,startBid=Number($('#pkAuctionStart')?.value||0),hours=Number($('#pkAuctionHours')?.value||12);
    if(!pokemon){toast('Escolha um Pokémon para leiloar.','err');return}
    try{const d=await action('/api/pokemon-adventure/market/auction/create',{pokemon,startBid,hours},()=>{});state.profile=d.profile||state.profile;state.market=null;state.focusAuction=d.auction?.id||null;await loadMarket(true);const url=d.auction?.shareUrl||`https://fabibot.com.br/pokemon-auction.html?a=${encodeURIComponent(d.auction?.id||'')}`;openModal(`<div class="pk-modal-top"><div><div class="pk-eyebrow">🔨 LEILÃO PUBLICADO</div><h2 style="margin:8px 0 0">Seu leilão está no ar</h2></div><button class="pk-modal-close" data-action="close">✕</button></div><div class="pk-share-box"><p>Compartilhe este link para levar as pessoas direto ao seu leilão:</p><input id="pkAuctionShareLink" value="${esc(url)}" readonly><div class="pk-actions"><button class="pk-primary" data-action="auction-share" data-auction="${esc(d.auction?.id||'')}">Compartilhar</button><button class="pk-secondary" data-action="copy-auction-link" data-url="${esc(url)}">Copiar link</button></div></div>`)}catch(_){}
    return
  }
  if(act==='auction-bid'){
    const min=Number(el.dataset.min||0),amount=Number(prompt(`Lance mínimo: ${fmt(min)} Golds`,String(min))||0);if(!amount)return;
    try{const d=await action('/api/pokemon-adventure/market/auction/bid',{auctionId:el.dataset.auction,amount},()=>{});state.profile=d.profile||state.profile;state.market=null;await loadMarket(true);toast('Você está na liderança do leilão!')}catch(_){}
    return
  }
  if(act==='auction-share'){
    const a=(state.market?.auctions||[]).find(x=>String(x.id)===String(el.dataset.auction))||{id:el.dataset.auction};
    await shareAuction(a);return
  }
  if(act==='copy-auction-link'){
    try{await navigator.clipboard.writeText(el.dataset.url||'');toast('Link do leilão copiado!')}catch(_){toast('Não foi possível copiar.','err')}return
  }
  if(act==='notif-enable'){const revision=modalVersion;await requestNotifications();await loadNotifications(true);if(revision===modalVersion&&$('#pkModal').classList.contains('open'))updateModal(notificationsHTML());return}
  if(act==='notif-read-all'){const revision=modalVersion;try{const d=await api('/api/pokemon-adventure/notifications/read',{method:'POST',body:{all:true}});state.notifications=d.rows||[];state.unread=Number(d.unread||0);syncNotifButton(d.pushEnabled!==false);if(revision===modalVersion&&$('#pkModal').classList.contains('open'))updateModal(notificationsHTML())}catch(e){toast(e.message,'err')}return}
  if(act==='notif-open'){
    const id=el.dataset.id,url=el.dataset.url||'';
    if(pendingReads.has(String(id)))return;pendingReads.add(String(id));const revision=modalVersion;
    const row=state.notifications.find(n=>String(n.id)===String(id)),wasUnread=row&&!row.read;
    if(wasUnread){row.read=true;state.unread=Math.max(0,state.unread-1);el.classList.remove('unread');syncNotifButton()}
    try{await api('/api/pokemon-adventure/notifications/read',{method:'POST',body:{ids:[id]}})}catch(_){if(wasUnread){const current=state.notifications.find(n=>String(n.id)===String(id));if(current)current.read=false;state.unread++;syncNotifButton()}toast('Não foi possível salvar a leitura. Tente novamente.','err');if(revision===modalVersion)updateModal(notificationsHTML());return}finally{pendingReads.delete(String(id))}
    if(revision!==modalVersion)return;
    closeModal();
    if(url){
      try{
        const u=new URL(url,location.origin);
        if(!['https:','http:'].includes(u.protocol))return;
        if(u.origin===location.origin&&['/pokemon','/pokemon.html'].includes(u.pathname)){
          const q=u.searchParams;const tab=q.get('tab');const auction=q.get('auction');
          if(auction){state.focusAuction=auction;await switchTab('market',true);setTimeout(()=>document.querySelector(`[data-auction-card="${CSS.escape(auction)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'}),180);return}
          if(tab){await switchTab(tab,true);return}
        }
      }catch(_){return}
      location.href=url;
    }
    return
  }
  if(act==='trade-search'){const q=$('#pkTradeSearch')?.value?.trim();if(!q){toast('Digite o nome ou código do perfil.','err');return}await loadTradeTarget(q);return}
  if(act==='trade-create'){
    const offerPokemon=$('#pkTradeOwn')?.value,requestPokemonUid=$('#pkTradeWant')?.value,targetSlug=el.dataset.slug;
    if(!offerPokemon||!requestPokemonUid){toast('Escolha os dois Pokémon da troca.','err');return}
    try{const d=await action('/api/pokemon-adventure/market/trade/create',{targetSlug,offerPokemon,requestPokemonUid},()=>{});state.profile=d.profile||state.profile;state.market=null;state.tradeTarget=null;await loadMarket(true);toast('Proposta de troca enviada!')}catch(_){}
    return
  }
  if(act==='trade-resolve'){
    const accept=el.dataset.accept==='1',path=`/api/pokemon-adventure/market/trade/${encodeURIComponent(el.dataset.id)}/${accept?'accept':'reject'}`;
    try{const d=await action(path,{},()=>{});state.profile=d.profile||state.profile;state.market=null;await loadMarket(true);toast(accept?'Troca concluída!':'Troca recusada.')}catch(_){}
    return
  }

  if(act==='reload'){location.reload();return}
  if(act==='health'){try{const d=await api('/api/pokemon-adventure/health');toast(`API online · ${d.catalog} espécies · V${d.version}`)}catch(err){toast(err.message,'err')}return}
  if(act==='catalog'){try{const d=await loadLocalCatalog();const total=Array.isArray(d)?d.length:Object.keys(d||{}).length;toast(`Catálogo local online · ${fmt(total)} espécies`)}catch(err){toast(`Catálogo local falhou: ${err.message}`,'err')}return}
  if(act==='notif'){requestNotifications();return}
  if(act==='close'){closeModal();return}
  if(act==='closecine'){closeCine(el.dataset.next);return}
  if(act==='starter'){await action('/api/pokemon-adventure/starter',{speciesId:Number(el.dataset.id)},async d=>{toast(`${d.pokemon.name} agora é seu primeiro parceiro.`);state.tab='world';render()});return}
  if(act==='hunt'){try{const d=await action('/api/pokemon-adventure/hunt',{biome:state.biome},()=>{});await huntCinematic(d)}catch(_){}return}
  if(act==='capture'){try{const d=await action('/api/pokemon-adventure/capture',{ball:el.dataset.ball},()=>{});await captureCinematic(el.dataset.ball,d)}catch(_){}return}
  if(act==='box'){try{const d=await action('/api/pokemon-adventure/box',{type:el.dataset.box},()=>{});await chestCinematic(el.dataset.box,d)}catch(_){}return}
  if(act==='claim'){await action('/api/pokemon-adventure/missions/'+encodeURIComponent(el.dataset.id)+'/claim',{},d=>{toast(d.rewardText||'Recompensa coletada!');render()});return}
  if(act==='battle-start'){try{const d=await action('/api/pokemon-adventure/battle/start',{pokemon:state.profile.championUid},()=>{});state.profile=d.profile;state.tab='arena';render()}catch(_){}return}
  if(act==='wild-battle'){try{const d=await action('/api/pokemon-adventure/battle/wild/start',{pokemon:state.profile.championUid},()=>{});state.profile=d.profile;state.tab='arena';render();scrollActivePanel();toast('Batalha selvagem iniciada!')}catch(_){}return}
  if(act==='battle-move'){try{const d=await action('/api/pokemon-adventure/battle/action',{moveIndex:Number(el.dataset.move||0)},()=>{});if(!d)return;state.profile=d.profile||state.profile;sound(d.battle?.status==='finished'?((d.result||d.battle.result)?.win===true?'win':'loss'):'hit');if(d.battle?.status==='finished'){openModal(battleResultHTML(d));bindFallbacks()}else render()}catch(_){}return}
  if(act==='battle-done'){const mode=el.dataset.mode||'arena';closeModal();if(mode==='wild')returnToCapture();else{state.tab='arena';render();scrollActivePanel()}return}
  if(act==='recover'){try{const d=await action('/api/pokemon-adventure/recover',{pokemon:el.dataset.uid||state.profile.championUid},()=>{});state.profile=d.profile||state.profile;toast(d.alreadyReady?'Pokémon já estava recuperado.':`Recuperação concluída por ${fmt(d.cost)}✨.`);closeModal();render()}catch(_){}return}
  if(act==='season-claim'){try{const d=await action('/api/pokemon-adventure/season/claim',{tier:Number(el.dataset.tier),track:el.dataset.track||'free'},()=>{});state.profile=d.profile||state.profile;toast(`Passe: ${d.label}`);render()}catch(_){}return}
  if(act==='train-guide'){const x=state.profile?.collection?.find(m=>m.uid===el.dataset.uid);if(!x){toast('Pokémon não encontrado na coleção.','err');return}openModal(trainingGuideHTML(x,state.profile));return}
  if(act==='train-confirm'){
    const mode=el.dataset.mode||'standard',uid=el.dataset.uid,focus=$('#pkTrainingFocus')?.value||$('#pkModal input[name="pkTrainingFocus"]:checked')?.value||'balanced';
    const x=state.profile?.collection?.find(m=>m.uid===uid);
    if(!x){toast('Pokémon não encontrado.','err');return}
    const desc=mode==='intensive'?'500 de Golds':(Number(state.profile?.daily?.trainings||0)>=3?'1 Ticket de Treino':'gratuito');
    if(!confirm(`Treinar ${x.name} em ${TRAIN_FOCUS.find(v=>v[0]===focus)?.[1]||'Equilibrado'}?\nCusto: ${desc}`))return;
    try{await action('/api/pokemon-adventure/train',{pokemon:uid,focus,mode},d=>{toast(`${d.pokemon.name}: +${d.xp} XP e +${d.gain} ${d.stat}.`);closeModal();render()})}catch(_){}return;
  }
  if(act==='openmon'){const x=state.profile.collection.find(m=>m.uid===el.dataset.uid);if(x)openModal(detailHTML(x,state.profile));return}
  if(act==='champion'){await action('/api/pokemon-adventure/champion',{pokemon:el.dataset.uid},d=>{toast(`${d.champion.name} agora é seu parceiro principal.`);closeModal();render()});return}
  if(act==='evolve'){await action('/api/pokemon-adventure/evolve',{pokemon:el.dataset.uid},d=>{toast(`Evoluiu para ${d.pokemon.name}!`);closeModal();render()});return}
  if(act==='train'){await action('/api/pokemon-adventure/train',{pokemon:el.dataset.uid,focus:el.dataset.focus||'balanced',mode:el.dataset.mode||'standard'},d=>{toast(`${d.pokemon.name} ganhou ${d.xp} XP${(d.goldsCost||d.stardustCost)?` · -${(d.goldsCost||d.stardustCost)}✨`:''}.`);closeModal();render()});return}
  if(act==='feed'){await action('/api/pokemon-adventure/feed',{pokemon:el.dataset.uid,berry:el.dataset.berry},d=>{toast(`${d.pokemon.name} adorou ${d.berry.label}!`);closeModal();render()});return}
  if(act==='plant'){await action('/api/pokemon-adventure/farm/plant',{plot:Number(el.dataset.plot),crop:el.dataset.crop},d=>{toast('Plantação iniciada!');render()});return}
  if(act==='harvest'){await action('/api/pokemon-adventure/farm/harvest',{plot:Number(el.dataset.plot)},d=>{toast(`${d.harvested.quantity}x ${d.harvested.label} colhidas!`);render()});return}
  if(act==='gold-buy'){await action('/api/pokemon-adventure/shop/stardust',{item:el.dataset.item},d=>{toast(`Comprado: ${d.item.label}`);render()});return}
  if(act==='research-buy'){await action('/api/pokemon-adventure/shop/research',{offer:el.dataset.offer},d=>{toast(`${d.pokemon.name} entrou na coleção!`);render()});return}
  if(act==='pix-buy'){await openPix(el.dataset.product);return}
  if(act==='copy-pix'){const t=$('#pkPixCode');if(t){try{await navigator.clipboard.writeText(t.value);toast('PIX copiado!')}catch(_){t.select();document.execCommand('copy');toast('PIX copiado!')}}return}
  if(act==='pix-status'){try{const d=await api('/api/pokemon-adventure/shop/pix/'+encodeURIComponent(el.dataset.tx));const box=$('#pkPixState');if(box)box.textContent=d.transaction.status==='approved'?'✅ Pagamento aprovado e item liberado.':`Status: ${d.transaction.status}`;if(d.transaction.status==='approved'){state.profile=d.profile||state.profile;render()}}catch(e){toast(e.message,'err')}return}
}
function input(e){const el=e.target;if(el.dataset.field==='query'){state.query=el.value;render()}if(el.dataset.field==='rarity'){state.rarity=el.value;render()}if(el.dataset.field==='bossPokemon'){state.bossPokemonUid=el.value;render()}}
function startClock(){clearInterval(state.timer);state.timer=setInterval(()=>{if(state.busy)return;$$('[data-ready-at]').forEach(el=>{const ready=Date.parse(el.dataset.readyAt)<=Date.now();el.textContent=ready?'PRONTO':timeLeft(el.dataset.readyAt);if(ready){const card=el.closest('.pk-chest');card?.classList.add('ready');const b=card?.querySelector('[data-action="box"]');if(b){b.disabled=false;b.className='pk-primary';b.textContent='Abrir agora'}}});},15000)}

document.addEventListener('click',e=>{click(e).catch(err=>console.warn('[Pokémon]',err.message))});document.addEventListener('input',input);document.addEventListener('change',input);$('#pkNotifBtn')?.addEventListener('click',openNotifications);boot();
})();
