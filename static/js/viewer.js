import * as THREE from 'three';
import {createCharacter,CLASSES} from './character.js';
import {localProfileRequest} from './local-profile.js';
const holder=document.getElementById('viewer'),select=document.getElementById('class');
CLASSES.forEach((c,i)=>{const option=document.createElement('option');option.value=i;option.textContent=c.name;select.append(option);});
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0b1626);
const camera=new THREE.PerspectiveCamera(36,holder.clientWidth/holder.clientHeight,.1,100);camera.position.set(3,2.1,4.5);camera.lookAt(0,1,0);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(holder.clientWidth,holder.clientHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));holder.append(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xbde9ff,0x263344,2));
const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(4,6,5);scene.add(light);
const stage=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.5,.15,48),new THREE.MeshStandardMaterial({color:0x183a62,metalness:.4,roughness:.5}));stage.position.y=-.09;scene.add(stage);
let model,skin=null;
function rebuild(){if(model)scene.remove(model);model=createCharacter(skin??CLASSES[Number(select.value)].color);scene.add(model);}
select.addEventListener('change',()=>{skin=null;rebuild();});
const playerId=localStorage.getItem('azure-player-id');
if(playerId){
  const load=location.hostname.endsWith('.github.io')
    ?Promise.resolve([localProfileRequest(`/api/profile/${encodeURIComponent(playerId)}`),localProfileRequest('/api/shop')])
    :Promise.all([fetch(`/api/profile/${encodeURIComponent(playerId)}`).then(r=>r.json()),fetch('/api/shop').then(r=>r.json())]);
  load.then(([profile,items])=>{const item=items.find(i=>i.id===profile.equipped);if(item){skin=new THREE.Color(item.color).getHex();rebuild();}})
    .catch(e=>{document.querySelector('.viewer-note').textContent=e.message;});
}
rebuild();
window.addEventListener('resize',()=>{camera.aspect=holder.clientWidth/holder.clientHeight;camera.updateProjectionMatrix();renderer.setSize(holder.clientWidth,holder.clientHeight);});
const clock=new THREE.Clock();
function tick(){requestAnimationFrame(tick);const t=clock.getElapsedTime();model.rotation.y=t*.45;model.userData.animate(t,Number(document.getElementById('animation').value));renderer.render(scene,camera);}tick();
