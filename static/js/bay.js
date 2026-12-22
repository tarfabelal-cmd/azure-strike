import * as THREE from 'three';

// These collision footprints are mirrored by multiplayer.py.
export const BAY_HOUSES=[
  {x:-24,z:-9,w:5,h:3.5,d:5,color:0xf5c798,roof:0xc96b59,sign:'BAIT & TACKLE'},
  {x:24,z:9,w:5,h:3.7,d:5,color:0x90d3d2,roof:0xe7915d,sign:'BAY CAFE'},
  {x:-13,z:24,w:5,h:3.4,d:4,color:0xf1dca7,roof:0x5e99a7,sign:'SURF SHOP'},
  {x:13,z:-24,w:5,h:3.6,d:4,color:0xeeb5a5,roof:0x6da6a6,sign:'HARBOR CO.'},
];
export const BAY_CRATES=[
  {x:-22,z:-18,w:1.6,h:1.5,d:1.6}, {x:-11,z:6,w:1.5,h:1.4,d:1.5},
  {x:11,z:-6,w:1.5,h:1.4,d:1.5}, {x:22,z:17,w:1.5,h:1.5,d:1.5},
  {x:21,z:-24,w:1.6,h:1.5,d:1.6},
];
export const BAY_PALMS=[[24,-24],[-25,24],[25,24]];
const WATERFRONT=[
  {x:-22,z:-37,w:6,h:4.7,d:5,color:0xf0b396,roof:0x5d9fa3,sign:'MARINA'},
  {x:-14,z:-37,w:6,h:5.1,d:5,color:0xf3d7a4,roof:0xbc7565,sign:'THE LOOKOUT'},
  {x:14,z:-37,w:6,h:4.8,d:5,color:0x9ed7c8,roof:0xda8b65,sign:'FRESH CATCH'},
  {x:22,z:-37,w:6,h:5.3,d:5,color:0xf0c1ae,roof:0x6da4b1,sign:'BOATWORKS'},
];

function texture(width,height,draw){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');draw(ctx,width,height);
  const result=new THREE.CanvasTexture(canvas);result.colorSpace=THREE.SRGBColorSpace;
  result.wrapS=result.wrapT=THREE.RepeatWrapping;result.anisotropy=4;return result;
}

function sandTexture(){
  const t=texture(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#d2bc8e';ctx.fillRect(0,0,w,h);
    let seed=38127;
    for(let i=0;i<3800;i++){
      seed=(seed*1664525+1013904223)>>>0;const x=seed%w;
      seed=(seed*1664525+1013904223)>>>0;const y=seed%h;
      ctx.fillStyle=i%3?'rgba(106,83,49,.10)':'rgba(255,244,206,.30)';
      ctx.fillRect(x,y,1+(i%3),1);
    }
  });
  t.repeat.set(18,18);return t;
}

function waterTexture(){
  const t=texture(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#3bbac1';ctx.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=18)for(let x=0;x<w;x+=36){
      ctx.fillStyle=(x+y)%3?'rgba(220,255,239,.20)':'rgba(17,117,148,.22)';
      ctx.fillRect((x+(y%36)*.6)%w,y,20,2);ctx.fillRect((x+15)%w,y+5,9,1);
    }
  });
  t.repeat.set(12,12);return t;
}

function skyTexture(){
  const sky=texture(1024,512,(ctx,w,h)=>{
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#527ac1');gradient.addColorStop(.42,'#9ccfe4');
    gradient.addColorStop(.67,'#ffd7af');gradient.addColorStop(1,'#eaa691');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(255,245,219,.6)';
    for(let i=0;i<10;i++){
      const x=(i*127+70)%w,y=150+(i%3)*31;
      ctx.beginPath();ctx.ellipse(x,y,65+(i%3)*20,8,0,0,Math.PI*2);ctx.fill();
    }
  });
  sky.mapping=THREE.EquirectangularReflectionMapping;return sky;
}

function signTexture(text){
  return texture(512,128,(ctx,w,h)=>{
    ctx.fillStyle='#f9efd6';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#1b7183';ctx.lineWidth=7;ctx.strokeRect(8,8,w-16,h-16);
    ctx.fillStyle='#19556a';ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,w/2,h/2,w-38);
  });
}

