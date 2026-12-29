import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const mount = document.querySelector("#stereo");
const welcome = document.querySelector("#welcome");
const controls = document.querySelector("#controls");
const modeLabel = document.querySelector("#mode-label");
const help = document.querySelector("#help");
const placeButton = document.querySelector("#place");
const message = document.querySelector("#message");
const startStereo = document.querySelector("#start-stereo");
const startAr = document.querySelector("#start-ar");
const swapEyesButton = document.querySelector("#swap-eyes");
const objectPicker = document.querySelector("#object-picker");
const modelStatus = document.querySelector("#model-status");

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
mount.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const galleryBackground = new THREE.Color("#10141e");
scene.background = galleryBackground;
scene.add(new THREE.HemisphereLight(0xdce7ff, 0x29243d, 2.2));

const keyLight = new THREE.DirectionalLight(0xffe6c6, 3.2);
keyLight.position.set(-2, 4, 3);
scene.add(keyLight);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 0, 0);
const stereoCamera = new THREE.StereoCamera();
stereoCamera.eyeSep = 0.064;
const orientationEuler = new THREE.Euler();
const screenAxis = new THREE.Vector3(0, 0, 1);
const screenQuaternion = new THREE.Quaternion();
const deviceQuaternion = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const orientationQuaternion = new THREE.Quaternion();
const headForward = new THREE.Vector3(0, 0, -1);
const degreesToRadians = Math.PI / 180;
const stereoBaseDistance = -2.35;
const stereoClosestDistance = -0.25;
const stereoFarthestDistance = -6;
const stereoPitchDeadZone = 0.08;
const stereoMaxPitch = 1.3;
const stereoMoveSpeed = 1.5;
const stereoBaseZoom = 1;
const stereoMaxZoom = 8;
const stereoZoomPerUnit = 1.5;
let orientationConnected = false;
let initialOrientation = null;
let stereoPitch = 0;
let lastStereoFrameTime = null;

const gallery = new THREE.Group();
scene.add(gallery);
const models = new Map();
let activeModel = null;
let mode = "home";
let swapEyes = false;
let latestHitMatrix = null;
let hitTestSource = null;
let xrSession = null;
let placed = false;
let reticle = null;
let messageTimer = 0;
let wakeLock = null;
let wakeLockRequest = null;
let keepAwake = false;
let deferredMessage = null;

function material(color, roughness = 0.35, metalness = 0.12) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(geometry, color, position, scale = 1) {
  const object = new THREE.Mesh(geometry, material(color));
  object.position.set(...position);
  object.scale.setScalar(scale);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

function makePedestal(group, color = "#30374a") {
  const base = mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 48), color, [0, 0.06, 0]);
  const stem = mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.36, 32), color, [0, 0.3, 0]);
  group.add(base, stem);
}

function createSculpture() {
  const group = new THREE.Group();
  makePedestal(group);
  const knot = mesh(new THREE.TorusKnotGeometry(0.25, 0.085, 160, 24, 2, 3), "#e58bff", [0, 0.82, 0], 1.25);
  knot.rotation.set(0.3, 0.2, -0.15);
  group.add(knot);
  group.add(mesh(new THREE.IcosahedronGeometry(0.13, 1), "#77e3d3", [-0.46, 0.72, 0.03]));
  group.add(mesh(new THREE.IcosahedronGeometry(0.095, 1), "#ffc56e", [0.44, 1.03, -0.04]));
  return group;
}

function createPlanet() {
  const group = new THREE.Group();
  makePedestal(group, "#30374a");
  const planet = mesh(new THREE.IcosahedronGeometry(0.43, 4), "#5ba8ff", [0, 0.98, 0]);
  group.add(planet);
  const land = mesh(new THREE.IcosahedronGeometry(0.435, 2), "#58d6a5", [0, 0.98, 0]);
  land.material.wireframe = true;
  land.material.transparent = true;
  land.material.opacity = 0.48;
  group.add(land);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.025, 12, 96),
    material("#e6c4ff", 0.3, 0.4),
  );
  ring.position.y = 0.98;
  ring.rotation.x = Math.PI / 2.6;
  group.add(ring);
  return group;
}

