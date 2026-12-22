import * as THREE from 'three';

export const CLASSES = [
  {name:'Striker',color:0x2f7bff}, {name:'Phantom',color:0x865ad4},
  {name:'Tank',color:0xe29341}, {name:'Ranger',color:0x68a96c},
  {name:'Volt',color:0xe0c943}, {name:'Frost',color:0xb8e6f4},
  {name:'Blaze',color:0xd7584b}, {name:'Glitch',color:0xe657ac},
];

export function createCharacter(color=0x2f7bff) {
  const root = new THREE.Group();
  const armor = new THREE.MeshStandardMaterial({color,roughness:.5,metalness:.25});
  const dark = new THREE.MeshStandardMaterial({color:0x111f31,roughness:.75});
  const trim = new THREE.MeshStandardMaterial({color:0xc6eaff,metalness:.5,roughness:.35});
  const glow = new THREE.MeshStandardMaterial({color:0x6eeaff,emissive:0x1ba2ff,emissiveIntensity:1});
  function part(parent,w,h,d,x,y,z,mat) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z); mesh.castShadow=true; parent.add(mesh); return mesh;
  }
  part(root,.65,.68,.38,0,1.13,0,armor);
  part(root,.34,.1,.4,0,1.14,-.01,glow);
  part(root,.45,.18,.3,0,.72,0,dark);
  part(root,.48,.43,.42,0,1.69,0,armor);
  part(root,.4,.13,.06,0,1.72,.23,glow);
  part(root,.54,.08,.45,0,1.91,0,trim);
  const arms=[], legs=[];
  for(const s of [-1,1]) {
    const arm=new THREE.Group(); arm.position.set(s*.43,1.4,0); root.add(arm);
    part(arm,.29,.2,.44,s*.02,-.04,0,armor);
    part(arm,.19,.52,.2,0,-.32,0,dark);
    part(arm,.22,.2,.23,0,-.57,.02,trim); arms.push(arm);
    if(s===1){
      part(arm,.13,.14,.42,0,-.45,.20,dark);
      part(arm,.14,.06,.22,0,-.36,.18,armor);
      part(arm,.045,.045,.25,0,-.43,.48,trim);
      part(arm,.14,.025,.18,0,-.33,.16,glow);
    }
    const leg=new THREE.Group(); leg.position.set(s*.2,.75,0); root.add(leg);
    part(leg,.25,.5,.28,0,-.24,0,armor);
    part(leg,.23,.27,.25,0,-.59,0,dark);
    part(leg,.27,.13,.4,0,-.71,.06,trim); legs.push(leg);
  }
  root.userData.animate=(time,speed=0)=>{
    const swing=Math.sin(time*9)*Math.min(speed,.65);
    arms[0].rotation.x=swing; arms[1].rotation.x=-swing;
    legs[0].rotation.x=-swing; legs[1].rotation.x=swing;
  };
  return root;
}
