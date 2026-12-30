import * as THREE from "three";

export const SHIRT_PALETTE = [
  { id: "sage", color: "#e9f1d5", label: "Sage" },
  { id: "coral", color: "#f6d4c8", label: "Coral" },
  { id: "sky", color: "#cde4f2", label: "Sky" },
  { id: "sun", color: "#f4e5b2", label: "Sun" },
  { id: "lavender", color: "#dfd3f2", label: "Lavender" },
  { id: "mint", color: "#d5ecd8", label: "Mint" }
];

function createNametagSprite(nickname) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(0, 2.65, 0);
  sprite.scale.set(2.2, 0.55, 1);

  function setLabel(text) {
    const label = (text || "Islander").slice(0, 16);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.font = "700 24px Inter, system-ui, -apple-system, sans-serif";
    const textWidth = Math.min(220, ctx.measureText(label).width);
    const pillW = Math.max(88, textWidth + 30);
    const pillH = 40;
    const x = (canvas.width - pillW) / 2;
    const y = (canvas.height - pillH) / 2;

    ctx.fillStyle = "rgba(23, 60, 66, 0.82)";
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 20);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1, 210);

    texture.needsUpdate = true;
  }

  setLabel(nickname);
  return { sprite, setLabel, texture, material };
}

export function createAvatarRig({ shirtColor = "#e9f1d5", nickname = "", showNametag = false } = {}) {
  const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });

  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  const shirtMat = mat(shirtColor);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.52, 6, 12), shirtMat);
  torso.position.y = 1.03;
  torso.castShadow = true;
  torso.receiveShadow = true;
  visualRoot.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 10), mat("#f0be93"));
  neck.position.y = 1.48;
  visualRoot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), mat("#f4c49a"));
  head.position.y = 1.86;
  head.castShadow = true;
  visualRoot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mat("#59483d")
  );
  hair.position.set(0, 1.9, -0.03);
  hair.rotation.x = -0.12;
  hair.castShadow = true;
  visualRoot.add(hair);

  const face = new THREE.Group();
  face.position.set(0, 1.84, 0.4);
  visualRoot.add(face);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat("#42332d", 0.5));
    eye.position.set(side * 0.15, 0.02, 0.02);
    face.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat("#f2a494", 0.85));
    cheek.position.set(side * 0.23, -0.07, -0.01);
    cheek.scale.z = 0.4;
    face.add(cheek);
  }

  const limbs = [];
  let rightArm = null;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 0.62, 0);
    visualRoot.add(leg);

    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.36, 4, 8), mat("#5f877e"));
    legMesh.position.y = -0.31;
    legMesh.castShadow = true;
    leg.add(legMesh);

    const arm = new THREE.Group();
    arm.position.set(side * 0.48, 1.34, 0);
    visualRoot.add(arm);
    if (side === 1) rightArm = arm;

    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 4, 8), mat("#f0be93"));
    armMesh.position.y = -0.23;
    armMesh.castShadow = true;
    arm.add(armMesh);

    limbs.push({ leg, arm, side });
  }

  let nametag = null;
  if (showNametag) {
    nametag = createNametagSprite(nickname);
    root.add(nametag.sprite);
  }

  function setShirtColor(color) {
    shirtMat.color.set(color);
  }

  function setNickname(name) {
    if (nametag) nametag.setLabel(name);
  }

  function animatePose(time, { moving = false, onGround = true, waving = false, lockRightArm = false } = {}) {
    visualRoot.position.y = moving && onGround ? Math.abs(Math.sin(time * 11)) * 0.05 : 0;
    const stride = moving && onGround ? Math.sin(time * 10.5) : 0;

    for (const limb of limbs) {
      limb.leg.rotation.x = stride * 0.62 * limb.side;
      if (lockRightArm && limb.side === 1) continue;
      if (waving && limb.side === 1) {
        limb.arm.rotation.x = -2.45;
        limb.arm.rotation.z = 0.45 + Math.sin(time * 14) * 0.32;
      } else {
        limb.arm.rotation.x = -stride * 0.48 * limb.side;
        limb.arm.rotation.z = 0;
      }
    }
  }

  function dispose() {
    if (nametag) {
      nametag.texture.dispose();
      nametag.material.dispose();
    }
  }

  return {
    root,
    visualRoot,
    limbs,
    rightArm,
    setShirtColor,
    setNickname,
    animatePose,
    dispose
  };
}