function createOrbit() {
  const group = new THREE.Group();
  makePedestal(group, "#30374a");
  const colors = ["#ff827b", "#ffd36e", "#8ce4d0"];
  const radii = [0.48, 0.7, 0.91];
  for (let index = 0; index < radii.length; index += 1) {
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(radii[index], 0.018, 12, 96),
      material(colors[index], 0.3, 0.3),
    );
    orbit.position.y = 0.94;
    orbit.rotation.set(0.55 + index * 0.25, 0, 0.3 + index * 0.3);
    group.add(orbit);
  }
  group.add(mesh(new THREE.SphereGeometry(0.19, 32, 24), "#fff0bc", [0, 0.94, 0]));
  group.add(mesh(new THREE.SphereGeometry(0.07, 24, 18), "#ff827b", [0.4, 1.18, 0.1]));
  group.add(mesh(new THREE.SphereGeometry(0.055, 24, 18), "#8ce4d0", [-0.61, 0.65, -0.12]));
  return group;
}

models.set("sculpture", createSculpture());
models.set("planet", createPlanet());
models.set("orbit", createOrbit());
for (const model of models.values()) {
  model.visible = false;
  gallery.add(model);
}
chooseObject("sculpture");

function makeReticle() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.15, 48),
    new THREE.MeshBasicMaterial({ color: 0x9e9dfc, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.matrixAutoUpdate = false;
  ring.visible = false;
  scene.add(ring);
  return ring;
}

function chooseObject(name) {
  if (!models.has(name)) return;
  for (const [key, model] of models) model.visible = key === name;
  activeModel = models.get(name);
  for (const button of document.querySelectorAll(".object-picker button")) {
    button.classList.toggle("selected", button.dataset.object === name);
  }
}

function normalizeImportedModel(sceneRoot) {
  const model = new THREE.Group();
  model.add(sceneRoot);
  model.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const largestDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
    throw new Error("model has no measurable geometry");
  }

  model.scale.setScalar(1.5 / largestDimension);
  model.updateMatrixWorld(true);
  bounds.setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -bounds.min.y, -center.z);
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return model;
}

async function loadModelsFromFolder() {
  let entries;
  try {
    const response = await fetch(new URL("./models/models.json", import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("manifest must contain a JSON array");
  } catch (error) {
    modelStatus.textContent = `Could not load models/models.json: ${error.message}`;
    return;
  }

  const loader = new GLTFLoader();
  const failures = [];
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.id !== "string" ||
      typeof entry.name !== "string" ||
      typeof entry.file !== "string"
    ) {
      failures.push("A model entry is missing its id, name, or file.");
      continue;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.dataset.object = entry.id;
    button.textContent = `${entry.name} (loading…)`;
    button.disabled = true;
    objectPicker.append(button);

    try {
      if (models.has(entry.id)) throw new Error(`duplicate model id "${entry.id}"`);
      if (!entry.file.toLowerCase().endsWith(".glb")) throw new Error("only .glb files are supported");
      const modelUrl = new URL(entry.file, new URL("./models/", import.meta.url));
      const gltf = await loader.loadAsync(modelUrl.href);
      const model = normalizeImportedModel(gltf.scene);
      model.visible = false;
      gallery.add(model);
      models.set(entry.id, model);
      button.textContent = entry.name;
      button.disabled = false;
    } catch (error) {
      button.textContent = `${entry.name} (unavailable)`;
      failures.push(`${entry.name}: ${error.message}`);
    }
  }

  modelStatus.textContent = failures.length
    ? `Some models could not be loaded: ${failures.join(" ")}`
    : entries.length
      ? `${entries.length} models from the models folder are ready.`
      : "No models are listed in models/models.json.";
}

function showMessage(text) {
  if (mode === "stereo") {
    deferredMessage = text;
    return;
  }
  message.textContent = text;
  message.classList.remove("hidden");
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => message.classList.add("hidden"), 5500);
}

