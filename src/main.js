import * as THREE from "three";

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a9d9dc");
scene.fog = new THREE.Fog("#a9d9dc", 55, 125);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 220);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight("#e9ffff", "#557b62", 2.0));
const sun = new THREE.DirectionalLight("#fff1d2", 2.5);
sun.position.set(-28, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42; sun.shadow.camera.bottom = -42;
scene.add(sun);

const mat = (color, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
const waterMat = new THREE.MeshStandardMaterial({ color: "#5cb9c3", roughness: .32, metalness: .08 });
const water = new THREE.Mesh(new THREE.CircleGeometry(100, 96), waterMat);
water.rotation.x = -Math.PI / 2; water.position.y = -1.0; water.receiveShadow = true; scene.add(water);

const sandMat = mat("#e8d4a6");
const grassMat = mat("#82ad78");
const island = new THREE.Group(); scene.add(island);
const solidCircles = [];
const sand = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), sandMat);
sand.scale.set(27, 2.5, 22); sand.position.y = -.15; sand.receiveShadow = true; island.add(sand);
const grass = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), grassMat);
grass.scale.set(24.4, 2.3, 19.5); grass.position.set(0, .28, 0); grass.receiveShadow = true; island.add(grass);

const pathMat = mat("#d6c49a");
const path = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, .12, 24), pathMat);
path.scale.set(1, 1, 3.7); path.position.set(3, 1.45, 1); path.rotation.y = -.5; island.add(path);

function box(parent, size, position, material, cast = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position); mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function tree(x, z, scale = 1) {
  solidCircles.push({ x, z, r: 1.05 * scale });
  const g = new THREE.Group(); g.position.set(x, .72, z); g.scale.setScalar(scale); scene.add(g);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22, .34, 2.1, 7), mat("#8c6547"));
  trunk.position.y = 1; trunk.castShadow = true; g.add(trunk);
  const colors = ["#477e61", "#5b9369", "#6da476"];
  for (let i = 0; i < 3; i++) {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.55 - i * .2, 2.35, 7), mat(colors[i]));
    crown.position.y = 2.15 + i * .85; crown.rotation.y = i * .65; crown.castShadow = true; g.add(crown);
  }
}
[
  [-15,-8,1.15],[-12,-13,.9],[-18,-2,.9],[-9,-15,1.05],[-19,8,1.1],[-14,13,.85],
  [12,-13,1.05],[17,-8,.95],[19,3,1.1],[14,12,.9],[8,15,1.0],[-5,15,.85]
].forEach(([x,z,s]) => tree(x,z,s));

const cottage = new THREE.Group(); cottage.position.set(-5, .72, -3); scene.add(cottage);
solidCircles.push({ x: -5, z: -3, r: 3.15 });
box(cottage, [5.2,3.4,4.2], [0,1.7,0], mat("#f2e6c9"));
const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.5, 4), mat("#c77958"));
roof.position.y = 4.55; roof.rotation.y = Math.PI / 4; roof.castShadow = true; cottage.add(roof);
box(cottage,[1.1,2.1,.16],[0,1.05,2.14],mat("#7b5948"));
box(cottage,[.85,.9,.12],[-1.45,2.1,2.16],mat("#9cced0"));
box(cottage,[.85,.9,.12],[1.45,2.1,2.16],mat("#9cced0"));

const pier = new THREE.Group(); pier.position.set(5, .72, 12); scene.add(pier);
for(let i=0;i<8;i++) box(pier,[4.4,.22,1.15],[0,0,i*1.25],mat(i%2?"#b78b61":"#c79b6d"));
for(let x of [-1.8,1.8]) for(let z of [0,8.6]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,1.8,8),mat("#8c674b"));
  post.position.set(x,-.65,z); post.castShadow=true; pier.add(post);
}
for(let i=0;i<5;i++) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(.8 + Math.random()*.6,0),mat("#8fa9a0"));
  rock.position.set(-22+Math.random()*5, .65, -3+Math.random()*16); rock.scale.y=.65; rock.castShadow=true; scene.add(rock);
}
for(let i=0;i<9;i++) {
  const cloud = new THREE.Group(); cloud.position.set(-38+i*10, 18+(i%3)*4, -35-(i%2)*18); scene.add(cloud);
  for(let j=0;j<4;j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2+j%2*.7,10,8),mat("#f4ffff"));
    puff.position.set(j*2.2,Math.sin(j)*.5,0); puff.scale.y=.65; cloud.add(puff);
  }
}

