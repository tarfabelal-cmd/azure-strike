import * as THREE from 'three';
export const WEAPONS = [
  {name:'Pistol',damage:26,rate:3,mag:12,reserve:72,reload:1.15,spread:.009,range:45},
  {name:'SMG',damage:13,rate:10,mag:30,reserve:150,reload:1.5,spread:.024,range:32},
  {name:'Assault Rifle',damage:20,rate:7,mag:30,reserve:150,reload:1.7,spread:.014,range:50},
  {name:'Shotgun',damage:10,rate:1.1,mag:8,reserve:48,reload:2,spread:.065,range:20,pellets:8},
  {name:'Sniper',damage:80,rate:.7,mag:5,reserve:30,reload:2.1,spread:.002,range:90},
  {name:'Rocket Launcher',damage:65,rate:.8,mag:4,reserve:20,reload:2.3,spread:.005,range:55},
  {name:'Knife',damage:50,rate:1.8,mag:1,reserve:0,reload:0,spread:.01,range:2.5,melee:true},
];

export function createViewmodel(camera) {
  const root=new THREE.Group(),holder=new THREE.Group();root.add(holder);camera.add(root);
  holder.position.set(.34,-.40,-.72);holder.scale.setScalar(.8);holder.rotation.y=.18;
  const unit=new THREE.BoxGeometry(1,1,1),cylinder=new THREE.CylinderGeometry(1,1,1,12),sphere=new THREE.SphereGeometry(1,8,6);
  const receiverShape=new THREE.Shape();
  receiverShape.moveTo(-.5,-.32);receiverShape.lineTo(-.38,-.5);receiverShape.lineTo(.38,-.5);receiverShape.lineTo(.5,-.32);
  receiverShape.lineTo(.5,.32);receiverShape.lineTo(.38,.5);receiverShape.lineTo(-.38,.5);receiverShape.lineTo(-.5,.32);receiverShape.closePath();
  const receiver=new THREE.ExtrudeGeometry(receiverShape,{depth:1,bevelEnabled:false});receiver.translate(0,0,-.5);
  const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.48,metalness:.3,...extra});
  const dark=mat(0x162a39),rubber=mat(0x253642,{roughness:.85}),steel=mat(0x8aa5ae,{metalness:.7,roughness:.3});
  const cream=mat(0xe4e9dc),blue=mat(0x357ea1),teal=mat(0x48a99f),orange=mat(0xe29b56),red=mat(0xbb685a);
  const light=mat(0x74e7f2,{emissive:0x22b3df,emissiveIntensity:.6}),gold=mat(0xf5c476,{metalness:.45});
  const sleeve=mat(0x315e7a),glove=mat(0x203747),skin=mat(0xd9a984,{roughness:.9});
  const groups=[],flashes=[];
  function box(parent,x,y,z,w,h,d,m,rx=0,ry=0,rz=0){
    const o=new THREE.Mesh(unit,m);o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);parent.add(o);return o;
  }
  function tube(parent,x,y,z,r,len,m){
    const o=new THREE.Mesh(cylinder,m);o.position.set(x,y,z);o.scale.set(r,len,r);o.rotation.x=Math.PI/2;parent.add(o);return o;
  }
  function orb(parent,x,y,z,r,m){
    const o=new THREE.Mesh(sphere,m);o.position.set(x,y,z);o.scale.setScalar(r);parent.add(o);return o;
  }
  function detail(parent,len,palette){
    const body=new THREE.Mesh(receiver,palette);body.position.set(0,.005,-.05);body.scale.set(.23,.21,len);parent.add(body);
    box(parent,0,.11,-.06,.22,.035,len*.92,steel);
    box(parent,0,-.105,-.05,.21,.035,len*.94,dark);
    box(parent,.119,.02,-.08,.012,.09,len*.68,dark);
    box(parent,.128,.045,-.1,.009,.025,len*.45,light);
    box(parent,-.119,.02,-.08,.012,.09,len*.68,dark);
    for(let i=0;i<5;i++)box(parent,0,.14,-.25+i*.09,.16,.025,.028,rubber);
    for(const z of [-.22,.13])orb(parent,.132,-.04,z,.018,gold);
  }
  function grip(parent,z=.16){
    box(parent,0,-.18,z,.13,.25,.13,rubber,-.15);
    box(parent,.07,-.19,z,.015,.15,.085,steel);
    box(parent,0,-.27,z-.1,.10,.03,.17,dark);
    box(parent,0,-.20,z-.18,.10,.16,.035,dark);
  }
  function magazine(parent,z=-.12,depth=.28){
    box(parent,0,-.22,z,.14,depth,.16,dark,-.12);
    box(parent,.075,-.22,z,.012,depth*.7,.10,steel,-.12);
    box(parent,.083,-.18,z,.009,depth*.35,.055,light,-.12);
    box(parent,0,-.22-depth/2,z+.02,.16,.035,.18,rubber);
  }
  function barrel(parent,z,length=.43,r=.045){
    tube(parent,0,.045,z,r,length,steel);
    tube(parent,0,.045,z-length/2,r*1.35,.09,dark);
    for(const offset of [-.025,0,.025])box(parent,.05,.045,z-length/2+offset,.01,.045,.009,steel);
  }
  function optic(parent,z=-.05){
    box(parent,0,.18,z,.10,.09,.19,dark);
    tube(parent,0,.25,z,.075,.28,dark);
    tube(parent,0,.25,z-.15,.065,.025,light);
    tube(parent,0,.25,z+.15,.065,.025,steel);tube(parent,0,.25,z+.168,.047,.015,light);
    box(parent,.09,.25,z,.06,.035,.07,steel);
  }
  function stock(parent,z=.40){
    box(parent,0,-.015,z,.13,.12,.28,dark,.05);
    box(parent,0,-.055,z+.16,.17,.22,.07,rubber);
    box(parent,0,.045,z+.08,.14,.035,.23,steel);
  }
  function arms(parent){
    box(parent,.22,-.30,.27,.20,.21,.48,sleeve,-.22,-.12,.14);
    box(parent,.12,-.20,.12,.19,.16,.20,glove,-.2,0,.1);
    box(parent,.17,-.22,.06,.11,.08,.16,skin);
    box(parent,-.24,-.30,-.04,.18,.18,.47,sleeve,.18,.12,-.12);
    box(parent,-.13,-.19,-.25,.18,.14,.19,glove,.08,0,-.12);
    box(parent,-.07,-.19,-.3,.09,.07,.15,skin);
    box(parent,.22,-.22,.4,.21,.035,.15,light,-.22);
  }
  function flash(parent,z){
    const group=new THREE.Group();group.position.set(0,.045,z);parent.add(group);
    const flashMat=new THREE.MeshBasicMaterial({color:0xffe6a8});
    box(group,0,0,0,.04,.22,.035,flashMat,0,0,.7);
    box(group,0,0,0,.22,.04,.035,flashMat,0,0,.7);
    orb(group,0,0,0,.065,flashMat);group.visible=false;flashes.push(group);
  }
  for(let i=0;i<WEAPONS.length;i++){
    const g=new THREE.Group();holder.add(g);groups.push(g);arms(g);
    if(i===0){
      detail(g,.40,blue);grip(g,.10);
      box(g,0,.15,-.08,.19,.06,.38,dark);box(g,0,.19,.07,.10,.05,.04,steel);
      barrel(g,-.30,.23,.036);box(g,0,.20,-.26,.035,.07,.035,gold);flash(g,-.48);
    }else if(i===1){
      detail(g,.48,teal);grip(g,.12);magazine(g,-.12,.28);stock(g,.36);barrel(g,-.35,.28,.04);
      box(g,0,.19,-.1,.1,.07,.2,dark);box(g,0,.23,-.1,.07,.045,.13,light);flash(g,-.53);
    }else if(i===2){
      detail(g,.60,blue);grip(g,.16);magazine(g,-.12,.29);stock(g,.45);barrel(g,-.49,.46,.045);
      box(g,0,-.04,-.40,.17,.15,.30,rubber);for(let n=0;n<3;n++)box(g,.09,-.03,-.5+n*.09,.015,.09,.04,steel);
      optic(g,-.04);box(g,.13,.06,-.31,.025,.06,.15,orange);flash(g,-.76);
    }else if(i===3){
      detail(g,.59,red);grip(g,.17);stock(g,.45);
      for(const x of [-.055,.055]){tube(g,x,.06,-.53,.048,.54,steel);tube(g,x,.06,-.80,.057,.07,dark);}
      box(g,0,-.035,-.47,.20,.16,.23,orange);
      for(let n=0;n<4;n++)box(g,0,-.12,-.56+n*.055,.20,.018,.018,dark);
      for(let n=0;n<3;n++)tube(g,.135,-.015,.02-n*.07,.027,.055,gold);
      box(g,0,.17,-.36,.035,.08,.04,steel);flash(g,-.85);
    }else if(i===4){
      detail(g,.67,cream);grip(g,.17);magazine(g,-.1,.2);stock(g,.5);barrel(g,-.65,.78,.038);
      optic(g,-.12);tube(g,0,.25,-.28,.09,.32,dark);tube(g,0,.25,-.44,.08,.035,light);
      box(g,.16,.06,.02,.08,.04,.06,steel);orb(g,.21,.06,.02,.035,dark);
      box(g,0,-.09,-.48,.13,.12,.28,teal);flash(g,-1.06);
    }else if(i===5){
      tube(g,0,.04,-.20,.15,.96,teal);tube(g,0,.04,-.69,.18,.10,dark);
      tube(g,0,.04,-.75,.12,.05,orange);tube(g,0,.04,.27,.17,.1,dark);
      for(const z of [-.48,-.10,.18])tube(g,0,.04,z,.157,.035,steel);
      box(g,.16,.12,-.2,.035,.13,.45,orange);box(g,.18,.13,-.23,.015,.06,.22,light);
      box(g,0,.23,-.18,.12,.07,.34,dark);box(g,0,.28,-.15,.08,.05,.15,steel);
      grip(g,.11);box(g,0,-.17,-.44,.13,.24,.13,rubber,.12);flash(g,-.80);
    }else{
      box(g,0,-.08,-.03,.12,.14,.34,rubber);
      for(let n=0;n<4;n++)box(g,.065,-.08,-.14+n*.07,.012,.14,.018,steel);
      box(g,0,-.03,-.24,.25,.05,.06,gold);
      const blade=new THREE.Mesh(new THREE.ConeGeometry(.13,.64,4),steel);
      blade.rotation.x=-Math.PI/2;blade.rotation.y=Math.PI/4;blade.position.set(0,-.02,-.57);g.add(blade);
      box(g,.01,0,-.48,.02,.015,.35,light);flash(g,-.88);
    }
    g.visible=false;
  }
  let selected=2,flashUntil=0,switchMotion=0;
  root.userData.select=index=>{groups[selected].visible=false;selected=index;groups[selected].visible=true;switchMotion=1;};
  root.userData.fire=()=>{flashes[selected].visible=true;flashUntil=performance.now()+75;};
  root.userData.update=(dt,ads,sprinting,reloading,time,moving)=>{
    if(performance.now()>flashUntil)flashes.forEach(f=>f.visible=false);
    switchMotion=Math.max(0,switchMotion-dt*4);
    const bob=moving?Math.sin(time*8)*.008:Math.sin(time*1.7)*.003;
    holder.position.x=THREE.MathUtils.lerp(holder.position.x,ads ? .13 : .34,Math.min(1,dt*9));
    holder.position.y=THREE.MathUtils.lerp(holder.position.y,(ads?-.31:-.40)+bob-switchMotion*.15,Math.min(1,dt*9));
    holder.rotation.z=THREE.MathUtils.lerp(holder.rotation.z,(sprinting?-.16:0)-reloading*.4,Math.min(1,dt*8));
    holder.rotation.x=THREE.MathUtils.lerp(holder.rotation.x,reloading*.25+switchMotion*.15,Math.min(1,dt*8));
  };
  groups[selected].visible=true;
  return root;
}