function startKeepingScreenAwake() {
  keepAwake = true;
  if (!("wakeLock" in navigator)) {
    showMessage("This browser does not support screen wake lock. Keep the screen awake using your phone's display settings.");
    return;
  }
  if (document.visibilityState !== "visible" || wakeLock || wakeLockRequest) return;

  wakeLockRequest = navigator.wakeLock.request("screen")
    .then((sentinel) => {
      if (!keepAwake || document.visibilityState !== "visible") {
        return sentinel.release();
      }
      wakeLock = sentinel;
      sentinel.addEventListener("release", () => {
        if (wakeLock === sentinel) wakeLock = null;
      });
    })
    .catch((error) => {
      showMessage(`Could not keep the screen awake: ${error.message}. Check your browser and display settings.`);
    })
    .finally(() => {
      wakeLockRequest = null;
    });
}

function stopKeepingScreenAwake() {
  keepAwake = false;
  if (!wakeLock) return;
  const lockToRelease = wakeLock;
  wakeLock = null;
  lockToRelease.release().catch((error) => {
    showMessage(`Could not release the screen wake lock: ${error.message}`);
  });
}

function handleVisibilityChange() {
  if (!keepAwake) return;
  if (document.visibilityState === "visible") {
    startKeepingScreenAwake();
  } else if (wakeLock) {
    const lockToRelease = wakeLock;
    wakeLock = null;
    lockToRelease.release().catch((error) => {
      showMessage(`Could not release the screen wake lock: ${error.message}`);
    });
  }
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function renderStereo() {
  stereoCamera.update(camera);
  const width = window.innerWidth;
  const height = window.innerHeight;
  const halfWidth = Math.floor(width / 2);
  renderer.setScissorTest(true);
  renderer.clear();
  const leftCamera = swapEyes ? stereoCamera.cameraR : stereoCamera.cameraL;
  const rightCamera = swapEyes ? stereoCamera.cameraL : stereoCamera.cameraR;
  renderer.setViewport(0, 0, halfWidth, height);
  renderer.setScissor(0, 0, halfWidth, height);
  renderer.render(scene, leftCamera);
  renderer.setViewport(halfWidth, 0, width - halfWidth, height);
  renderer.setScissor(halfWidth, 0, width - halfWidth, height);
  renderer.render(scene, rightCamera);
  renderer.setScissorTest(false);
}

function advanceStereoDistance(time) {
  if (lastStereoFrameTime === null) {
    lastStereoFrameTime = time;
    return;
  }
  const deltaSeconds = Math.min((time - lastStereoFrameTime) / 1000, 0.05);
  lastStereoFrameTime = time;

  const deadZoneOffset = Math.sign(stereoPitch) * stereoPitchDeadZone;
  const tilt = Math.abs(stereoPitch) > stereoPitchDeadZone
    ? (stereoPitch - deadZoneOffset) / stereoMaxPitch
    : 0;
  let distanceToMove = tilt * stereoMoveSpeed * deltaSeconds;
  let zoomChanged = false;

  if (distanceToMove > 0) {
    const distanceToNearLimit = Math.max(0, stereoClosestDistance - gallery.position.z);
    const distanceTravelled = Math.min(distanceToMove, distanceToNearLimit);
    gallery.position.z += distanceTravelled;
    distanceToMove -= distanceTravelled;
    if (distanceToMove > 0 && camera.zoom < stereoMaxZoom) {
      camera.zoom = Math.min(stereoMaxZoom, camera.zoom + distanceToMove * stereoZoomPerUnit);
      zoomChanged = true;
    }
  } else if (distanceToMove < 0) {
    let distanceToMoveAway = -distanceToMove;
    const zoomDistance = Math.min(distanceToMoveAway, (camera.zoom - stereoBaseZoom) / stereoZoomPerUnit);
    camera.zoom = Math.max(stereoBaseZoom, camera.zoom - zoomDistance * stereoZoomPerUnit);
    distanceToMoveAway -= zoomDistance;
    if (distanceToMoveAway > 0) {
      gallery.position.z = Math.max(stereoFarthestDistance, gallery.position.z - distanceToMoveAway);
    }
    zoomChanged = zoomDistance > 0;
  }

  if (zoomChanged) camera.updateProjectionMatrix();
}

function updateOrientation(event) {
  if (event.beta === null || event.gamma === null) return;
  const screenAngle = (window.screen.orientation?.angle ?? window.orientation ?? 0) * degreesToRadians;
  orientationEuler.set(
    event.beta * degreesToRadians,
    (event.alpha ?? 0) * degreesToRadians,
    -event.gamma * degreesToRadians,
    "YXZ",
  );
  orientationQuaternion.setFromEuler(orientationEuler);
  orientationQuaternion.multiply(deviceQuaternion);
  orientationQuaternion.multiply(screenQuaternion.setFromAxisAngle(screenAxis, -screenAngle));
  if (!initialOrientation) initialOrientation = orientationQuaternion.clone().invert();

  headForward.set(0, 0, -1).applyQuaternion(orientationQuaternion);
  const horizonPitch = Math.atan2(headForward.y, Math.hypot(headForward.x, headForward.z));
  orientationQuaternion.multiply(initialOrientation);

  if (mode === "stereo" && activeModel) {
    headForward.set(0, 0, -1).applyQuaternion(orientationQuaternion);
    const yaw = Math.atan2(-headForward.x, -headForward.z);
    activeModel.rotation.y = -yaw;
    stereoPitch = horizonPitch;
  }
}

function connectOrientation() {
  if (orientationConnected) return;
  window.addEventListener("deviceorientation", updateOrientation);
  orientationConnected = true;
}

function disconnectOrientation() {
  if (!orientationConnected) return;
  window.removeEventListener("deviceorientation", updateOrientation);
  orientationConnected = false;
  initialOrientation = null;
  orientationQuaternion.identity();
}

renderer.setAnimationLoop((time, frame) => {
  if (mode === "stereo") {
    advanceStereoDistance(time);
    renderStereo();
    return;
  }
  if (mode === "ar" && frame && hitTestSource && !placed) {
    const referenceSpace = renderer.xr.getReferenceSpace();
    const hits = frame.getHitTestResults(hitTestSource);
    if (hits.length > 0) {
      const pose = hits[0].getPose(referenceSpace);
      latestHitMatrix = pose.transform.matrix;
      reticle.matrix.fromArray(latestHitMatrix);
      reticle.visible = true;
      placeButton.disabled = false;
    } else {
      latestHitMatrix = null;
      reticle.visible = false;
      placeButton.disabled = true;
    }
  }
  renderer.render(scene, camera);
});

async function enterStereo() {
  mode = "stereo";
  startKeepingScreenAwake();
  document.body.classList.add("stereo-mode");
  welcome.classList.add("hidden");
  controls.classList.add("hidden");
  gallery.position.set(0, -0.55, stereoBaseDistance);
  gallery.rotation.set(0, 0, 0);
  activeModel.rotation.y = 0;
  stereoPitch = 0;
  lastStereoFrameTime = null;
  camera.zoom = stereoBaseZoom;
  camera.updateProjectionMatrix();
  window.history.pushState({ stereoViewer: true }, "", "#stereo");
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
    try {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== "granted") showMessage("Motion permission was not granted. Allow motion access in browser settings and reload.");
    } catch (error) {
      showMessage(`Motion sensor permission failed: ${error.message}`);
    }
  }
  connectOrientation();
}

