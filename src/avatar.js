import * as THREE from "three";

export const SHIRT_PALETTE = [
  { id: "sage", color: "#e9f1d5", label: "Sage" },
  { id: "coral", color: "#f6d4c8", label: "Coral" },
  { id: "sky", color: "#cde4f2", label: "Sky" },
  { id: "sun", color: "#f4e5b2", label: "Sun" },
  { id: "lavender", color: "#dfd3f2", label: "Lavender" },
  { id: "mint", color: "#d5ecd8", label: "Mint" }
];

export const EMOTE_LIST = [
  { id: "wave", icon: "👋", label: "Wave" },
  { id: "fish", icon: "🐟", label: "Fish" },
  { id: "shell", icon: "🐚", label: "Shell" },
  { id: "heart", icon: "💖", label: "Heart" },
  { id: "coffee", icon: "☕", label: "Coffee" }
];

export const EMOTE_ICONS = Object.fromEntries(EMOTE_LIST.map((e) => [e.id, e.icon]));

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

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const chars = Array.from(text);
  const lines = [];
  let line = "";

  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = chars[i];
      if (lines.length === maxLines) {
        // Truncate last line cleanly with ellipsis
        let last = lines[maxLines - 1];
        while (last.length > 1 && ctx.measureText(last + "…").width > maxWidth) {
          last = last.slice(0, -1);
        }
        lines[maxLines - 1] = last + "…";
        return lines;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function createSpeechBubbleSprite(yOffset = 3.28) {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 140;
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
  sprite.position.set(0, yOffset, 0);
  sprite.scale.set(2.9, 1.12, 1);
  sprite.visible = false;

  let expiresAt = 0;
  let durationMs = 5000;

  function drawBubble(text, isEmote = false) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (isEmote) {
      const boxW = 92;
      const boxH = 84;
      const x = (canvas.width - boxW) / 2;
      const y = 18;
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 26);
      ctx.fill();
      ctx.strokeStyle = "rgba(45, 119, 112, 0.35)";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = "44px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, canvas.width / 2, y + boxH / 2 + 2);
    } else {
      ctx.font = "650 23px Inter, system-ui, -apple-system, sans-serif";
      const lines = wrapTextLines(ctx, text, 290, 2);
      const lineHeight = 29;
      const textMaxW = Math.max(
        80,
        ...lines.map((l) => ctx.measureText(l).width)
      );
      const boxW = Math.min(336, textMaxW + 44);
      const boxH = lines.length * lineHeight + 30;
      const x = (canvas.width - boxW) / 2;
      const y = canvas.height - boxH - 20;

      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 20);
      ctx.fill();

      // Tail triangle
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 10, y + boxH - 1);
      ctx.lineTo(canvas.width / 2 + 10, y + boxH - 1);
      ctx.lineTo(canvas.width / 2, y + boxH + 12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(35, 68, 74, 0.22)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 20);
      ctx.stroke();

      ctx.fillStyle = "#1d4248";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const startY = y + boxH / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvas.width / 2, startY + idx * lineHeight);
      });
    }

    texture.needsUpdate = true;
    durationMs = isEmote ? 3200 : 5000;
    expiresAt = performance.now() + durationMs;
    material.opacity = 1;
    sprite.visible = true;
  }

  function update() {
    if (!sprite.visible) return;
    const remaining = expiresAt - performance.now();
    if (remaining <= 0) {
      sprite.visible = false;
      material.opacity = 1;
      return;
    }
    if (remaining < 800) {
      material.opacity = Math.max(0, remaining / 800);
    } else {
      material.opacity = 1;
    }
  }

  return { sprite, drawBubble, update, texture, material };
}

