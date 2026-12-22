import {MAPS} from './maps.js?v=2';
import {Game} from './game.js?v=2';
import {AudioFX} from './audio.js';
import {Network} from './net.js';
import {localProfileRequest} from './local-profile.js';

const $=id=>document.getElementById(id);
const STATIC_DEPLOYMENT=location.hostname.endsWith('.github.io');
const audio=new AudioFX();
const defaults={sensitivity:1,fov:80,quality:'medium',volume:.35,invert:false,headbob:true,autoReload:true};
let saved={};
try{saved=JSON.parse(localStorage.getItem('azure-settings')||'{}');}catch{localStorage.removeItem('azure-settings');}
const settings={...defaults,...saved};
let playerId=localStorage.getItem('azure-player-id');
if(!playerId){
  const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  playerId=`${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  localStorage.setItem('azure-player-id',playerId);
}
let profile=null, mapIndex=0, game=null, catalog=[];
let network=null, lobby=null, matchSetup=null, latestState=null;
const toast=message=>{const el=$('toast');el.textContent=message;el.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),4000);};
async function request(path,data){
  if(STATIC_DEPLOYMENT)return localProfileRequest(path,data);
  const res=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
  if(!res.ok){let detail;try{detail=(await res.json()).detail;}catch{detail=res.statusText;}throw new Error(typeof detail==='string'?detail:`Request failed (${res.status})`);}
  return res.json();
}
function refreshProfile(){
  if(!profile)return;
  $('profile-level').textContent=`LVL ${profile.level}`;$('profile-coins').textContent=`${profile.coins} CREDITS`;
  $('player-name').value=profile.name;
}
function applyProfile(next){
  const already=new Set((profile?.achievements||[]).filter(a=>a.complete).map(a=>a.name));
  const unlocked=(next.achievements||[]).filter(a=>a.complete && !already.has(a.name));
  profile=next;refreshProfile();
  if(unlocked.length)toast(`Achievement unlocked: ${unlocked[0].name}${unlocked.length>1?` (+${unlocked.length-1} more)`:''}`);
}
async function saveProfile(){
  const name=$('player-name').value.trim().slice(0,20);
  if(!name){toast('Choose a player name.');if(profile)$('player-name').value=profile.name;return;}
  try{profile=await request('/api/profile',{id:playerId,name});localStorage.setItem('azure-player-name',name);refreshProfile();}
  catch(e){toast(`Profile: ${e.message}`);}
}
function show(screen){
  document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('hidden',el.id!==screen));
}
function updateMap(){
  const map=MAPS[mapIndex];$('map-count').textContent=`MAP ${String(mapIndex+1).padStart(2,'0')} / 08`;
  $('map-name').textContent=map.name;$('map-description').textContent=map.description;
  document.querySelector('.map-number').textContent=String(mapIndex+1).padStart(2,'0');
}
function num(id,min,max){return Math.max(min,Math.min(max,Number.parseInt($(id).value,10)||min));}
function start(mode,extra={}){
  if(!profile){toast('Profile unavailable. Start the server and reload this page.');return;}
  audio.start();
  $('shell').classList.add('hidden');$('game-view').classList.remove('hidden');$('hud').classList.remove('hidden');
  $('killfeed').textContent='';$('announcement').textContent='';
  try{
    game=new Game({mode,map:mapIndex,bots:num('bots',1,11),difficulty:$('difficulty').value,score:num('score-limit',1,100),time:num('time-limit',1,30),infiniteAmmo:true,...extra},settings,audio,finish);
    game.lock();
    if(mode==='online'){if(latestState)game.networkState(latestState);network.send({type:'deploy'});}
  }catch(e){$('shell').classList.remove('hidden');$('game-view').classList.add('hidden');$('hud').classList.add('hidden');console.error(e);toast('Could not start 3D rendering: '+e.message);}
}
async function finish(result){
  game=null;$('game-view').classList.add('hidden');$('hud').classList.add('hidden');$('shell').classList.remove('hidden');show('result');
  $('result-title').textContent=result.won?'MISSION COMPLETE':'MATCH COMPLETE';
  $('result-info').textContent=`Eliminations ${result.kills} · Deaths ${result.deaths} · Accuracy ${result.shots?Math.round(result.hits/result.shots*100):0}% · Headshots ${result.headshots}${result.wave?` · Wave ${result.wave}`:''}`;
  if(result.online){
    if(network){network.close();network=null;}
    const data=result.onlineResult;
    if(data?.saved && data.reward){applyProfile(data.reward.profile);$('result-reward').textContent=`+${data.reward.xp_earned} XP · +${data.reward.coins_earned} credits`;}
    else $('result-reward').textContent=data?'The server could not save this result.':'You left before match completion; no result was recorded.';
    lobby=null;matchSetup=null;latestState=null;return;
  }
  $('result-reward').textContent='Saving results…';
  try{
    const data=await request('/api/match-result',{player_id:playerId,kills:result.kills,deaths:result.deaths,wave:result.wave,won:result.won,shots:result.shots,hits:result.hits,headshots:result.headshots,playtime:result.playtime});
    applyProfile(data.profile);$('result-reward').textContent=`+${data.xp_earned} XP · +${data.coins_earned} credits`;
  }catch(e){$('result-reward').textContent=`Results could not be saved: ${e.message}`;}
}
function leaveRoom(){
  if(network){network.close();network=null;}
  lobby=null;matchSetup=null;latestState=null;$('room-lobby').classList.add('hidden');$('room-connect').classList.remove('hidden');$('room-status').textContent='';
}
function roomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes,b=>chars[b%chars.length]).join('');
}
function renderLobby(data){
  lobby=data;$('room-code').textContent=data.code;$('room-connect').classList.add('hidden');$('room-lobby').classList.remove('hidden');
  const host=data.host===playerId,me=data.players.find(p=>p.id===playerId);
  $('room-role').textContent=host?'YOU ARE HOST':'GUEST';
  $('room-map').value=String(data.map);$('room-score').value=data.score_limit;$('room-time').value=data.minutes;
  for(const id of ['room-map','room-score','room-time'])$(id).disabled=!host;
  $('room-start').disabled=!host;$('room-ready').disabled=host;
  $('room-ready').textContent=me?.ready?'NOT READY':'READY';
  $('room-players').replaceChildren(...data.players.map(p=>{
    const row=document.createElement('div'),name=document.createElement('span'),status=document.createElement('span');row.className='room-player';
    name.textContent=p.name+(p.id===data.host?' · HOST':'');status.textContent=p.connected?(p.id===data.host?'HOST':p.ready?'READY':'NOT READY'):'RECONNECTING';
    row.append(name,status);return row;
  }));
}
function appendChat(data){
  const line=document.createElement('div');line.textContent=`${data.name}: ${data.text}`;
  $('room-chat').append(line);while($('room-chat').childNodes.length>100)$('room-chat').firstChild.remove();
  $('room-chat').scrollTop=$('room-chat').scrollHeight;
}
function connectRoom(code,create){
  if(!profile){toast('Profile unavailable. Start the server and reload.');return;}
  if(!/^[A-Z2-9]{5}$/.test(code)){toast('Enter a five-character room code using letters or digits 2–9.');return;}
  leaveRoom();$('room-chat').replaceChildren();$('room-status').textContent='Connecting…';
  network=new Network({code,id:playerId,name:profile.name,create,handlers:{
    status:message=>{$('room-status').textContent=message;if(game && message.startsWith('Disconnected'))toast(message);},
    error:message=>{$('room-status').textContent=message;toast(message);},
    ping:ms=>{$('room-role').dataset.ping=ms;},
    disconnected:()=>{if(game?.online)game.finish(false);else leaveRoom();},
    lobby:data=>renderLobby(data),
    start:data=>{matchSetup=data;if(!game)show('deploy');else if(data.reconnected)toast('Reconnected to match.');},
    state:data=>{latestState=data;if(game?.online)game.networkState(data);},
    event:data=>{if(data.type==='chat')appendChat(data);else if(game?.online)game.networkEvent(data);},
    end:data=>{
      if(game?.online)game.finish(data.winner===playerId,data);
      else {const self=data.board.find(p=>p.id===playerId)||{kills:0,deaths:0,shots:0,hits:0,headshots:0};finish({online:true,onlineResult:data,won:data.winner===playerId,kills:self.kills,deaths:self.deaths,shots:self.shots,hits:self.hits,headshots:self.headshots,wave:0});}
    }
  }});
  network.connect();
}
function sendRoomConfig(){if(network && lobby?.host===playerId)network.send({type:'config',map:num('room-map',0,7),score_limit:num('room-score',1,100),minutes:num('room-time',1,30)});}
async function renderShop(){
  const el=$('shop-items');el.replaceChildren();
  try{
    catalog=await request('/api/shop');
    for(const item of catalog){
      const card=document.createElement('article');
      const swatch=document.createElement('div');swatch.className='swatch';swatch.style.setProperty('--swatch',item.color);
      const title=document.createElement('h2');title.textContent=item.name;
      const note=document.createElement('p');note.textContent=profile.equipped===item.id?'EQUIPPED':profile.owned.includes(item.id)?'OWNED':`${item.price} CREDITS`;
      const button=document.createElement('button');button.textContent=profile.equipped===item.id?'EQUIPPED':profile.owned.includes(item.id)?'EQUIP':'BUY';
      button.disabled=profile.equipped===item.id;
      button.addEventListener('click',async()=>{
        button.disabled=true;
        try{profile=await request(profile.owned.includes(item.id)?'/api/shop/equip':'/api/shop/buy',{player_id:playerId,item_id:item.id});refreshProfile();await renderShop();}
        catch(e){toast(e.message);button.disabled=false;}
      });
      card.append(swatch,title,note,button);el.append(card);
    }
  }catch(e){el.textContent=`Shop unavailable: ${e.message}`;}
}
async function renderProgress(){
  if(!profile){toast('Profile unavailable.');return;}
  const entries=[['LEVEL',profile.level],['TOTAL XP',profile.xp],['ELIMINATIONS',profile.kills],['DEATHS',profile.deaths],['K / D',(profile.kills/Math.max(1,profile.deaths)).toFixed(2)],['ACCURACY',`${profile.shots?Math.round(profile.hits/profile.shots*100):0}%`],['HEADSHOTS',profile.headshots],['PLAYTIME',`${Math.floor(profile.playtime/60)} MIN`],['WINS',profile.wins],['MATCHES',profile.matches],['BEST WAVE',profile.best_wave]];
  $('stats').replaceChildren(...entries.map(([label,value])=>{const div=document.createElement('div'),strong=document.createElement('strong'),span=document.createElement('span');strong.textContent=value;span.textContent=label;div.append(strong,span);return div;}));
  $('achievements').replaceChildren(...profile.achievements.map(challengeCard));
  try{const data=await request(`/api/daily?player_id=${encodeURIComponent(playerId)}`);$('daily-date').textContent=data.date+' UTC';$('daily-challenges').replaceChildren(...data.challenges.map(challengeCard));}
  catch(e){$('daily-challenges').textContent=`Daily challenges unavailable: ${e.message}`;}
  await renderLeaderboard();
}
function challengeCard(item){
  const div=document.createElement('div'),name=document.createElement('strong'),progress=document.createElement('span');
  div.className='achievement'+(item.complete?' complete':'');name.textContent=item.name;
  progress.textContent=item.complete?'COMPLETED':`${item.progress} / ${item.target}`;
  div.append(name,progress);return div;
}
async function renderLeaderboard(){
  const board=$('leaderboard');board.textContent='Loading…';
  try{const rows=await request(`/api/leaderboard?sort=${encodeURIComponent($('leader-sort').value)}`);board.replaceChildren(...rows.map((row,i)=>{const div=document.createElement('div');div.className='leader-row';const left=document.createElement('span'),right=document.createElement('span');left.textContent=`${i+1}. ${row.name}`;right.textContent=`${row.xp} XP · ${row.kills} eliminations · wave ${row.best_wave}`;div.append(left,right);return div;}));}
  catch(e){board.textContent=`Leaderboard unavailable: ${e.message}`;}
}
for(const key of Object.keys(defaults)){
  const el=$(key);if(el.type==='checkbox')el.checked=Boolean(settings[key]);else el.value=settings[key];
  el.addEventListener('input',()=>{
    settings[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
    audio.volume=settings.volume;localStorage.setItem('azure-settings',JSON.stringify(settings));
  });
}
audio.volume=settings.volume;
$('quick').addEventListener('click',()=>start('arena'));$('survival').addEventListener('click',()=>start('survival'));$('training').addEventListener('click',()=>start('training'));
$('online-open').disabled=STATIC_DEPLOYMENT;
$('online-open').title=STATIC_DEPLOYMENT?'Online rooms require the self-hosted server.':'';
if(STATIC_DEPLOYMENT){
  $('online-open').textContent='ONLINE · LOCAL SERVER ONLY';
  document.querySelector('#progress .leader-heading h2').textContent='LOCAL LEADERBOARD';
  document.querySelector('footer span').textContent='AZURE STRIKE / WEB BUILD';
}
$('online-open').addEventListener('click',()=>show('online'));
$('create-room').addEventListener('click',()=>connectRoom(roomCode(),true));
$('join-room').addEventListener('click',()=>connectRoom($('room-code-input').value.trim().toUpperCase(),false));
$('room-ready').addEventListener('click',()=>{const me=lobby?.players.find(p=>p.id===playerId);network?.send({type:'ready',ready:!me?.ready});});
$('room-start').addEventListener('click',()=>network?.send({type:'start'}));
$('room-leave').addEventListener('click',leaveRoom);
$('online-back').addEventListener('click',()=>{leaveRoom();show('home');});
$('deploy-leave').addEventListener('click',()=>{leaveRoom();show('home');});
$('deploy-button').addEventListener('click',()=>{
  if(!network || !matchSetup){toast('Room connection unavailable.');return;}
  const self=(latestState?.players||matchSetup.players).find(p=>p.id===playerId);
  start('online',{map:matchSetup.map,score:matchSetup.score_limit,time:matchSetup.minutes,network,playerId,initialSelf:self});
});
for(let i=0;i<8;i++){const option=document.createElement('option');option.value=i;option.textContent=MAPS[i].name;$('room-map').append(option);}
for(const id of ['room-map','room-score','room-time'])$(id).addEventListener('change',sendRoomConfig);
$('chat-form').addEventListener('submit',e=>{e.preventDefault();const input=$('chat-input');if(input.value.trim())network?.send({type:'chat',text:input.value});input.value='';});
$('leader-sort').addEventListener('change',renderLeaderboard);
$('map-prev').addEventListener('click',()=>{mapIndex=(mapIndex+7)%8;updateMap();});
$('map-next').addEventListener('click',()=>{mapIndex=(mapIndex+1)%8;updateMap();});
$('player-name').addEventListener('change',saveProfile);
document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>{
  const screen=button.dataset.open;if((screen==='shop'||screen==='progress')&&!profile){toast('Profile unavailable.');return;}
  show(screen);if(screen==='shop')renderShop();if(screen==='progress')renderProgress();
}));
document.querySelectorAll('.back:not(#online-back)').forEach(button=>button.addEventListener('click',()=>show('home')));
$('result-back').addEventListener('click',()=>show('home'));
document.addEventListener('keydown',e=>{if(game)return;if(e.code==='Escape'){if(network)leaveRoom();show('home');}if(!$('home').classList.contains('hidden') && e.target.tagName!=='INPUT' && e.target.tagName!=='SELECT'){if(e.code==='ArrowLeft')$('map-prev').click();if(e.code==='ArrowRight')$('map-next').click();}});
updateMap();$('player-name').value=localStorage.getItem('azure-player-name')||'Pilot';saveProfile();
