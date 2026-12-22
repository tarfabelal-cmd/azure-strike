const PROFILE_KEY='azure-local-profile';
const CATALOG=[
  {id:'azure',name:'Azure',color:'#2f7bff',price:0},
  {id:'glacier',name:'Glacier',color:'#8be9ff',price:100},
  {id:'violet',name:'Violet',color:'#ae79ff',price:160},
  {id:'solar',name:'Solar',color:'#ffc34d',price:220}
];
const ACHIEVEMENTS=[
  ['First Contact','kills',1],['Sharp Start','kills',10],['Eliminator','kills',25],
  ['Veteran','kills',50],['Century','kills',100],['First Win','wins',1],
  ['Winning Ways','wins',5],['Champion','wins',10],['Legend','wins',25],
  ['First Drop','matches',1],['Regular','matches',5],['Committed','matches',10],
  ['Arena Expert','matches',25],['Arena Veteran','matches',50],
  ['Survivor','best_wave',1],['Wave Breaker','best_wave',5],
  ['Unstoppable','best_wave',10],['Last Stand','best_wave',15],
  ['Rising Star','level',5],['Elite','level',10],
  ['Precision','headshots',10],['Deadeye','headshots',50]
];
const DAILY=[
  ['Score 10 eliminations or targets','kills',10],
  ['Finish 3 matches','matches',3],
  ['Win a match','wins',1]
];
const numberFields=['xp','coins','kills','deaths','wins','matches','best_wave','shots','hits','headshots','playtime'];

function readProfile(){
  try{return JSON.parse(localStorage.getItem(PROFILE_KEY)||'null');}
  catch{return null;}
}
function saveProfile(profile){
  localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));
  return decorate(profile);
}
function blankProfile(id,name){
  return {id,name,xp:0,coins:0,kills:0,deaths:0,wins:0,matches:0,best_wave:0,
    equipped:'azure',shots:0,hits:0,headshots:0,playtime:0,owned:['azure'],
    daily:{date:new Date().toISOString().slice(0,10),kills:0,wins:0,matches:0}};
}
function decorate(profile){
  const result={...profile,level:1+Math.floor(profile.xp/500)};
  result.achievements=ACHIEVEMENTS.map(([name,field,target])=>({
    name,progress:Math.min(target,result[field]),target,complete:result[field]>=target
  }));
  return result;
}
function currentProfile(id){
  const saved=readProfile();
  if(!saved||saved.id!==id)return blankProfile(id,'Pilot');
  for(const field of numberFields)saved[field]=Number(saved[field])||0;
  saved.owned=Array.isArray(saved.owned)?saved.owned:['azure'];
  saved.daily=saved.daily||{date:new Date().toISOString().slice(0,10),kills:0,wins:0,matches:0};
  if(saved.daily.date!==new Date().toISOString().slice(0,10))
    saved.daily={date:new Date().toISOString().slice(0,10),kills:0,wins:0,matches:0};
  return saved;
}
function dailyResult(profile){
  const daily=profile.daily;
  return {date:daily.date,challenges:DAILY.map(([name,key,target])=>({
    name,progress:Math.min(daily[key],target),target,complete:daily[key]>=target
  }))};
}

export function localProfileRequest(path,data){
  if(path==='/api/shop')return CATALOG;
  const profileMatch=path.match(/^\/api\/profile\/([^?]+)$/);
  if(profileMatch)return decorate(currentProfile(decodeURIComponent(profileMatch[1])));
  if(path==='/api/profile'&&data){
    const profile=currentProfile(data.id);
    profile.name=String(data.name||'Pilot').trim().slice(0,20)||'Pilot';
    return saveProfile(profile);
  }
  const profile=currentProfile(data?.player_id||
    new URLSearchParams(path.split('?')[1]||'').get('player_id')||
    localStorage.getItem('azure-player-id')||'');
  if(path==='/api/match-result'&&data){
    if(data.hits>data.shots||data.headshots>data.hits)throw new Error('Invalid accuracy statistics');
    const xp=data.kills*25+(data.won?100:25)+data.wave*10;
    const coins=data.kills*5+(data.won?30:10)+data.wave*2;
    profile.xp+=xp;profile.coins+=coins;profile.kills+=data.kills;profile.deaths+=data.deaths;
    profile.wins+=Number(Boolean(data.won));profile.matches+=1;
    profile.best_wave=Math.max(profile.best_wave,data.wave);
    profile.shots+=data.shots;profile.hits+=data.hits;profile.headshots+=data.headshots;
    profile.playtime+=data.playtime;
    profile.daily.kills+=data.kills;profile.daily.wins+=Number(Boolean(data.won));profile.daily.matches+=1;
    return {profile:saveProfile(profile),xp_earned:xp,coins_earned:coins};
  }
  if(path==='/api/shop/buy'&&data){
    const item=CATALOG.find(entry=>entry.id===data.item_id);
    if(!item)throw new Error('Item not found');
    if(profile.owned.includes(item.id))throw new Error('Already owned');
    if(profile.coins<item.price)throw new Error('Not enough coins');
    profile.coins-=item.price;profile.owned.push(item.id);
    return saveProfile(profile);
  }
  if(path==='/api/shop/equip'&&data){
    if(!profile.owned.includes(data.item_id))throw new Error('Item not owned');
    profile.equipped=data.item_id;
    return saveProfile(profile);
  }
  if(path.startsWith('/api/daily?'))return dailyResult(profile);
  if(path.startsWith('/api/leaderboard?')){
    return [{name:profile.name,kills:profile.kills,wins:profile.wins,best_wave:profile.best_wave,xp:profile.xp}];
  }
  throw new Error(`Unsupported local request: ${path}`);
}