async function enterAr() {
  if (!navigator.xr) {
    showMessage("WebXR is unavailable in this browser. Use current Chrome on an ARCore-supported Android phone over HTTPS.");
    return;
  }
  startAr.disabled = true;
  try {
    const supported = await navigator.xr.isSessionSupported("immersive-ar");
    if (!supported) {
      showMessage("This browser/device does not support immersive AR. Try current Chrome on an ARCore-supported Android phone over HTTPS.");
      return;
    }

    xrSession = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay", "local-floor"],
      domOverlay: { root: document.querySelector("#controls") },
    });
    await renderer.xr.setSession(xrSession);
    scene.background = null;
    hitTestSource = await xrSession.requestHitTestSource({ space: await xrSession.requestReferenceSpace("viewer") });
    mode = "ar";
    startKeepingScreenAwake();
    welcome.classList.add("hidden");
    controls.classList.remove("hidden");
    placeButton.classList.remove("hidden");
    modeLabel.textContent = "Room-tracked AR";
    help.textContent = "Move the phone to scan the floor. Aim the ring, then tap Place here. Walk around while keeping the phone camera pointed at the object.";
    reticle = makeReticle();
    gallery.position.set(0, 0, 0);
    gallery.rotation.set(0, 0, 0);
    placed = false;
    xrSession.addEventListener("end", exitExperience, { once: true });
  } catch (error) {
    let cleanupError = "";
    if (xrSession) {
      try {
        await xrSession.end();
      } catch (endError) {
        cleanupError = ` The AR session also failed to close: ${endError.message}`;
      }
      xrSession = null;
    }
    scene.background = galleryBackground;
    showMessage(`Could not start room-tracked AR: ${error.message}.${cleanupError}`);
  } finally {
    startAr.disabled = false;
  }
}

