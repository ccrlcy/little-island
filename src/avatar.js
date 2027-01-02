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

export function createNametagSprite(nickname) {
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

export function createSpeechBubbleSprite(yOffset = 3.28) {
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
  const mat = (color, roughness = 0.86, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  // ── Palette ────────────────────────────────────────────────────────────────
  const shirtMat = mat(shirtColor, 0.82);
  const skinMat = mat("#ffd6ad", 0.74);
  const skinShade = mat("#f6bd90", 0.8);
  const hairMat = mat("#6e4534", 0.78);
  const hairLightMat = mat("#7d513c", 0.78);
  const pantsMat = mat("#3f6f78", 0.88);
  const shoeMat = mat("#8b5738", 0.84);
  const sockMat = mat("#fff8ec", 0.92);
  const scarfMat = mat("#e8795f", 0.88);

  // Body group (supports subtle idle breathing)
  const bodyGroup = new THREE.Group();
  visualRoot.add(bodyGroup);

  // Rounded sweater torso with soft shoulder dome + hem
  const sweater = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.335, 0.52, 22), shirtMat);
  sweater.position.y = 0.7;
  sweater.castShadow = true;
  sweater.receiveShadow = true;
  bodyGroup.add(sweater);

  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 8, 26), shirtMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.455;
  hem.castShadow = true;
  bodyGroup.add(hem);

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.3, 22, 16), shirtMat);
  shoulders.position.y = 0.925;
  shoulders.scale.set(1.14, 0.58, 0.96);
  shoulders.castShadow = true;
  bodyGroup.add(shoulders);

  // Cozy knit scarf around collar + little front tail
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.062, 10, 22), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.0;
  scarf.castShadow = true;
  bodyGroup.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.055), scarfMat);
  scarfTail.position.set(0.12, 0.87, 0.235);
  scarfTail.rotation.set(-0.2, 0, -0.16);
  scarfTail.castShadow = true;
  bodyGroup.add(scarfTail);

  const scarfTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.17, 0.05), mat("#d46850", 0.88));
  scarfTail2.position.set(0.22, 0.9, 0.21);
  scarfTail2.rotation.set(-0.2, 0, -0.34);
  bodyGroup.add(scarfTail2);

  // Mini canvas backpack on back
  const packMat = mat("#c49a6c", 0.9);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.16), packMat);
  backpack.position.set(0, 0.74, -0.31);
  backpack.castShadow = true;
  bodyGroup.add(backpack);

  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.18), mat("#ad8154", 0.9));
  packFlap.position.set(0, 0.88, -0.31);
  packFlap.castShadow = true;
  bodyGroup.add(packFlap);

  // Shorts/pants + legs + rounded shoes (soles sit cleanly at y = 0)
  const limbs = [];
  let rightArm = null;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.155, 0.42, 0);
    visualRoot.add(leg);

    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.112, 0.2, 16), pantsMat);
    shorts.position.y = -0.1;
    shorts.castShadow = true;
    leg.add(shorts);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.022, 6, 16), pantsMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.195;
    leg.add(cuff);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 14), skinMat);
    calf.position.y = -0.265;
    calf.castShadow = true;
    leg.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.078, 0.07, 14), sockMat);
    sock.position.y = -0.325;
    leg.add(sock);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), shoeMat);
    shoe.position.set(0, -0.348, 0.045);
    shoe.scale.set(0.95, 0.62, 1.38);
    shoe.castShadow = true;
    leg.add(shoe);

    const shoeCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), mat("#a16c48", 0.84));
    shoeCap.position.set(0, -0.335, 0.15);
    shoeCap.scale.set(1.0, 0.56, 0.85);
    leg.add(shoeCap);

    // Arms: shoulder cap + sweater sleeve + rounded hand (hand centre at y = -0.31 for fishing rod)
    const arm = new THREE.Group();
    arm.position.set(side * 0.345, 0.94, 0);
    visualRoot.add(arm);
    if (side === 1) rightArm = arm;

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.103, 16, 12), shirtMat);
    shoulderCap.position.y = -0.005;
    shoulderCap.castShadow = true;
    arm.add(shoulderCap);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.24, 16), shirtMat);
    sleeve.position.y = -0.13;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 16), shirtMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.y = -0.245;
    arm.add(sleeveCuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), skinMat);
    hand.position.y = -0.31;
    hand.castShadow = true;
    arm.add(hand);

    limbs.push({ leg, arm, side });
  }

  // ── 2.5-head-ratio Head with smooth bob hair, clean face & seated straw hat ─
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.02, 0);
  visualRoot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.14, 16), skinMat);
  neck.position.y = 0.03;
  headGroup.add(neck);

  const HEAD_CY = 0.43;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 36, 28), skinMat);
  head.position.y = HEAD_CY;
  head.scale.set(1.03, 0.99, 0.985);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Smooth bob haircut: a slightly larger sphere nudged back so the face
  // naturally emerges from the hairline (no separate "muffin" cap or locks).
  const hairBall = new THREE.Mesh(new THREE.SphereGeometry(0.462, 36, 28), hairMat);
  hairBall.position.set(0, HEAD_CY + 0.02, -0.055);
  hairBall.scale.set(1.03, 1.0, 0.97);
  hairBall.castShadow = true;
  hairBall.receiveShadow = true;
  headGroup.add(hairBall);

  // Smooth rounded fringe hugging the forehead: a clean partial-sphere bangs
  // shell (single curved surface — no individual “roll” lobes).
  const fringeShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.472, 32, 22, Math.PI / 2 - 0.6, 1.2, 0, Math.PI * 0.355),
    new THREE.MeshStandardMaterial({ color: "#784c39", roughness: 0.78, side: THREE.DoubleSide })
  );
  fringeShell.position.set(0, 0.48, -0.032);
  fringeShell.scale.set(1.04, 1.0, 0.985);
  fringeShell.rotation.z = -0.045;
  fringeShell.castShadow = true;
  headGroup.add(fringeShell);

  // Bob side locks framing the cheeks (tucked flush against the hair ball)
  for (const side of [-1, 1]) {
    const sideLock = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), hairMat);
    sideLock.position.set(side * 0.4, 0.28, 0.04);
    sideLock.scale.set(0.4, 1.08, 0.66);
    sideLock.rotation.z = side * 0.06;
    sideLock.castShadow = true;
    headGroup.add(sideLock);

    const bobCurl = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), hairMat);
    bobCurl.position.set(side * 0.385, 0.13, 0.02);
    bobCurl.scale.set(0.5, 0.66, 0.76);
    bobCurl.castShadow = true;
    headGroup.add(bobCurl);
  }

  // Cheerful Face: glossy dark eyes with catchlights, rosy cheeks, tiny smile
  const face = new THREE.Group();
  headGroup.add(face);

  const eyeGroups = [];
  const irisMat = mat("#34241f", 0.24, { emissive: "#120a08", emissiveIntensity: 0.25 });
  const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const glintSmallMat = new THREE.MeshBasicMaterial({ color: "#fff4e6" });
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.158, 0.402, 0.396);
    // Rotate the eye slightly around Y so it hugs the spherical face
    eyeGroup.rotation.y = side * 0.24;
    face.add(eyeGroup);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), irisMat);
    iris.scale.set(0.92, 1.16, 0.42);
    eyeGroup.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), glintMat);
    glint.position.set(0.021, 0.032, 0.024);
    glint.scale.set(1, 1, 0.6);
    eyeGroup.add(glint);

    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 6), glintSmallMat);
    glint2.position.set(-0.02, -0.026, 0.028);
    glint2.scale.set(1, 1, 0.6);
    eyeGroup.add(glint2);

    eyeGroups.push(eyeGroup);

    const blush = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 14, 10),
      mat("#ff9a8a", 0.86, { emissive: "#ff7b6b", emissiveIntensity: 0.12 })
    );
    blush.position.set(side * 0.268, 0.318, 0.328);
    blush.rotation.y = side * 0.5;
    blush.scale.set(1.22, 0.62, 0.26);
    face.add(blush);
  }

  // Tiny nose highlight
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), skinShade);
  nose.position.set(0, 0.352, 0.428);
  nose.scale.set(1.0, 0.85, 0.6);
  face.add(nose);

  // Gentle U-shaped smile
  const smileArc = Math.PI * 0.82;
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.0115, 8, 20, smileArc),
    mat("#7c3a30", 0.6)
  );
  smile.position.set(0, 0.302, 0.4);
  smile.rotation.z = Math.PI + (Math.PI - smileArc) / 2;
  smile.scale.set(1.12, 0.95, 1);
  face.add(smile);

  // Cute Straw Hat — seated directly onto the hair dome (zero floating gap)
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.84, -0.02);
  hatGroup.rotation.set(-0.32, 0, 0.04);
  headGroup.add(hatGroup);

  const strawMat = mat("#f5da93", 0.88, { emissive: "#6b5324", emissiveIntensity: 0.22 });
  const strawDark = mat("#e4c47b", 0.9, { emissive: "#5e4a20", emissiveIntensity: 0.2 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.555, 0.575, 0.05, 36), strawMat);
  brim.castShadow = true;
  brim.receiveShadow = true;
  hatGroup.add(brim);

  const brimRim = new THREE.Mesh(new THREE.TorusGeometry(0.552, 0.032, 8, 40), strawDark);
  brimRim.rotation.x = Math.PI / 2;
  brimRim.position.y = 0.012;
  hatGroup.add(brimRim);

  const crownHat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.37, 0.25, 28), strawMat);
  crownHat.position.y = 0.145;
  crownHat.castShadow = true;
  hatGroup.add(crownHat);

  const crownTop = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 14), strawMat);
  crownTop.position.y = 0.27;
  crownTop.scale.set(1.0, 0.34, 1.0);
  crownTop.castShadow = true;
  hatGroup.add(crownTop);

  const ribbonMat = mat("#e06a54", 0.8);
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.372, 0.377, 0.07, 28), ribbonMat);
  ribbon.position.y = 0.06;
  hatGroup.add(ribbon);

  const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), ribbonMat);
  bowKnot.position.set(-0.37, 0.06, -0.03);
  hatGroup.add(bowKnot);
  for (const s of [-1, 1]) {
    const bowLoop = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), ribbonMat);
    bowLoop.position.set(-0.385, 0.068 + s * 0.042, -0.072 + s * 0.052);
    bowLoop.scale.set(0.52, 0.66, 0.9);
    hatGroup.add(bowLoop);
  }

  let nametag = null;
  if (showNametag) {
    nametag = createNametagSprite(nickname);
    nametag.sprite.position.y = 2.55;
    root.add(nametag.sprite);
  }

  const bubble = createSpeechBubbleSprite(showNametag ? 3.28 : 2.82);
  root.add(bubble.sprite);

  let emoteMotionUntil = 0;
  const blinkOffset = Math.random() * 4;
  const baseEyeScaleY = 1;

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
    headGroup.position.y = 1.02 + (moving && onGround ? Math.sin(time * 22) * 0.014 : breath * 0.012);
    const targetHeadTilt = isWavingNow && !lockRightArm ? 0.14 : 0;
    headGroup.rotation.z += (targetHeadTilt - headGroup.rotation.z) * 0.18;
    if (!isWavingNow) {
      headGroup.rotation.x += (Math.sin(time * 0.9 + blinkOffset) * 0.015 - headGroup.rotation.x) * 0.08;
    }

    // Natural periodic eye blink (~140ms every 3.6s)
    const blinkCycle = (time + blinkOffset) % 3.6;
    const eyeScaleY = blinkCycle > 3.45 ? 0.12 : baseEyeScaleY;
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
