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

  const bubble = createSpeechBubbleSprite(showNametag ? 3.35 : 2.88);
  root.add(bubble.sprite);

  let emoteMotionUntil = 0;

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
    const bob = moving && onGround ? Math.abs(Math.sin(time * 11)) * 0.05 : isEmoteReacting ? Math.abs(Math.sin(time * 10)) * 0.06 : 0;
    visualRoot.position.y = bob;
    const stride = moving && onGround ? Math.sin(time * 10.5) : 0;

    for (const limb of limbs) {
      limb.leg.rotation.x = stride * 0.62 * limb.side;
      if (lockRightArm && limb.side === 1) continue;
      if ((waving || isEmoteReacting) && limb.side === 1) {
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
