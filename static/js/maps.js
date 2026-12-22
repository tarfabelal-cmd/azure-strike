import * as THREE from 'three';
import {buildBay} from './bay.js?v=2';

export const MAPS = [
  {name:'Azure Bay', sky:0xf6b3a5, ground:0xc9ae78, accent:0x18b6c3, description:'A sunlit harbour of colourful containers and palms.'},
  {name:'Night Circuit', sky:0x342455, ground:0x303a52, accent:0xeb44d4, description:'Neon-lit lanes under a purple night sky.'},
  {name:'Frost Station', sky:0xc9e7ef, ground:0xe4f6fa, accent:0xf06e41, description:'An icy research outpost in the snow.'},
  {name:'Deep Core', sky:0x23434c, ground:0x4a4b49, accent:0xff7b28, description:'Industrial cover around a glowing reactor.'},
  {name:'Skyline Rooftops', sky:0x83b4df, ground:0x889da7, accent:0x4ed2ab, description:'A rooftop arena above the city.'},
  {name:'Obsidian Arena', sky:0x33244b, ground:0x29243d, accent:0x9e62fa, description:'A symmetrical arena with illuminated barriers.'},
  {name:'Signal Tower', sky:0xf3b5a2, ground:0x78a45f, accent:0xf06b64, description:'An open meadow beneath a radio tower.'},
  {name:'Void Yard', sky:0x15132d, ground:0x4d547a, accent:0x7f7dff, description:'A distant platform suspended in the void.'},
  {name:'Training Range', sky:0xc8e8f7, ground:0xd9e6ea, accent:0x42a5ee, description:'A clean practice space with moving targets.'},
];

const material = (color, extra={}) => new THREE.MeshStandardMaterial({color, roughness:.74, ...extra});

export function makeMap(scene, index) {
  const info = MAPS[index];
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(info.sky);
  scene.fog = new THREE.Fog(info.sky, 36, 90);
  const ground = material(info.ground);
  const dark = material(0x243b51);
  const accent = material(info.accent);
  const white = material(0xe9f8ff);
  const wallMaterial=index===0?material(0xdac6a5):dark;
  const unitBox=new THREE.BoxGeometry(1,1,1);
  const colliders = [];
  function box(x,y,z,w,h,d,mat,collision=false) {
    const mesh = new THREE.Mesh(unitBox,mat);
    mesh.position.set(x,y+h/2,z);mesh.scale.set(w,h,d);mesh.castShadow = true;mesh.receiveShadow = true;
    group.add(mesh);
    if(collision) colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,mesh});
    return mesh;
  }
  const groundMesh=box(0,-.5,0,70,.5,70,ground);
  for (const [x,z,w,d] of [[0,-31,64,2],[0,31,64,2],[-31,0,2,64],[31,0,2,64]]) {
    const h=index===0?1.15:3;
    box(x,0,z,w,h,d,wallMaterial,true);
    if(index===0)box(x,h,z,w+.08,.16,d+.08,white);
  }
  // Open lanes between deterministic obstacles keep every arena navigable.
  const positions = [[-17,-14],[-7,-18],[8,-18],[18,-13],[-18,1],[-7,1],[7,1],[18,1],[-17,15],[-7,18],[8,18],[18,14]];
  const containerMats=[0x4aaeb8,0xe68c69,0xe1b75c,0x6da4b5,0xc97967].map(c=>material(c));
  const ribs=[];
  positions.forEach(([x,z],i)=>{
    const h = 2.2+(i%3)*.65, w = i%2?4:3, d = i%2?2.3:4;
    box(x,0,z,w,h,d,index===0?containerMats[i%containerMats.length]:i%3===0?accent:dark,true);
    box(x,h,z,w+.1,.12,d+.1,index===0?wallMaterial:white);
    if(index===0) {
      for(const side of [-1,1])for(let j=-3;j<=3;j++)ribs.push({x:x+j*w/8,y:h*.5,z:z+side*(d/2+.025),w:.045,h:h*.82,d:.06});
      box(x,h*.1,z+d/2+.04,w*.62,.08,.08,white);
      box(x,h*.77,z+d/2+.04,w*.44,.2,.08,white);
    }
  });
  if(ribs.length){
    const mesh=new THREE.InstancedMesh(unitBox,wallMaterial,ribs.length),dummy=new THREE.Object3D();
    ribs.forEach((r,i)=>{dummy.position.set(r.x,r.y,r.z);dummy.scale.set(r.w,r.h,r.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
  }
  let environment=null;
  if(index===0){
    box(-25,0,-25,3,12,3,white,true); box(-25,12,-25,4,1,4,accent);
    box(-25,13,-25,2,1.3,2,white);
    box(-25,14.2,-25,4,.3,4,wallMaterial);
    box(-25,15,-25,.3,.8,.3,dark);
    environment=buildBay({scene,group,box,ground});
    const shadowGeometry=new THREE.PlaneGeometry(1,1);
    const shadowMaterial=new THREE.MeshBasicMaterial({color:0x38505a,transparent:true,opacity:.16,depthWrite:false});
    const shadow=new THREE.InstancedMesh(shadowGeometry,shadowMaterial,Math.max(0,colliders.length-4));
    const dummy=new THREE.Object3D();
    colliders.slice(4).forEach((b,i)=>{
      dummy.position.set((b.minX+b.maxX)/2+.45,.045,(b.minZ+b.maxZ)/2+.45);
      dummy.rotation.set(-Math.PI/2,0,0);
      dummy.scale.set(b.maxX-b.minX+.8,b.maxZ-b.minZ+.8,1);dummy.updateMatrix();shadow.setMatrixAt(i,dummy.matrix);
    });
    shadow.instanceMatrix.needsUpdate=true;shadow.renderOrder=1;group.add(shadow);
  } else {
    box(-25,0,-25,2,10,2,accent,true);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5,.18,8,32),accent);
    ring.position.set(-25,10,-25); group.add(ring);
    if(index===3) {
      const core=new THREE.Mesh(new THREE.IcosahedronGeometry(2,1),material(info.accent,{emissive:info.accent,emissiveIntensity:1}));
      core.position.set(-25,10,-25); group.add(core);
    }
  }
  const spawns = [[0,24],[0,-24],[-24,0],[24,0],[-13,9],[13,-9],[-13,-9],[13,9]];
  return {group, colliders, spawns, info, groundMesh, update:environment?.update, textures:environment?.textures||[]};
}

export function blocked(x,z,r,colliders) {
  return colliders.some(b=>x+r>b.minX && x-r<b.maxX && z+r>b.minZ && z-r<b.maxZ);
}
