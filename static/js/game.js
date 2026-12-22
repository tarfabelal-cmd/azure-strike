import * as THREE from 'three';
import {makeMap,blocked} from './maps.js?v=2';
import {createCharacter,CLASSES} from './character.js';
import {WEAPONS,createViewmodel} from './weapons.js?v=2';

const $=id=>document.getElementById(id);
const clamp=THREE.MathUtils.clamp;
const choices=['damage','health','ammo','speed'];

export class Game {
  constructor(options,settings,audio,onEnd) {
    this.options=options; this.settings=settings; this.audio=audio; this.onEnd=onEnd;
    this.online=options.mode==='online';this.network=options.network;this.remotes=new Map();this.onlineAlive=true;this.moveClock=0;this.lastAmmoSync=0;this.mapClock=0;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(settings.fov,innerWidth/innerHeight,.1,120);
    this.scene.add(this.camera);
    this.renderer=new THREE.WebGLRenderer({antialias:settings.quality!=='low',powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='low'?1:1.5));
    this.renderer.setSize(innerWidth,innerHeight);
    this.renderer.shadowMap.enabled=settings.quality==='high';
    $('game-view').appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xc9eaff,0x44404d,2.1));
    const sun=new THREE.DirectionalLight(0xffe6c6,2.6);
    sun.position.set(12,30,10);sun.castShadow=this.renderer.shadowMap.enabled;
    sun.shadow.mapSize.set(1024,1024); Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32});
    this.scene.add(sun);
    this.map=makeMap(this.scene,options.mode==='training'?8:options.map);
    this.model=createViewmodel(this.camera);
    this.ray=new THREE.Raycaster(); this.clock=new THREE.Clock();
    this.keys={};this.yaw=0;this.pitch=0;this.y=1.65;this.vy=0;this.health=100;this.maxHealth=100;this.shield=50;
    this.invulnerable=2;this.damageSince=0;this.kills=0;this.deaths=0;this.shots=0;this.hits=0;this.headshots=0;
    this.score=0;this.wave=0;this.remaining=options.mode==='training'?60:options.time*60;
    this.speedMultiplier=1;this.damageMultiplier=1;this.elapsed=0;this.cooldown=0;this.reloadLeft=0;
    this.weaponIndex=2;this.ammo=WEAPONS.map(w=>({mag:w.mag,reserve:w.reserve}));
    this.bots=[];this.effects=[];this.projectiles=[];this.pickups=[];this.ended=false;this.paused=false;this.upgrading=false;
    this.handlers=[];this.spawnPlayer();
    if(this.online && options.initialSelf){this.camera.position.set(options.initialSelf.x,options.initialSelf.y,options.initialSelf.z);this.y=options.initialSelf.y;}
    if(options.mode==='survival') this.nextWave(); else if(!this.online)this.createEnemies(options.mode==='training'?6:options.bots);
    if(options.mode!=='training') this.createPickups();
    this.bind(); this.updateHUD(); this.frame=requestAnimationFrame(()=>this.animate());
  }
  listen(target,event,fn,opts){target.addEventListener(event,fn,opts);this.handlers.push([target,event,fn,opts]);}
  bind(){
    this.listen(document,'keydown',e=>{
      if(this.ended)return;
      this.keys[e.code]=true;
      if(['Space','Tab'].includes(e.code))e.preventDefault();
      if(e.code==='Escape' && document.pointerLockElement!==this.renderer.domElement && !this.upgrading) this.togglePause();
      if(this.paused || this.upgrading)return;
      if(e.code==='KeyR')this.reload();
      if(/^Digit[1-7]$/.test(e.code))this.switchWeapon(Number(e.code.slice(-1))-1);
      if(e.code==='Space' && this.y<=1.66 && !this.vy)this.vy=6.7;
      if(e.code==='Tab')$('scoreboard').classList.remove('hidden');
    });
    this.listen(document,'keyup',e=>{this.keys[e.code]=false;if(e.code==='Tab')$('scoreboard').classList.add('hidden');});
    this.listen(document,'mousemove',e=>{
      if(document.pointerLockElement!==this.renderer.domElement || this.paused)return;
      const sensitivity=this.settings.sensitivity*.0015*(this.keys.MouseRight ? .65 : 1);
      this.yaw-=e.movementX*sensitivity;this.pitch=clamp(this.pitch-e.movementY*sensitivity*(this.settings.invert?-1:1),-1.48,1.48);
    });
    this.listen(this.renderer.domElement,'mousedown',e=>{
      if(e.button===0)this.keys.MouseLeft=true;
      if(e.button===2)this.keys.MouseRight=true;
      if(!this.paused && !this.upgrading && document.pointerLockElement!==this.renderer.domElement)this.lock();
    });
    this.listen(document,'mouseup',e=>{if(e.button===0)this.keys.MouseLeft=false;if(e.button===2)this.keys.MouseRight=false;});
    this.listen(this.renderer.domElement,'contextmenu',e=>e.preventDefault());
    this.listen(document,'wheel',e=>{if(!this.paused)this.switchWeapon((this.weaponIndex+(e.deltaY>0?1:6))%7);},{passive:true});
    this.listen(document,'pointerlockchange',()=>{
      if(!this.ended && document.pointerLockElement!==this.renderer.domElement && !this.upgrading) {
        this.keys={};this.paused=true;this.showPause();
      }
    });
    this.listen(document,'visibilitychange',()=>{
      if(document.hidden && !this.ended){this.keys={};this.paused=true;this.showPause();if(document.pointerLockElement)document.exitPointerLock();}
    });
    this.listen(window,'resize',()=>{
      this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);
    });
    this.listen($('resume'),'click',()=>this.resume());
    this.listen($('leave'),'click',()=>this.finish(false));
    for(const choice of choices)this.listen($('upgrade-'+choice),'click',()=>this.upgrade(choice));
  }
  lock(){
    const result=this.renderer.domElement.requestPointerLock();
    if(result && result.catch) result.catch(()=>{this.paused=true;this.showPause();$('pause-note').textContent='Pointer lock was denied. Click Resume to try again.';});
  }
  showPause(){$('pause').classList.remove('hidden');if(this.online)$('pause-note').textContent='The online match continues while this menu is open.';}
  togglePause(){if(this.paused)this.resume();else{this.paused=true;this.showPause();if(document.pointerLockElement)document.exitPointerLock();}}
  resume(){this.paused=false;$('pause').classList.add('hidden');$('pause-note').textContent='';this.lock();}
  spawnPlayer(){
    const [x,z]=this.map.spawns[0];this.camera.position.set(x,1.65,z);this.y=1.65;this.vy=0;this.invulnerable=2;
  }
  createEnemies(count){
    for(let i=0;i<count;i++)this.spawnEnemy(i);
  }
  spawnEnemy(i,health=100,boss=false){
    const training=this.options.mode==='training';
    const root=training?this.makeTarget():createCharacter(CLASSES[(i+2)%CLASSES.length].color);
    const spawn=this.map.spawns[(i%7)+1];
    root.position.set(spawn[0]+(Math.random()-.5)*2,0,spawn[1]+(Math.random()-.5)*2);
    if(boss)root.scale.setScalar(1.45);
    this.scene.add(root);
    const bot={root,health,maxHealth:health,alive:true,cooldown:1+Math.random()*2,respawn:0,dir:Math.random()*6.28,turn:0,boss,training,origin:root.position.clone()};
    root.userData.bot=bot; this.bots.push(bot);
  }
  makeTarget(){
    const g=new THREE.Group(), post=new THREE.Mesh(new THREE.BoxGeometry(.12,1.2,.12),new THREE.MeshStandardMaterial({color:0x374a5c}));
    post.position.y=.6;g.add(post);
    const circle=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.12,24),new THREE.MeshStandardMaterial({color:0xecfaff}));
    circle.rotation.x=Math.PI/2;circle.position.y=1.45;g.add(circle);
    const center=new THREE.Mesh(new THREE.CylinderGeometry(.20,.20,.14,24),new THREE.MeshStandardMaterial({color:0xee5365}));
    center.rotation.x=Math.PI/2;center.position.y=1.45;g.add(center);return g;
  }
  createPickups(){
    for(const [i,[x,z]] of [[-24,-20],[-24,20],[24,-20],[24,20]].entries()){
      const type=['health','shield','ammo','health'][i], color=type==='health'?0x74ffce:type==='shield'?0x4ab7ff:0xffda73;
      const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.45),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.7}));
      mesh.position.set(x,.85,z);this.scene.add(mesh);this.pickups.push({mesh,type,cooldown:0});
    }
  }
  nextWave(){
    for(const bot of this.bots){
      this.scene.remove(bot.root);
      bot.root.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material)(Array.isArray(obj.material)?obj.material:[obj.material]).forEach(m=>m.dispose());});
    }
    this.wave++;this.bots=[];
    const count=Math.min(3+this.wave*2,16);
    for(let i=0;i<count;i++)this.spawnEnemy(i,65+this.wave*12,this.wave%5===0 && i===count-1);
    this.announce('WAVE '+this.wave);
  }
  upgrade(choice){
    if(!this.upgrading)return;
    if(choice==='damage')this.damageMultiplier+=.2;
    if(choice==='health'){this.maxHealth+=25;this.health=this.maxHealth;}
    if(choice==='ammo')this.ammo.forEach((a,i)=>a.reserve+=WEAPONS[i].mag*2);
    if(choice==='speed')this.speedMultiplier+=.12;
    this.upgrading=false;$('upgrades').classList.add('hidden');this.nextWave();this.lock();
  }
  switchWeapon(i){if(i===this.weaponIndex)return;this.weaponIndex=i;this.model.userData.select(i);this.reloadLeft=0;this.updateHUD();}
  reload(){
    const w=WEAPONS[this.weaponIndex],a=this.ammo[this.weaponIndex];
    if(w.melee || this.reloadLeft>0 || a.mag===w.mag || a.reserve<=0)return;
    this.reloadLeft=w.reload;this.audio.tone(350,.14,'triangle');
    if(this.online)this.network.send({type:'reload',weapon:this.weaponIndex});
  }
  shoot(){
    const w=WEAPONS[this.weaponIndex],a=this.ammo[this.weaponIndex];
    if(this.cooldown>0 || this.reloadLeft>0)return;
    if(!w.melee && a.mag<=0){if(this.settings.autoReload)this.reload();return;}
    this.cooldown=1/w.rate;if(!w.melee && !(this.options.mode==='training' && this.options.infiniteAmmo))a.mag--;
    this.shots++;this.audio.shoot();this.model.position.z=.12;this.model.userData.fire();
    if(this.online)this.network.send({type:'shoot',weapon:this.weaponIndex,direction:this.camera.getWorldDirection(new THREE.Vector3()).toArray()});
    if(w.name==='Rocket Launcher'){this.launchRocket();this.updateHUD();return;}
    let hit=false;
    for(let p=0;p<(w.pellets||1);p++){
      const dir=new THREE.Vector3((Math.random()-.5)*w.spread,(Math.random()-.5)*w.spread,-1).normalize().applyQuaternion(this.camera.quaternion);
      this.ray.set(this.camera.position,dir);this.ray.far=w.range;
      const objects=[this.map.groundMesh,...this.map.colliders.map(c=>c.mesh),...this.bots.filter(b=>b.alive).map(b=>b.root)];
      const impacts=this.ray.intersectObjects(objects,true);
      const end=impacts.length?impacts[0].point:this.camera.position.clone().addScaledVector(dir,w.range);
      this.tracer(end);
      if(!impacts.length)continue;
      let obj=impacts[0].object;while(obj && !obj.userData.bot)obj=obj.parent;
      const bot=obj?.userData.bot;
      if(bot && bot.alive){
        const head=impacts[0].point.y>1.47 && !bot.training;
        if(!hit){this.hits++;if(head)this.headshots++;hit=true;this.audio.hit();this.hitmarker(head);}
        bot.health-=w.damage*this.damageMultiplier*(head?1.5:1);
        if(bot.health<=0)this.kill(bot);
      }
    }
    this.updateHUD();
  }
  launchRocket(){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),new THREE.MeshStandardMaterial({color:0xff9a55,emissive:0xff4b12,emissiveIntensity:2}));
    mesh.position.copy(this.camera.position);
    const direction=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion);
    this.scene.add(mesh);this.projectiles.push({mesh,direction,distance:0});
  }
  updateProjectiles(dt){
    for(let i=this.projectiles.length-1;i>=0;i--){
      const rocket=this.projectiles[i],step=28*dt;
      this.ray.set(rocket.mesh.position,rocket.direction);this.ray.far=step;
      const objects=[this.map.groundMesh,...this.map.colliders.map(c=>c.mesh),...this.bots.filter(b=>b.alive).map(b=>b.root)];
      const impact=this.ray.intersectObjects(objects,true)[0];
      if(impact)rocket.mesh.position.copy(impact.point);
      else rocket.mesh.position.addScaledVector(rocket.direction,step);
      rocket.distance+=step;
      if(impact || rocket.distance>55){
        const point=rocket.mesh.position.clone();this.scene.remove(rocket.mesh);rocket.mesh.geometry.dispose();rocket.mesh.material.dispose();this.projectiles.splice(i,1);
        const burst=new THREE.Mesh(new THREE.SphereGeometry(1.1,10,8),new THREE.MeshBasicMaterial({color:0xffa45b,transparent:true,opacity:.45,wireframe:true}));
        burst.position.copy(point);this.scene.add(burst);this.effects.push({object:burst,life:.2});
        let hit=false;
        for(const bot of this.bots){
          if(!bot.alive)continue;
          const center=bot.root.position.clone().add(new THREE.Vector3(0,1,0)),dist=center.distanceTo(point);
          if(dist<3.5){
            if(!hit){hit=true;this.hits++;this.audio.hit();this.hitmarker(false);}
            bot.health-=65*this.damageMultiplier*(1-dist/7);
            if(bot.health<=0)this.kill(bot);
            if(this.ended)return;
          }
        }
      }
    }
  }
  tracer(end){
    const start=this.camera.position.clone().add(new THREE.Vector3(.2,-.18,-.4).applyQuaternion(this.camera.quaternion));
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([start,end]),new THREE.LineBasicMaterial({color:0x8beaff,transparent:true,opacity:.8}));
    this.scene.add(line);this.effects.push({object:line,life:.07});
  }
  hitmarker(head){
    const el=$('hitmarker');el.textContent=head?'✕ HEADSHOT':'✕';el.classList.remove('hidden');
    clearTimeout(this.hitTimer);this.hitTimer=setTimeout(()=>el.classList.add('hidden'),180);
  }
  kill(bot){
    bot.alive=false;bot.root.visible=false;this.kills++;this.score++;
    $('killfeed').textContent=this.options.mode==='training'?'TARGET HIT':'YOU  /  ELIMINATION';
    if(this.options.mode==='arena'){bot.respawn=3;if(this.score>=this.options.score)this.finish(true);}
    else if(this.options.mode==='training')bot.respawn=1;
    else if(this.bots.every(b=>!b.alive)){
      this.upgrading=true;this.keys={};$('upgrades').classList.remove('hidden');if(document.pointerLockElement)document.exitPointerLock();
    }
  }
  damage(amount){
    if(this.invulnerable>0)return;
    const absorbed=Math.min(this.shield,amount);this.shield-=absorbed;this.health-=amount-absorbed;this.damageSince=0;
    $('damage').classList.remove('hidden');clearTimeout(this.damageTimer);this.damageTimer=setTimeout(()=>$('damage').classList.add('hidden'),180);
    if(this.health<=0){
      this.deaths++;
      if(this.options.mode==='survival'){this.finish(false);return;}
      this.health=this.maxHealth;this.shield=50;this.spawnPlayer();this.announce('RESPAWNED');
    }
    this.updateHUD();
  }
  announce(text){$('announcement').textContent=text;clearTimeout(this.announceTimer);this.announceTimer=setTimeout(()=>$('announcement').textContent='',1800);}
  updatePlayer(dt){
    this.camera.rotation.order='YXZ';this.camera.rotation.y=this.yaw;this.camera.rotation.x=this.pitch;
    const f=(this.keys.KeyW?1:0)-(this.keys.KeyS?1:0),s=(this.keys.KeyD?1:0)-(this.keys.KeyA?1:0);
    const velocity=new THREE.Vector3(s,0,-f);if(velocity.lengthSq())velocity.normalize();
    velocity.applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);
    const crouch=this.keys.ControlLeft || this.keys.KeyC;
    const speed=(crouch?3.2:this.keys.ShiftLeft?8:5.5)*this.speedMultiplier;
    const dx=velocity.x*speed*dt,dz=velocity.z*speed*dt,p=this.camera.position;
    if(!blocked(p.x+dx,p.z,.4,this.map.colliders))p.x+=dx;
    if(!blocked(p.x,p.z+dz,.4,this.map.colliders))p.z+=dz;
    this.vy-=17*dt;this.y+=this.vy*dt;
    const eye=crouch?1.15:1.65;
    if(this.y<=eye){this.y=eye;this.vy=0;}
    p.y=this.y+(this.settings.headbob && velocity.lengthSq() && this.vy===0?Math.sin(this.elapsed*11)*.035:0);
    this.invulnerable=Math.max(0,this.invulnerable-dt);this.damageSince+=dt;
    if(!this.online && this.damageSince>6)this.shield=Math.min(50,this.shield+dt*5);
    const wantedFov=this.keys.MouseRight?this.settings.fov*.7:this.settings.fov;
    this.camera.fov=THREE.MathUtils.lerp(this.camera.fov,wantedFov,Math.min(1,dt*10));this.camera.updateProjectionMatrix();
    this.model.position.z=THREE.MathUtils.lerp(this.model.position.z,0,Math.min(1,dt*10));
    this.model.position.x=this.settings.headbob?Math.sin(this.elapsed*7)*.006*velocity.length():0;
    const reloadDuration=WEAPONS[this.weaponIndex].reload;
    const reloadMotion=this.reloadLeft>0 && reloadDuration?Math.sin(Math.PI*(1-this.reloadLeft/reloadDuration)):0;
    this.model.userData.update(dt,Boolean(this.keys.MouseRight),Boolean(this.keys.ShiftLeft),reloadMotion,this.elapsed,velocity.lengthSq()>0);
  }
  canSee(bot){
    const start=bot.root.position.clone().add(new THREE.Vector3(0,1.5,0));
    const delta=this.camera.position.clone().sub(start);this.ray.set(start,delta.clone().normalize());this.ray.far=delta.length();
    return this.ray.intersectObjects(this.map.colliders.map(c=>c.mesh),false).length===0;
  }
  updateBots(dt){
    const diff={easy:[.55,3],normal:[.72,2],hard:[.85,1.4],insane:[.94,.9]}[this.options.difficulty];
    for(const b of this.bots){
      if(!b.alive){
        if(b.respawn>0 && (b.respawn-=dt)<=0){b.alive=true;b.health=b.maxHealth;b.root.visible=true;const sp=this.map.spawns[1+Math.floor(Math.random()*7)];b.root.position.set(sp[0],0,sp[1]);}
        continue;
      }
      if(b.training){b.root.position.x=b.origin.x+Math.sin(this.elapsed*1.1+b.origin.z)*3;continue;}
      const pos=b.root.position, delta=new THREE.Vector3().subVectors(this.camera.position,pos);delta.y=0;
      const distance=delta.length(); b.root.rotation.y=Math.atan2(delta.x,delta.z);
      const visible=distance<35 && this.canSee(b);b.cooldown-=dt;
      if(visible && b.cooldown<=0){
        b.cooldown=diff[1]*(.7+Math.random()*.6);
        if(Math.random()<diff[0])this.damage(b.boss?20:9);
      }
      b.turn-=dt;if(b.turn<=0){b.turn=1+Math.random()*2;b.dir=Math.random()*6.28;}
      let move;
      if(distance>9 && visible)move=delta.normalize();
      else if(visible)move=new THREE.Vector3(-delta.z,0,delta.x).normalize().multiplyScalar(Math.sin(this.elapsed+b.dir)>0?1:-1);
      else move=new THREE.Vector3(Math.sin(b.dir),0,Math.cos(b.dir));
      const v=move.multiplyScalar((2+this.wave*.05)*dt);
      if(!blocked(pos.x+v.x,pos.z,.45,this.map.colliders))pos.x+=v.x;else b.turn=0;
      if(!blocked(pos.x,pos.z+v.z,.45,this.map.colliders))pos.z+=v.z;else b.turn=0;
      b.root.userData.animate?.(this.elapsed,.5);
    }
  }
  updatePickups(dt){
    for(const p of this.pickups){
      if(this.online){p.mesh.rotation.y+=dt;p.mesh.position.y=.85+Math.sin(this.elapsed*3)*.15;continue;}
      if(p.cooldown>0){p.cooldown-=dt;if(p.cooldown<=0)p.mesh.visible=true;continue;}
      p.mesh.rotation.y+=dt;p.mesh.position.y=.85+Math.sin(this.elapsed*3)*.15;
      if(p.mesh.position.distanceTo(this.camera.position)<1.5){
        if(p.type==='health' && this.health>=this.maxHealth || p.type==='shield' && this.shield>=50)continue;
        if(p.type==='health')this.health=Math.min(this.maxHealth,this.health+40);
        if(p.type==='shield')this.shield=Math.min(50,this.shield+35);
        if(p.type==='ammo')this.ammo.forEach((a,i)=>a.reserve+=WEAPONS[i].mag);
        p.cooldown=18;p.mesh.visible=false;this.audio.pickup();this.announce(p.type.toUpperCase()+' PICKUP');
      }
    }
  }
  networkState(state){
    if(!this.online || this.ended)return;
    this.onlinePlayers=state.players;this.remaining=state.remaining;this.options.score=state.score_limit;
    const self=state.players.find(p=>p.id===this.options.playerId);
    if(self){
      this.onlineAlive=self.alive;this.health=self.hp;this.shield=self.shield;this.kills=self.kills;this.deaths=self.deaths;this.score=self.kills;this.shots=self.shots;this.hits=self.hits;this.headshots=self.headshots;
      if(self.deployed && self.alive && Math.hypot(self.x-this.camera.position.x,self.z-this.camera.position.z)>1.5){
        this.camera.position.set(self.x,self.y,self.z);this.y=self.y;this.vy=0;
      }
      if(!self.alive)$('announcement').textContent=`RESPAWNING IN ${Math.ceil(self.respawn)}`;
      else if($('announcement').textContent.startsWith('RESPAWNING'))$('announcement').textContent='';
    }
    if(state.inventory && performance.now()-this.lastAmmoSync>500){
      state.inventory.forEach((value,i)=>{if(this.ammo[i]){this.ammo[i].mag=value.mag;this.ammo[i].reserve=value.reserve;}});
      this.lastAmmoSync=performance.now();
    }
    if(state.pickups)state.pickups.forEach((available,i)=>{if(this.pickups[i])this.pickups[i].mesh.visible=available;});
    const ids=new Set();
    for(const player of state.players){
      if(player.id===this.options.playerId)continue;
      ids.add(player.id);
      let remote=this.remotes.get(player.id);
      if(!remote){const model=createCharacter(CLASSES[(player.slot+2)%CLASSES.length].color);this.scene.add(model);model.position.set(player.x,0,player.z);remote={model,target:new THREE.Vector3()};this.remotes.set(player.id,remote);}
      remote.target.set(player.x,Math.max(0,player.y-1.65),player.z);remote.yaw=player.yaw+Math.PI;
      remote.model.visible=player.connected && player.deployed && player.alive;
    }
    for(const [id,remote] of this.remotes)if(!ids.has(id)){
      this.scene.remove(remote.model);remote.model.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());});this.remotes.delete(id);
    }
    this.updateHUD();
  }
  networkEvent(event){
    if(!this.online || this.ended)return;
    if(event.type==='respawn'){
      this.camera.position.set(event.x,event.y,event.z);this.y=event.y;this.vy=0;this.onlineAlive=true;this.announce('DEPLOYED');
    }else if(event.type==='hit'){this.audio.hit();this.hitmarker(event.headshot);}
    else if(event.type==='pickup'){this.audio.pickup();this.announce(event.pickup.toUpperCase()+' PICKUP');}
    else if(event.type==='damaged'){
      $('damage').classList.remove('hidden');clearTimeout(this.damageTimer);this.damageTimer=setTimeout(()=>$('damage').classList.add('hidden'),180);
    }else if(event.type==='elimination')$('killfeed').textContent=`${event.killer}  /  ${event.victim}`;
    else if(event.type==='shot' && event.id!==this.options.playerId){
      const start=new THREE.Vector3(...event.origin),dir=new THREE.Vector3(...event.direction);
      this.ray.set(start,dir);this.ray.far=35;const hit=this.ray.intersectObjects(this.map.colliders.map(c=>c.mesh),false)[0];
      const end=hit?hit.point:start.clone().addScaledVector(dir,35);
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([start,end]),new THREE.LineBasicMaterial({color:0xffa995}));
      this.scene.add(line);this.effects.push({object:line,life:.07});
    }
  }
  updateMinimap(){
    const canvas=$('minimap'),ctx=canvas.getContext('2d'),size=canvas.width,scale=2.1,px=this.camera.position.x,pz=this.camera.position.z;
    ctx.clearRect(0,0,size,size);ctx.save();ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,Math.PI*2);ctx.clip();
    ctx.fillStyle='rgba(6,17,30,.88)';ctx.fillRect(0,0,size,size);
    ctx.fillStyle='#38556b';
    for(const box of this.map.colliders)ctx.fillRect(size/2+(box.minX-px)*scale,size/2+(box.minZ-pz)*scale,(box.maxX-box.minX)*scale,(box.maxZ-box.minZ)*scale);
    const enemies=this.online?(this.onlinePlayers||[]).filter(p=>p.id!==this.options.playerId && p.connected && p.deployed && p.alive):this.bots.filter(b=>b.alive).map(b=>({x:b.root.position.x,z:b.root.position.z}));
    ctx.fillStyle='#ff7180';
    for(const enemy of enemies){ctx.beginPath();ctx.arc(size/2+(enemy.x-px)*scale,size/2+(enemy.z-pz)*scale,3,0,Math.PI*2);ctx.fill();}
    ctx.translate(size/2,size/2);ctx.rotate(-this.yaw);ctx.fillStyle='#62dfff';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(-4,5);ctx.lineTo(4,5);ctx.closePath();ctx.fill();ctx.restore();
  }
  updateHUD(){
    $('health').textContent=Math.ceil(this.health);$('shield').textContent=Math.ceil(this.shield);
    const w=WEAPONS[this.weaponIndex],a=this.ammo[this.weaponIndex];
    $('weapon').textContent=w.name.toUpperCase();$('ammo').textContent=w.melee?'∞':`${a.mag} / ${a.reserve}`;
    $('score').textContent=this.options.mode==='survival'?`WAVE ${this.wave} · ${this.bots.filter(b=>b.alive).length} LEFT`:`${this.score} ${this.options.mode==='training'?'TARGETS':`/ ${this.options.score}`}`;
    $('timer').textContent=this.options.mode==='survival'?'SURVIVAL':`${Math.floor(Math.max(0,this.remaining)/60)}:${String(Math.floor(Math.max(0,this.remaining)%60)).padStart(2,'0')}`;
    $('score-detail').textContent=this.online && this.onlinePlayers?
      [...this.onlinePlayers].sort((a,b)=>b.kills-a.kills).map(p=>`${p.name}  ·  ${p.kills} K / ${p.deaths} D${p.connected?'':' (disconnected)'}`).join('\n'):
      `Eliminations ${this.kills}    Deaths ${this.deaths}    Accuracy ${this.shots?Math.round(this.hits/this.shots*100):0}%`;
  }
  animate(){
    if(this.ended)return;
    this.frame=requestAnimationFrame(()=>this.animate());
    const dt=Math.min(.05,this.clock.getDelta());
    if(!this.paused && !this.upgrading){
      this.elapsed+=dt;this.cooldown=Math.max(0,this.cooldown-dt);
      this.map.update?.(dt);
      if(this.reloadLeft>0 && (this.reloadLeft-=dt)<=0){
        const w=WEAPONS[this.weaponIndex],a=this.ammo[this.weaponIndex],n=Math.min(w.mag-a.mag,a.reserve);a.mag+=n;a.reserve-=n;this.reloadLeft=0;
      }
      if(this.options.mode!=='survival' && !this.online){this.remaining-=dt;if(this.remaining<=0){this.finish(this.options.mode==='training'?this.score>=30:this.score>=this.options.score);return;}}
      if(!this.online || this.onlineAlive){this.updatePlayer(dt);if(this.keys.MouseLeft)this.shoot();}if(this.ended)return;
      if(this.online){
        this.moveClock+=dt;if(this.moveClock>=.05 && this.onlineAlive){this.moveClock=0;this.network.send({type:'move',x:this.camera.position.x,y:this.camera.position.y,z:this.camera.position.z,yaw:this.yaw});}
        for(const remote of this.remotes.values()){remote.model.position.lerp(remote.target,Math.min(1,dt*12));remote.model.rotation.y=remote.yaw;remote.model.userData.animate(this.elapsed,.4);}
      }else this.updateBots(dt);
      if(this.ended)return;this.updateProjectiles(dt);if(this.ended)return;this.updatePickups(dt);
      this.mapClock+=dt;if(this.mapClock>.15){this.mapClock=0;this.updateMinimap();}
      for(let i=this.effects.length-1;i>=0;i--)if((this.effects[i].life-=dt)<=0){this.scene.remove(this.effects[i].object);this.effects[i].object.geometry.dispose();this.effects[i].object.material.dispose();this.effects.splice(i,1);}
      this.updateHUD();
    }
    this.renderer.render(this.scene,this.camera);
  }
  finish(won,onlineResult=null){
    if(this.ended)return;
    if(onlineResult){const self=onlineResult.board.find(p=>p.id===this.options.playerId);if(self){this.kills=self.kills;this.deaths=self.deaths;this.shots=self.shots;this.hits=self.hits;this.headshots=self.headshots;}}
    this.ended=true;cancelAnimationFrame(this.frame);clearTimeout(this.hitTimer);clearTimeout(this.damageTimer);clearTimeout(this.announceTimer);
    this.handlers.forEach(([target,event,fn,opts])=>target.removeEventListener(event,fn,opts));
    if(document.pointerLockElement===this.renderer.domElement)document.exitPointerLock();
    this.scene.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material)(Array.isArray(obj.material)?obj.material:[obj.material]).forEach(m=>m.dispose());});
    this.map.textures.forEach(texture=>texture.dispose());
    this.renderer.dispose();this.renderer.domElement.remove();
    $('pause').classList.add('hidden');$('upgrades').classList.add('hidden');$('scoreboard').classList.add('hidden');
    this.onEnd({kills:this.kills,deaths:this.deaths,wave:this.wave,won,shots:this.shots,hits:this.hits,headshots:this.headshots,playtime:Math.floor(this.elapsed),online:this.online,onlineResult});
  }
}