export function buildBay({scene,group,box,ground}){
  const textures=[];
  ground.map=sandTexture();textures.push(ground.map);ground.color.set(0xffffff);ground.needsUpdate=true;
  const sky=skyTexture();textures.push(sky);scene.background=sky;
  scene.fog=new THREE.Fog(0xc5d5d4,55,115);
  const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...extra});
  const materials={
    trim:mat(0xf8ecd6), dark:mat(0x274b5b), window:mat(0x4a9ab2,{metalness:.1,roughness:.25}),
    wood:mat(0x9b6b46), darkWood:mat(0x684d3e), awning:mat(0xf07862),
    mint:mat(0x59b7a3), road:mat(0xa6a7a0), line:mat(0xf6e6c6), leaf:mat(0x3f9f71),
    leafLight:mat(0x63b87e), bark:mat(0x966d50), crate:mat(0xc58b50),
    crateDark:mat(0x845d40), metal:mat(0x577a84), orange:mat(0xf19a5e),
    lantern:mat(0xffe6a1,{emissive:0xffc674,emissiveIntensity:.3}),
  };
  const allHouses=[...BAY_HOUSES,...WATERFRONT];
  const houseMaterials=allHouses.map(h=>mat(h.color));
  const roofs=allHouses.map(h=>mat(h.roof));
  const unit=new THREE.BoxGeometry(1,1,1),batches=new Map(),dummy=new THREE.Object3D();
  function detail(m,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    if(!batches.has(m))batches.set(m,[]);
    dummy.position.set(x,y+h/2,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(w,h,d);dummy.updateMatrix();
    batches.get(m).push(dummy.matrix.clone());
  }
  function windowAt(x,y,z,w=1.05){
    detail(materials.trim,x,y,z,w+.14,.98,.12);
    detail(materials.window,x,y+.07,z+.075,w,.78,.08);
    detail(materials.trim,x,y+.44,z+.13,w,.055,.05);
    detail(materials.trim,x,y+.07,z+.13,.055,.78,.05);
  }
  // Paved paths and seams frame the open combat lanes.
  detail(materials.road,0,.005,0,7,.025,60);
  detail(materials.road,0,.007,0,60,.026,6);
  for(let n=-24;n<=24;n+=6){
    detail(materials.line,0,.04,n,.16,.012,2);
    if(Math.abs(n)>4)detail(materials.line,n,.04,0,2,.012,.16);
  }
  for(const [index,h] of allHouses.entries()){
    const {x,z,w,d}=h,y=h.h,wall=houseMaterials[index],roof=roofs[index];
    box(x,0,z,w,y,d,wall,index<BAY_HOUSES.length);
    detail(materials.trim,x,.05,z,w+.12,.18,d+.12);
    detail(materials.trim,x,y-.2,z,w+.14,.22,d+.14);
    for(const side of [-1,1]){
      const face=z+side*(d/2+.07);
      detail(materials.dark,x,0,face,.98,2.1,.12);
      detail(materials.trim,x,0,face+side*.04,1.14,.12,.17);
      detail(materials.trim,x-.56,0,face+side*.04,.12,2.15,.17);
      detail(materials.trim,x+.56,0,face+side*.04,.12,2.15,.17);
      for(const s of [-1,1])windowAt(x+s*1.52,1.03,face,1.0);
    }
    // Porch awning and layered pitched roof.
    for(let s=-2;s<=2;s++)detail(s%2?materials.trim:materials.awning,x+s*.38,2.05,z+d/2+.55,.39,.11,1.2,.15);
    detail(materials.darkWood,x-.94,0,z+d/2+1.05,.1,2.08,.1);
    detail(materials.darkWood,x+.94,0,z+d/2+1.05,.1,2.08,.1);
    const rise=1.05,half=d/2+.3,slope=Math.hypot(half,rise),angle=Math.atan2(rise,half);
    for(const side of [-1,1]){
      detail(roof,x,y+rise/2,z+side*half/2,w+.65,.18,slope,side*angle);
      detail(materials.trim,x,y-.04,z+side*(d/2+.27),w+.7,.15,.13);
    }
    detail(materials.trim,x,y+rise-.02,z,w+.7,.18,.2);
    detail(materials.darkWood,x+w*.25,y+.45,z-.5,.45,1.1,.5);
    const sign=signTexture(h.sign);textures.push(sign);
    const signMat=mat(0xffffff,{map:sign});
    const signMesh=new THREE.Mesh(new THREE.PlaneGeometry(2.5,.58),signMat);
    signMesh.position.set(x,2.7,z+d/2+.145);group.add(signMesh);
    // Shutters, planters and a doorstep make the silhouette read as a place.
    for(const s of [-1,1]){
      detail(materials.mint,x+s*2.12,1.03,z+d/2+.15,.23,1,.14);
      detail(materials.wood,x+s*1.5,.47,z+d/2+.3,.95,.28,.45);
      for(let j=-1;j<=1;j++)detail(materials.leaf,x+s*1.5+j*.24,.7,z+d/2+.3,.2,.3,.2,0,j*.3,j*.12);
    }
    detail(materials.trim,x,0,z+d/2+.38,1.5,.12,.7);
  }
  for(const crate of BAY_CRATES){
    const {x,z,w,h,d}=crate;
    box(x,0,z,w,h,d,materials.crate,true);
    for(const s of [-1,1]){
      detail(materials.crateDark,x+s*(w/2-.1),.05,z+d/2+.02,.13,h-.1,.06);
      detail(materials.crateDark,x,.13,z+s*(d/2+.02),w,.12,.06);
      detail(materials.crateDark,x,h-.22,z+s*(d/2+.02),w,.12,.06);
      detail(materials.crateDark,x,.14,z+s*(d/2+.04),w*.95,.12,.06,0,0,.58*s);
    }
  }
  for(const [x,z] of BAY_PALMS){
    box(x,0,z,.65,4.7,.65,materials.bark,true);
    for(let i=0;i<6;i++)detail(i%2?materials.leaf:materials.leafLight,x,4.7,z,.78,.2,5.4,-.14,i*Math.PI/3,0);
    for(let i=0;i<4;i++)detail(materials.darkWood,x-.31,.7+i*.82,z+.33,.7,.08,.08);
  }
  // A low pier, benches, street lamps, signs and planting sit outside the central firing lanes.
  for(const [x,z] of [[-27,15],[27,-16],[18,26],[-18,-27]]){
    detail(materials.dark,x,0,z,.16,3.8,.16);
    detail(materials.dark,x,3.55,z,.9,.13,.16,0,0,.12);
    detail(materials.lantern,x+.4,3.25,z,.3,.3,.3);
  }
  for(const [x,z] of [[-22,5],[22,-5],[-5,26],[5,-26]]){
    detail(materials.wood,x,.55,z,2.1,.14,.55);
    detail(materials.wood,x,.85,z-.24,2.1,.55,.12);
    detail(materials.darkWood,x-.8,0,z,.12,.6,.4);
    detail(materials.darkWood,x+.8,0,z,.12,.6,.4);
  }
  for(const [x,z] of [[-28,-17],[-28,8],[28,-7],[28,19],[-6,-28],[7,28]]){
    detail(materials.wood,x,0,z,2,.48,.75);
    for(let i=0;i<5;i++){
      const dx=(i-2)*.34;
      detail(i%2?materials.leaf:materials.leafLight,x+dx,.45,z,.34,.45+(i%2)*.2,.35,0,i*.7,(i-2)*.16);
      detail(i%2?materials.orange:materials.trim,x+dx,.92+(i%2)*.2,z,.13,.13,.13);
    }
  }
  for(const [x,z] of [[-20,-27],[-7,-28],[7,-28],[20,-27],[-28,20],[28,20]]){
    detail(materials.darkWood,x,0,z,.13,3.8,.13);
    detail(materials.mint,x+.5,2.95,z,1.05,.7,.08);
    detail(materials.trim,x+.5,3.25,z+.05,.85,.07,.08);
  }
  for(let i=-3;i<=3;i++){
    detail(materials.wood,i*1.4,-.04,-35,1.32,.2,6);
    detail(materials.darkWood,i*1.4,-1.2,-37,.18,1.2,.18);
  }
  detail(materials.darkWood,0,.3,-38,11,.16,.16);
  detail(materials.darkWood,-5.4,0,-36,.16,1.3,.16);
  detail(materials.darkWood,5.4,0,-36,.16,1.3,.16);
  // A small fishing boat and soft cloud banks are outside the navigable play area.
  detail(materials.trim,14,-.02,-40,4.8,.65,2.1);
  detail(materials.orange,14,.45,-40,2,.55,1.5);
  detail(materials.dark,14,1,-40,.12,2.6,.12);
  detail(materials.trim,15,2,-40,1.8,.12,2.1,0,0,.1);
  for(const [m,matrices] of batches){
    const mesh=new THREE.InstancedMesh(unit,m,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=false;group.add(mesh);
  }
  const water=waterTexture();textures.push(water);
  const waterMesh=new THREE.Mesh(new THREE.PlaneGeometry(150,150),mat(0xffffff,{map:water,roughness:.36,metalness:.1}));
  waterMesh.rotation.x=-Math.PI/2;waterMesh.position.y=-.12;group.add(waterMesh);
  const clouds=new THREE.Group(),cloudMat=mat(0xfff3df,{roughness:1});
  const cloudGeo=new THREE.SphereGeometry(1,8,6);
  for(let i=0;i<8;i++){
    const cloud=new THREE.Group();
    for(let j=0;j<3;j++){const puff=new THREE.Mesh(cloudGeo,cloudMat);puff.position.set(j*1.8,Math.abs(j-1)*-.25,0);puff.scale.set(2.2,.65,1.1);cloud.add(puff);}
    cloud.position.set(-45+i*13,15+(i%3)*2,-50+(i%2)*100);clouds.add(cloud);
  }
  group.add(clouds);
  return {textures,update(dt){water.offset.x=(water.offset.x+dt*.004)%1;clouds.position.x=(clouds.position.x+dt*.05)%5;}};
}
