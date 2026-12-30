import * as THREE from "three";
import { getGroundHeight } from "./world.js";

export function createBoatTravelSystem({ scene, camera, avatar, onArrive }) {
  const boat = new THREE.Group();
  boat.visible = false;

  const woodDark = new THREE.MeshStandardMaterial({ color: "#8c5c39", roughness: 0.9 });
  const woodWarm = new THREE.MeshStandardMaterial({ color: "#b68155", roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#e8d8b7", roughness: 0.88 });
  const lanternGlow = new THREE.MeshStandardMaterial({
    color: "#fff1c1",
    emissive: "#ffc966",
    emissiveIntensity: 1.4,
    roughness: 0.4
  });

  // Curved rowboat hull
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.72, 2.75, 10), woodDark);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.05, 1, 0.56);
  hull.position.y = 0.14;
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Inner floorboard
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 2.1), woodWarm);
  floor.position.y = 0.24;
  floor.receiveShadow = true;
  boat.add(floor);

  // Gunwale rails
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.35), trimMat);
    rail.position.set(side * 0.72, 0.42, 0);
    rail.castShadow = true;
    boat.add(rail);
  }

  // Bench seat
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.44), woodWarm);
  bench.position.set(0, 0.42, 0.22);
  bench.castShadow = true;
  boat.add(bench);

  // Bow post & warm lantern (emissive only, keeping total PointLight count at 2)
  const bowPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.58, 7), woodDark);
  bowPost.position.set(0, 0.56, -1.16);
  boat.add(bowPost);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), lanternGlow);
  lantern.position.set(0, 0.88, -1.16);
  boat.add(lantern);

  // Two animated oars
  const oars = [];
  for (const side of [-1, 1]) {
    const oarPivot = new THREE.Group();
    oarPivot.position.set(side * 0.78, 0.46, -0.08);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.45, 6), trimMat);
    shaft.rotation.z = side * (Math.PI / 2 - 0.32);
    shaft.position.set(side * 0.52, -0.16, 0);
    oarPivot.add(shaft);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.14), woodWarm);
    blade.rotation.z = side * (Math.PI / 2 - 0.32);
    blade.position.set(side * 1.15, -0.36, 0);
    oarPivot.add(blade);

    boat.add(oarPivot);
    oars.push({ pivot: oarPivot, side });
  }

  scene.add(boat);

  const overlayEl = document.querySelector("#travel-overlay");
  const titleEl = document.querySelector("#travel-title");
  const targetEl = document.querySelector("#travel-target");
  const progressBarEl = document.querySelector("#travel-progress-bar");
  const skipBtn = document.querySelector("#travel-skip-btn");

  let active = false;
  let elapsed = 0;
  const duration = 5.8;
  let currentLabel = "";
  let currentIslandId = "";
  let pendingArrivalCb = null;

  const startZ = 42.5;
  const endZ = 26.8;
  const pierX = 5.0;

  function placeAvatarAtPier() {
    const landX = pierX;
    const landZ = 24.5;
    avatar.position.set(landX, getGroundHeight(landX, landZ), landZ);
    avatar.rotation.y = Math.PI;
  }

  function finish() {
    if (!active) return;
    active = false;
    boat.visible = false;
    document.body.classList.remove("traveling");
    overlayEl?.classList.remove("open");
    placeAvatarAtPier();
    const cb = pendingArrivalCb;
    pendingArrivalCb = null;
    cb?.();
    onArrive?.({ islandId: currentIslandId, label: currentLabel });
  }

  skipBtn?.addEventListener("click", () => {
    finish();
  });

  function start({ islandId, isReturning = false, onComplete = null } = {}) {
    active = true;
    elapsed = 0;
    currentIslandId = islandId || "";
    currentLabel = isReturning ? "내 섬으로 돌아가는 중…" : "친구 섬으로 가는 중…";
    pendingArrivalCb = onComplete;

    if (titleEl) titleEl.textContent = currentLabel;
    if (targetEl) {
      targetEl.textContent = isReturning
        ? `HOME · ${currentIslandId}`
        : `DESTINATION · ${currentIslandId}`;
    }
    if (progressBarEl) progressBarEl.style.width = "0%";
    document.body.classList.add("traveling");
    overlayEl?.classList.add("open");

    boat.visible = true;
    boat.position.set(pierX, -0.22, startZ);
    boat.rotation.set(0, 0, 0);
  }

  function update(dt, time) {
    if (!active) return false;
    elapsed += dt;
    const rawT = Math.min(1, elapsed / duration);
    // Smooth ease-in-out
    const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

    if (progressBarEl) {
      progressBarEl.style.width = `${Math.round(rawT * 100)}%`;
    }

    const curZ = THREE.MathUtils.lerp(startZ, endZ, t);
    const curX = pierX + Math.sin(rawT * Math.PI) * 0.65;
    const bobY = -0.21 + Math.sin(time * 2.4) * 0.055;

    boat.position.set(curX, bobY, curZ);
    boat.rotation.z = Math.sin(time * 2.0) * 0.045;
    boat.rotation.x = Math.cos(time * 2.4) * 0.025;
    boat.rotation.y = Math.cos(rawT * Math.PI) * -0.06;

    for (const oar of oars) {
      oar.pivot.rotation.y = Math.sin(time * 3.8) * 0.42 * oar.side;
      oar.pivot.rotation.x = Math.cos(time * 3.8) * 0.14;
    }

    // Seat/stand avatar gently inside the rowboat facing the island
    avatar.position.set(curX, bobY + 0.28, curZ + 0.15);
    avatar.rotation.y = Math.PI;

    // Scenic side-aft camera looking toward the island & pier
    camera.position.set(curX + 4.2, bobY + 2.65, curZ + 5.8);
    camera.lookAt(curX - 0.5, bobY + 1.15, curZ - 7.5);

    if (rawT >= 1) {
      finish();
    }
    return true;
  }

  return {
    start,
    skip: finish,
    update,
    isActive: () => active
  };
}