export function createAvatarRig({ shirtColor = "#e9f1d5", nickname = "", showNametag = false } = {}) {
  const mat = (color, roughness = 0.88) => new THREE.MeshStandardMaterial({ color, roughness });

  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  const shirtMat = mat(shirtColor, 0.86);
  const skinMat = mat("#f6cba3", 0.84);
  const hairMat = mat("#5c4538", 0.9);

  // Body group (supports subtle idle breathing)
  const bodyGroup = new THREE.Group();
  visualRoot.add(bodyGroup);

  // Rounded sweater torso (~y: 0.44..1.05)
  const sweater = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.35, 0.56, 16), shirtMat);
  sweater.position.y = 0.72;
  sweater.castShadow = true;
  sweater.receiveShadow = true;
  bodyGroup.add(sweater);

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), shirtMat);
  shoulders.position.y = 0.94;
  shoulders.scale.set(1.12, 0.56, 0.95);
  shoulders.castShadow = true;
  bodyGroup.add(shoulders);

  // Cozy knit scarf around collar + little front tail
  const scarfMat = mat("#e88c72", 0.9);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.062, 8, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.05;
  scarf.castShadow = true;
  bodyGroup.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.055), scarfMat);
  scarfTail.position.set(0.1, 0.92, 0.24);
  scarfTail.rotation.set(-0.22, 0, -0.15);
  bodyGroup.add(scarfTail);

  // Mini canvas backpack on back
  const packMat = mat("#c49a6c", 0.9);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.16), packMat);
  backpack.position.set(0, 0.76, -0.32);
  backpack.castShadow = true;
  bodyGroup.add(backpack);

  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), mat("#ad8154", 0.9));
  packFlap.position.set(0, 0.91, -0.32);
  packFlap.castShadow = true;
  bodyGroup.add(packFlap);

  // Shorts/pants + legs + rounded shoes (soles sit cleanly at y = 0)
  const pantsMat = mat("#567d7a", 0.9);
  const shoeMat = mat("#8c6244", 0.85);
  const armBaseY = 0.96;

  const limbs = [];
  let rightArm = null;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.44, 0);
    visualRoot.add(leg);

    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.22, 10), pantsMat);
    shorts.position.y = -0.11;
    shorts.castShadow = true;
    leg.add(shorts);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.18, 10), skinMat);
    calf.position.y = -0.27;
    calf.castShadow = true;
    leg.add(calf);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), shoeMat);
    shoe.position.set(0, -0.37, 0.035);
    shoe.scale.set(0.92, 0.65, 1.32);
    shoe.castShadow = true;
    leg.add(shoe);

    // Arms with rounded shoulder cap, sweater sleeves & hands (hand center aligns at y = -0.34 for fishing rod)
    const arm = new THREE.Group();
    arm.position.set(side * 0.35, armBaseY, 0);
    visualRoot.add(arm);
    if (side === 1) rightArm = arm;

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.104, 12, 10), shirtMat);
    shoulderCap.position.y = -0.01;
    shoulderCap.castShadow = true;
    arm.add(shoulderCap);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.088, 0.25, 12), shirtMat);
    sleeve.position.y = -0.13;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), skinMat);
    hand.position.y = -0.31;
    hand.castShadow = true;
    arm.add(hand);

    limbs.push({ leg, arm, side });
  }

  // 2.5-head-ratio Head Group (~42% of total height, pivoted at neck for tilts)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.07, 0);
  visualRoot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 18), skinMat);
  head.position.y = 0.44;
  head.scale.set(1.04, 0.98, 1.0);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Cozy Hair (oversized scaled cap to avoid z-fighting with head + side locks + bangs)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.476, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  hairCap.position.set(0, 0.455, -0.028);
  hairCap.scale.set(1.06, 0.99, 1.04);
  hairCap.rotation.x = -0.08;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // Volume front bangs & side locks
  for (const [bx, by, bz, br, sx, sy, sz] of [
    [-0.18, 0.72, 0.34, 0.14, 1.1, 0.85, 0.8],
    [0.0, 0.74, 0.36, 0.15, 1.2, 0.82, 0.8],
    [0.18, 0.72, 0.34, 0.14, 1.1, 0.85, 0.8],
    [-0.39, 0.42, 0.14, 0.14, 0.75, 1.4, 0.85],
    [0.39, 0.42, 0.14, 0.14, 0.75, 1.4, 0.85]
  ]) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(br, 10, 8), hairMat);
    lock.position.set(bx, by, bz);
    lock.scale.set(sx, sy, sz);
    lock.castShadow = true;
    headGroup.add(lock);
  }

  // Cheerful Face: sparkling blinking eyes, rosy cheeks, small warm smile
  const face = new THREE.Group();
  face.position.set(0, 0.41, 0.42);
  headGroup.add(face);

  const eyeGroups = [];
  const irisMat = mat("#362823", 0.35);
  const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.155, 0.03, 0.02);
    face.add(eyeGroup);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), irisMat);
    iris.scale.set(0.95, 1.1, 0.65);
    eyeGroup.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), glintMat);
    glint.position.set(0.016, 0.022, 0.026);
    eyeGroup.add(glint);

    eyeGroups.push(eyeGroup);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mat("#f59d8d", 0.88));
    cheek.position.set(side * 0.245, -0.065, -0.015);
    cheek.scale.set(1.15, 0.75, 0.4);
    face.add(cheek);
  }

  // Small gentle smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.058, 0.013, 6, 12, Math.PI * 0.78),
    mat("#8f4b3e", 0.7)
  );
  smile.position.set(0, -0.055, 0.03);
  smile.rotation.z = Math.PI + Math.PI * 0.11;
  face.add(smile);

  // Cute Straw Hat with Ribbon
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.86, -0.02);
  hatGroup.rotation.set(-0.1, 0, 0.05);
  headGroup.add(hatGroup);

  const strawMat = mat("#f0d89e", 0.9);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 0.04, 22), strawMat);
  brim.castShadow = true;
  brim.receiveShadow = true;
  hatGroup.add(brim);

  const crownHat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 0.24, 18), mat("#e8cb88", 0.9));
  crownHat.position.y = 0.13;
  crownHat.castShadow = true;
  hatGroup.add(crownHat);

  const ribbonMat = mat("#d86c58", 0.82);
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.372, 0.378, 0.065, 18), ribbonMat);
  ribbon.position.y = 0.05;
  hatGroup.add(ribbon);

  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), ribbonMat);
  bow.position.set(-0.37, 0.05, -0.08);
  bow.scale.set(0.7, 0.85, 1.35);
  hatGroup.add(bow);

  let nametag = null;
  if (showNametag) {
    nametag = createNametagSprite(nickname);
    nametag.sprite.position.y = 2.68;
    root.add(nametag.sprite);
  }

  const bubble = createSpeechBubbleSprite(showNametag ? 3.38 : 2.92);
  root.add(bubble.sprite);

  let emoteMotionUntil = 0;
  const blinkOffset = Math.random() * 4;

  function setShirtColor(color) {
    shirtMat.color.set(color);
  }

  function setNickname(name) {
    if (nametag) nametag.setLabel(name);
  }

  function showSpeechBubble(text) {
    if (!text) return;
    bubble.drawBubble(text, false);
  }

  function showEmote(emoteId) {
    const icon = EMOTE_ICONS[emoteId] || "✨";
    bubble.drawBubble(icon, true);
    emoteMotionUntil = performance.now() + 1400;
  }

  function animatePose(time, { moving = false, onGround = true, waving = false, lockRightArm = false } = {}) {
    bubble.update();
    const isEmoteReacting = performance.now() < emoteMotionUntil;
    const isWavingNow = waving || isEmoteReacting;

    // Gentle idle breathing + walking bounce
    const breath = Math.sin(time * 2.3 + blinkOffset);
    bodyGroup.scale.y = moving ? 1 : 1 + breath * 0.016;
    const bob =
      moving && onGround
        ? Math.abs(Math.sin(time * 11)) * 0.055
        : isEmoteReacting
          ? Math.abs(Math.sin(time * 10)) * 0.06
          : 0;
    visualRoot.position.y = bob;

    // Head bounce & playful tilt on wave
    headGroup.position.y = 1.07 + (moving && onGround ? Math.sin(time * 22) * 0.014 : breath * 0.012);
    const targetHeadTilt = isWavingNow && !lockRightArm ? 0.14 : 0;
    headGroup.rotation.z += (targetHeadTilt - headGroup.rotation.z) * 0.18;

    // Natural periodic eye blink (~140ms every 3.6s)
    const blinkCycle = (time + blinkOffset) % 3.6;
    const eyeScaleY = blinkCycle > 3.45 ? 0.12 : 1;
    for (const eg of eyeGroups) {
      eg.scale.y = eyeScaleY;
    }

    const stride = moving && onGround ? Math.sin(time * 10.5) : 0;
    for (const limb of limbs) {
      limb.leg.rotation.x = stride * 0.58 * limb.side;
      if (lockRightArm && limb.side === 1) continue;
      if (isWavingNow && limb.side === 1) {
        limb.arm.rotation.x = -2.45;
        limb.arm.rotation.z = 0.45 + Math.sin(time * 14) * 0.32;
      } else {
        limb.arm.rotation.x = -stride * 0.48 * limb.side + (moving ? 0 : breath * 0.025 * limb.side);
        limb.arm.rotation.z = 0.06 * limb.side;
      }
    }
  }

  function dispose() {
    if (nametag) {
      nametag.texture.dispose();
      nametag.material.dispose();
    }
    bubble.texture.dispose();
    bubble.material.dispose();
  }

  return {
    root,
    visualRoot,
    limbs,
    rightArm,
    setShirtColor,
    setNickname,
    showSpeechBubble,
    showEmote,
    animatePose,
    dispose
  };
}