function placeObject() {
  if (!latestHitMatrix || !activeModel) return;
  gallery.matrix.fromArray(latestHitMatrix);
  gallery.matrixAutoUpdate = false;
  gallery.matrixWorldNeedsUpdate = true;
  placed = true;
  reticle.visible = false;
  placeButton.classList.add("hidden");
  help.textContent = "Placed in the room. Move around it to inspect it; choose another object to swap the display.";
}

function exitExperience() {
  stopKeepingScreenAwake();
  hitTestSource?.cancel();
  hitTestSource = null;
  xrSession = null;
  if (reticle) {
    scene.remove(reticle);
    reticle.geometry.dispose();
    reticle.material.dispose();
    reticle = null;
  }
  gallery.matrixAutoUpdate = true;
  gallery.matrix.identity();
  gallery.position.set(0, 0, 0);
  gallery.rotation.set(0, 0, 0);
  mode = "home";
  stereoPitch = 0;
  lastStereoFrameTime = null;
  camera.zoom = stereoBaseZoom;
  camera.updateProjectionMatrix();
  scene.background = galleryBackground;
  placed = false;
  latestHitMatrix = null;
  disconnectOrientation();
  document.body.classList.remove("stereo-mode");
  welcome.classList.remove("hidden");
  controls.classList.add("hidden");
  if (window.location.hash === "#stereo") {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  placeButton.classList.add("hidden");
  placeButton.disabled = true;
  if (deferredMessage) {
    const text = deferredMessage;
    deferredMessage = null;
    showMessage(text);
  }
}

startStereo.addEventListener("click", enterStereo);
startAr.addEventListener("click", enterAr);
document.querySelector("#exit").addEventListener("click", () => {
  if (xrSession) xrSession.end();
  else exitExperience();
});
placeButton.addEventListener("click", placeObject);
renderer.domElement.addEventListener("pointerdown", () => {
  if (mode === "ar" && latestHitMatrix && !placed) placeObject();
});
swapEyesButton.addEventListener("click", () => {
  swapEyes = !swapEyes;
  swapEyesButton.textContent = swapEyes ? "Eyes swapped" : "Swap eyes";
});
objectPicker.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-object]");
  if (button) chooseObject(button.dataset.object);
});
window.addEventListener("popstate", () => {
  if (mode === "stereo") exitExperience();
});
window.addEventListener("keydown", (event) => {
  if (mode === "stereo" && event.key === "Escape") {
    event.preventDefault();
    window.history.back();
  }
});
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", resize);
document.addEventListener("visibilitychange", handleVisibilityChange);
loadModelsFromFolder();

document.querySelector("#support-note").textContent =
  "In stereo mode, hold the phone upright and point it at the horizon to stop. Tilt up to move closer and magnify details; tilt down to zoom out and retreat. Turn left/right to spin the object.";