const avatar = new THREE.Group(); avatar.position.y = .72; scene.add(avatar);
const body = new THREE.Mesh(new THREE.CapsuleGeometry(.48,.85,4,8),mat("#e8a878"));
body.position.y=1.05; body.castShadow=true; avatar.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(.48,16,12),mat("#f4c49a"));
head.position.y=2.0; head.castShadow=true; avatar.add(head);
const hair = new THREE.Mesh(new THREE.SphereGeometry(.49,12,8,0,Math.PI*2,0,Math.PI*.55),mat("#59483d"));
hair.position.set(0,2.15,-.04); avatar.add(hair);
const face = new THREE.Group(); face.position.set(0,1.98,.43); avatar.add(face);
for (const x of [-.16,.16]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.045,8,8),mat("#493a34"));
  eye.position.set(x,0,.025); face.add(eye);
}
const shirt = new THREE.Mesh(new THREE.CapsuleGeometry(.51,.55,4,8),mat("#e9f1d5"));
shirt.position.y=.95; shirt.castShadow=true; avatar.add(shirt);
const limbs = [];
for (const side of [-1, 1]) {
  const leg = new THREE.Group(); leg.position.set(side * .23, .58, 0); avatar.add(leg);
  const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.14, .48, 3, 7), mat("#668d83"));
  legMesh.position.y = -.24; legMesh.castShadow = true; leg.add(legMesh);
  const arm = new THREE.Group(); arm.position.set(side * .48, 1.28, 0); avatar.add(arm);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .42, 3, 7), mat("#e8a878"));
  armMesh.position.y = -.22; armMesh.castShadow = true; arm.add(armMesh);
  limbs.push({ leg, arm, side });
}

const flowers = ["#f2b7b0","#f3d77c","#d9c4ef"];
for(let i=0;i<28;i++){
  const x=(Math.random()-.5)*38, z=(Math.random()-.5)*30;
  if(Math.abs(x)>21 || Math.abs(z)>16 || (x<-2&&x>-9&&z>-6&&z<1)) continue;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.35,5),mat("#5d8c60"));
  stem.position.set(x,1.05,z); scene.add(stem);
  const bloom = new THREE.Mesh(new THREE.SphereGeometry(.13,7,6),mat(flowers[i%3]));
  bloom.position.set(x,1.26,z); scene.add(bloom);
}

const keys = new Set();
let yaw = 0, pitch = .32, camDistance = 8.2;
let moveX = 0, moveY = 0, dragging = false, lastX = 0, lastY = 0;
let velocityY = 0, onGround = true, waveTime = 0;
let fishCount = 0, activePrompt = null, actionCooldown = 0;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const isCoarse = matchMedia("(pointer: coarse)").matches;
const stickBase = document.querySelector("#stick-base");
const stick = document.querySelector("#stick");

function showMessage(text) {
  const el=document.querySelector("#message"); el.textContent=text; el.classList.add("show");
  clearTimeout(showMessage.timer); showMessage.timer=setTimeout(()=>el.classList.remove("show"),2600);
}
document.querySelector("#enter").addEventListener("click",()=>{
  document.querySelector("#intro").classList.add("hidden");
  showMessage("You made it. Take your time.");
});
window.addEventListener("keydown",e=>{
  keys.add(e.code);
  if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) e.preventDefault();
  if(e.code==="KeyE" && !e.repeat) interact();
});
window.addEventListener("keyup",e=>keys.delete(e.code));

renderer.domElement.addEventListener("pointerdown",e=>{
  if(e.target.closest("#stick-base")) return;
  dragging=true; lastX=e.clientX; lastY=e.clientY;
  renderer.domElement.setPointerCapture?.(e.pointerId);
});
renderer.domElement.addEventListener("pointermove",e=>{
  if(!dragging) return;
  const dx=e.clientX-lastX, dy=e.clientY-lastY; lastX=e.clientX; lastY=e.clientY;
  yaw-=dx*.005; pitch=clamp(pitch+dy*.004,-.08,1.05);
});
window.addEventListener("pointerup",()=>dragging=false);
window.addEventListener("pointercancel",()=>dragging=false);

let stickPointer=null;
stickBase.addEventListener("pointerdown",e=>{stickPointer=e.pointerId;stickBase.setPointerCapture(e.pointerId);updateStick(e);});
stickBase.addEventListener("pointermove",e=>{if(e.pointerId===stickPointer)updateStick(e);});
function updateStick(e){
  const r=stickBase.getBoundingClientRect(), dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
  const len=Math.hypot(dx,dy), max=36, scale=len>max?max/len:1;
  const x=dx*scale,y=dy*scale; stick.style.transform=`translate(${x}px,${y}px)`;
  moveX=x/max; moveY=-y/max;
}
function resetStick(){stickPointer=null;moveX=0;moveY=0;stick.style.transform="translate(0,0)";}
stickBase.addEventListener("pointerup",resetStick); stickBase.addEventListener("pointercancel",resetStick);

const interactionButton = document.querySelector("#interact");
const fishLabel = document.querySelector("#fish-count");
const interactionSpots = [
  { name: "the cottage", x: -5, z: 1.2, radius: 3.2, action: "rest" },
  { name: "the fishing pier", x: 5, z: 19.1, radius: 3.3, action: "fish" },
  { name: "the garden", x: 12, z: 5, radius: 2.5, action: "gather" }
];
function nearestSpot() {
  let nearest = null, best = Infinity;
  for (const spot of interactionSpots) {
    const d = Math.hypot(avatar.position.x - spot.x, avatar.position.z - spot.z);
    if (d < spot.radius && d < best) { nearest = spot; best = d; }
  }
  return nearest;
}
function interact() {
  if (!activePrompt || actionCooldown > 0) return;
  actionCooldown = .8;
  if (activePrompt.action === "fish") {
    fishCount++;
    fishLabel.textContent = "FISH " + fishCount;
    showMessage(fishCount % 3 === 0 ? "A rare little fish! Your collection is growing." : "You caught a little fish. Nice and easy.");
  } else if (activePrompt.action === "rest") {
    showMessage("You take a quiet moment by the cottage.");
  } else {
    showMessage("You gathered a few island flowers.");
  }
}
interactionButton.addEventListener("click", interact);

function update(dt,time){
  const forward=(keys.has("KeyW")||keys.has("ArrowUp")?1:0)-(keys.has("KeyS")||keys.has("ArrowDown")?1:0)+moveY;
  const strafe=(keys.has("KeyD")||keys.has("ArrowRight")?1:0)-(keys.has("KeyA")||keys.has("ArrowLeft")?1:0)+moveX;
  const input=new THREE.Vector2(strafe,forward);
  if(input.length()>1) input.normalize();
  const speed=6.2;
  const dir=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const right=new THREE.Vector3(dir.z,0,-dir.x);
  avatar.position.addScaledVector(dir,input.y*speed*dt);
  avatar.position.addScaledVector(right,input.x*speed*dt);
  const previous = avatar.position.clone();
  avatar.position.x=clamp(avatar.position.x,-21,21);
  avatar.position.z=clamp(avatar.position.z,-16,18);
  if (avatar.position.y <= .9) {
    for (const obstacle of solidCircles) {
      const dx=avatar.position.x-obstacle.x, dz=avatar.position.z-obstacle.z;
      const distance=Math.hypot(dx,dz), minDistance=obstacle.r+.48;
      if(distance<minDistance && distance>0) {
        avatar.position.x=obstacle.x+dx/distance*minDistance;
        avatar.position.z=obstacle.z+dz/distance*minDistance;
      } else if(distance===0) { avatar.position.x=previous.x; avatar.position.z=previous.z; }
    }
  }
  const moving = input.lengthSq() > .01;
  if(moving){avatar.rotation.y=Math.atan2(strafe,forward)+yaw; body.position.y=1.05+Math.abs(Math.sin(time*11))*.045; }
  else body.position.y=1.05;
  const stride = moving && onGround ? Math.sin(time*10) : 0;
  for (const limb of limbs) {
    limb.leg.rotation.x = stride * .62 * limb.side;
    limb.arm.rotation.x = -stride * .48 * limb.side;
  }
  actionCooldown=Math.max(0,actionCooldown-dt);
  activePrompt=nearestSpot();
  interactionButton.classList.toggle("visible",!!activePrompt);
  interactionButton.textContent=activePrompt ? (activePrompt.action==="fish" ? "FISH · E" : "INTERACT · E") : "INTERACT";
  if(activePrompt && !isCoarse) document.querySelector("#desktop-hint").textContent="NEAR "+activePrompt.name.toUpperCase()+" · PRESS E";
  else document.querySelector("#desktop-hint").textContent=isCoarse?"LEFT STICK · DRAG TO LOOK · TAP INTERACT":"WASD / ARROWS · DRAG TO LOOK · SPACE TO JUMP · E TO INTERACT";
  if(keys.has("Space")&&onGround){velocityY=5.5;onGround=false;keys.delete("Space");}
  velocityY-=14*dt; avatar.position.y+=velocityY*dt;
  if(avatar.position.y<.72){avatar.position.y=.72;velocityY=0;onGround=true;}
  waveTime=Math.max(0,waveTime-dt);
  const target=new THREE.Vector3(
    avatar.position.x-Math.sin(yaw)*camDistance,
    avatar.position.y+2.2+Math.sin(pitch)*camDistance,
    avatar.position.z-Math.cos(yaw)*camDistance
  );
  camera.position.lerp(target,1-Math.exp(-7*dt));
  camera.lookAt(avatar.position.x,avatar.position.y+1.1,avatar.position.z);
  const bob=Math.sin(time*.35)*.08; water.position.y=-1+ bob*.15;
}
let last=performance.now();
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min((now-last)/1000,.04); last=now;
  update(dt,now/1000);
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);

window.addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
});
showMessage(isCoarse?"Use the left stick to walk. Tap INTERACT near island spots.":"Explore with WASD. Press E near the cottage, pier, or garden.");
