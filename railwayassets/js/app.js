// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (c) 2026 Tophacks - see NOTICE (attribution required; commercial use needs a licence)
// RailwayAssets viewer + physics lab. Serve the repository root (python -m http.server) and open /viewer/.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { TrainL1JS } from "./physics_l1.js";
import { Track, vehiclePose, drawStations } from "./track.js";

const ROOT = ".";
const CONSIST = "via-rail.venture-standard-6";
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ scene
const host = $("scene");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.shadowMap.enabled = true;
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9d3dc);
scene.fog = new THREE.Fog(0xc9d3dc, 120, 600);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(30, 40, 20); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 1, far: 300 });
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x4a4a40, 0.6));
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 2000);
camera.position.set(12, 5, 17);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-6, 2, 0);

// track: rails, ties, ballast swept along the selected alignment (viewer/data/tracks.json, js/track.js).
// World (x east, y north, z up) -> three.js (x, z, -y), the glTF frame; top of rail at height 0.
const S_START = 200;                       // chainage of the front coupler face when the lab position is 0
const GAUGE = 1.435;
let trackGroup = null, track = null, tracksData = null;
const W3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.8; ground.receiveShadow = true; scene.add(ground);

// a prism swept along the track: cross-section given as [lateral, height] pairs (left of track = +lateral)
function sweep(stations, section, material) {
  const pos = [], idx = [], m = section.length;
  for (const s of stations) {
    const p = track.at(s), nx = -Math.sin(p.heading), ny = Math.cos(p.heading);
    for (const [l, h] of section) pos.push(p.x + nx * l, h, -(p.y + ny * l));
  }
  for (let i = 0; i < stations.length - 1; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; return mesh;
}

function buildTrack(key) {
  track = new Track(tracksData.tracks[key]);
  if (trackGroup) scene.remove(trackGroup);
  trackGroup = new THREE.Group(); scene.add(trackGroup);
  const st = drawStations(track);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x6b5a4c, metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide });
  for (const sg of [1, -1]) {
    const c = sg * (GAUGE / 2 + 0.035);
    trackGroup.add(sweep(st, [[c + 0.035, -0.17], [c + 0.035, 0], [c - 0.035, 0], [c - 0.035, -0.17]], railMat));
  }
  trackGroup.add(sweep(st, [[2.6, -0.82], [1.55, -0.42], [-1.55, -0.42], [-2.6, -0.82]],
    new THREE.MeshStandardMaterial({ color: 0x5c5955, roughness: 1 })));
  const n = Math.floor(track.length / 0.61);
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.23, 2.59), new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const p = track.at(i * 0.61);
    ties.setMatrixAt(i, m.compose(W3(p.x, p.y, -0.3), q.setFromAxisAngle(up, p.heading), one));
  }
  ties.receiveShadow = true; trackGroup.add(ties);
  const postGeo = new THREE.BoxGeometry(0.1, 1.2, 0.1);
  for (let k = 0; k <= track.length; k += 100) {
    const p = track.at(k);
    const post = new THREE.Mesh(postGeo, new THREE.MeshStandardMaterial({ color: k % 1000 ? 0xdddddd : 0xe0a400 }));
    post.position.copy(W3(p.x - 3.2 * Math.sin(p.heading), p.y + 3.2 * Math.cos(p.heading), -0.2)); trackGroup.add(post);
  }
  $("trackinfo").textContent = `${track.name} · ${(track.length / 1000).toFixed(3)} km${track.closed ? " loop" : ""}`;
  placeTrain(true);
}

// ------------------------------------------------------------------ assets (whole consist)
// One glTF per vehicle type and LOD; each vehicle is a clone (shared geometry + role materials),
// placed at its centre relative to the front coupler face (viewer/data/<consist>.json, from the
// same consist specification the physics uses) and turned 180 deg when the consist marks it reversed.
let trainGroup = null, finishes = null, wheelNodes = [], metas = {}, placed = [], lastLead = null;
const loader = new GLTFLoader();
const roleMaterials = new Map();

async function loadJSON(p) { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); }

function linearColor(c) { return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace); }

async function applyLivery(id) {
  const liv = await loadJSON(`${ROOT}/specifications/liveries/${id}.json`);
  for (const [role, mats] of roleMaterials) {
    const fin = liv.roles?.[role] || finishes.default_role_finish[role];
    const f = fin && finishes.finishes[fin];
    if (!f) continue;
    for (const m of mats) {
      m.color = linearColor(f.color);
      m.metalness = f.metallic ?? 0; m.roughness = f.roughness ?? 0.5;
      if ("clearcoat" in m) { m.clearcoat = f.coat ?? 0; m.clearcoatRoughness = f.coat_roughness ?? 0.1; }
      m.needsUpdate = true;
    }
  }
}

async function loadLOD(lod) {
  const only = $("show").value === "loco";
  const vehicles = only ? data.vehicles.slice(0, 1) : data.vehicles;
  const ids = [...new Set(vehicles.map((v) => v.spec))];
  const scenes = {};
  await Promise.all(ids.map(async (id) => {
    scenes[id] = (await loader.loadAsync(`${ROOT}/exports/glb/${id}.lod${lod}.glb`)).scene;
  }));
  if (trainGroup) scene.remove(trainGroup);
  trainGroup = new THREE.Group();
  roleMaterials.clear(); wheelNodes = []; placed = []; doorMarks = [];
  for (const v of vehicles) {
    const veh = scenes[v.spec].clone();
    const sk = Object.fromEntries(metas[v.spec].sockets.map((k) => [k.id, k.position]));
    const bogies = {};
    veh.traverse((o) => { const b = /_bogie_([AB])$/.exec(o.name); if (b) bogies[b[1]] = { node: o, y0: o.rotation.y }; });
    placed.push({ v, veh, tc: sk.bogie_A_pivot[0] - sk.bogie_B_pivot[0], bogies });
    const r = metas[v.spec].components.find((c) => c.kind === "wheelset_pivot").rolling_radius;
    veh.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (!roleMaterials.has(m.name)) roleMaterials.set(m.name, new Set()); roleMaterials.get(m.name).add(m); }
      }
      if (/_axle\d$/.test(o.name)) wheelNodes.push({ node: o, r, sgn: v.reversed ? -1 : 1 });
    });
    trainGroup.add(veh);
  }
  scene.add(trainGroup);
  placeTrain(true);
  await applyLivery($("livery").value);
  $("assetinfo").innerHTML = ids.map((id) => {
    const m = metas[id], L = m.lods.find((x) => x.level === lod);
    const n = vehicles.filter((v) => v.spec === id).length;
    return `<span class="badge">${m.status}</span> ${n > 1 ? n + " × " : ""}${m.name}\n` +
      `  LOD${lod}: ${L.triangles.toLocaleString()} triangles · ${m.dimensions.length.toFixed(3)} × ${m.dimensions.width.toFixed(3)} × ${m.dimensions.height.toFixed(2)} m`;
  }).join("\n");
}

// ------------------------------------------------------------------ physics
let data, train, trace = [], running = true;
function newTrain() {
  train = new TrainL1JS(data, { gradient: Number($("grade").value) / 1000, rail: $("rail").value, dt: 0.1 });
  trace = []; $("emerg").classList.remove("on");
  applyControls();
}
function applyControls() {
  train.rail = $("rail").value;
  train.gradient = Number($("grade").value) / 1000;
  train.setThrottle(Number($("throttle").value));
  if (!$("emerg").classList.contains("on")) train.setBrake(Number($("brake").value));
  train.setDynamicBrake(Number($("dynbrake").value));
  for (const id of ["throttle", "brake", "dynbrake"]) $(id + "_o").textContent = Math.round(Number($(id).value) * 100) + "%";
}
for (const id of ["throttle", "brake", "dynbrake", "rail", "grade"]) $(id).addEventListener("input", applyControls);
$("emerg").onclick = () => { const on = !$("emerg").classList.contains("on"); $("emerg").classList.toggle("on", on); train.emergency(on); if (!on) applyControls(); };
$("reset").onclick = () => { newTrain(); placeTrain(true); };
$("csv").onclick = () => {
  const head = "t_s,s_m,v_m_s,a_m_s2,traction_N,friction_brake_N,dynamic_brake_N,fuel_kg\n";
  const blob = new Blob([head + trace.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "railwayassets_lab.csv"; a.click();
};

function readout() {
  const f = train.last, e = train.energy();
  const rows = [
    ["Time", `${train.t.toFixed(1)} s`], ["Speed", `${(train.velocity * 3.6).toFixed(1)} km/h`],
    ["Acceleration", `${train.acc.toFixed(3)} m/s²`], ["Distance", `${(train.position / 1000).toFixed(3)} km`],
    ["Traction / demand", `${(f.traction / 1e3).toFixed(0)} / ${(f.traction_demand / 1e3).toFixed(0)} kN`],
    ["Adhesion limit", `${(f.adhesion_limit / 1e3).toFixed(0)} kN${f.slip ? " · SLIP" : ""}`],
    ["Friction brake", `${(f.friction_brake / 1e3).toFixed(0)} kN${f.slide ? " · WSP" : ""}`],
    ["Dynamic brake", `${(f.dynamic_brake / 1e3).toFixed(0)} kN`],
    ["Resistance", `${((f.mechanical + f.aero) / 1e3).toFixed(1)} kN`], ["Gradient force", `${(f.gravity / 1e3).toFixed(1)} kN`],
    ["Engine power", `${(f.engine_power / 1e6).toFixed(2)} MW`], ["Fuel used", `${(e.fuel_mass / 0.835).toFixed(1)} L`],
  ];
  $("readout").innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("");
}

function chart() {
  const c = $("chart"), g = c.getContext("2d"), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = "#2a2f36"; g.fillStyle = "#9aa3ad"; g.font = "10px system-ui";
  for (let v = 0; v <= 200; v += 50) { const y = H - 14 - (v / 210) * (H - 24); g.beginPath(); g.moveTo(28, y); g.lineTo(W, y); g.stroke(); g.fillText(v, 4, y + 3); }
  if (trace.length < 2) return;
  const t0 = Math.max(0, train.t - 600), span = Math.max(60, train.t - t0);
  g.strokeStyle = "#e0a400"; g.lineWidth = 1.5; g.beginPath();
  let first = true;
  for (const r of trace) {
    if (r[0] < t0) continue;
    const x = 28 + ((r[0] - t0) / span) * (W - 30), y = H - 14 - (r[2] * 3.6 / 210) * (H - 24);
    first ? g.moveTo(x, y) : g.lineTo(x, y); first = false;
  }
  g.stroke(); g.fillText("speed [km/h], last 10 min", 32, 10);
}

// Each vehicle body sits on the chord between its bogie pivots (vehiclePose), bogies follow the track tangent.
// The lab position is the front coupler face of vehicle 0; vehicle centres are offsets from it (consist data).
function placeTrain(jump) {
  if (!track || !trainGroup) return;
  const sFront = S_START + (train ? train.position : 0);
  for (const { v, veh, tc, bogies } of placed) {
    const p = vehiclePose(track, sFront + v.centre, tc);
    veh.position.copy(W3(p.x, p.y));
    veh.rotation.y = p.yaw + (v.reversed ? Math.PI : 0);
    // bogie A is at the vehicle's local +x: the leading pivot unless the vehicle runs reversed
    if (bogies.A) bogies.A.node.rotation.y = bogies.A.y0 + p.bogieYaw[v.reversed ? 1 : 0];
    if (bogies.B) bogies.B.node.rotation.y = bogies.B.y0 + p.bogieYaw[v.reversed ? 0 : 1];
  }
  const lead = placed[0].veh.position.clone();
  if (!jump && lastLead) {
    const d = lead.clone().sub(lastLead);
    camera.position.add(d); controls.target.add(d);
  } else {
    // frame the train from its outside, a little ahead of the leading cab
    const h = track.at(sFront).heading;
    controls.target.copy(lead).add(new THREE.Vector3(-6 * Math.cos(h), 2, 6 * Math.sin(h)));
    camera.position.copy(lead).add(new THREE.Vector3(12 * Math.cos(h) + 17 * Math.sin(h), 5, -12 * Math.sin(h) + 17 * Math.cos(h)));
  }
  sun.target.position.copy(lead); sun.position.copy(lead).add(new THREE.Vector3(60, 80, 40));
  lastLead = lead;
}

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let acc = 0, lastSample = -1;
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

function frame() {
  const dtw = Math.min(clock.getDelta(), 0.1);
  if (train && running) {
    acc += dtw * Number($("speedup").value);
    let n = 0;
    while (acc >= train.dt && n < 400) {
      const v0 = train.velocity;
      train.step(); acc -= train.dt; n++;
      const ds = (train.velocity + v0) * 0.5 * train.dt;
      for (const w of wheelNodes) w.node.rotateZ(-w.sgn * ds / w.r);
      if (Math.floor(train.t) !== lastSample) {
        lastSample = Math.floor(train.t);
        const f = train.last;
        trace.push([train.t.toFixed(1), train.position.toFixed(3), train.velocity.toFixed(4), train.acc.toFixed(4),
          f.traction.toFixed(0), f.friction_brake.toFixed(0), f.dynamic_brake.toFixed(0), train.energy().fuel_mass.toFixed(3)]);
      }
    }
    placeTrain(false);
    readout(); chart();
  }
  demoTick(dtw);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}


// ------------------------------------------------------------------ demo: scenes, camera shots, guided tour
// Scenes: the line (physics lab), Brampton station (founder-approved station GLB) and Willowbrook yard (planning
// layout GLB). Door shots aim at the door leaves from the vehicle generators (Venture: No. 2 end, x = -11.884..-11.020 m,
// z 1.30..3.30 m; SCV-42 cab door x 7.35..8.15 m, z 1.30..3.95 m). Switch markers are schematic (see data/yard-willowbrook.json).
const DOORS = { "via-rail.siemens-venture-coach": [-11.452, 2.30, 1.63], "via-rail.siemens-venture-cab-car": [-11.452, 2.30, 1.64],
                "via-rail.siemens-scv42": [7.75, 2.60, 1.57] };
const DOOR_SIZE = { "via-rail.siemens-venture-coach": [0.864, 2.0], "via-rail.siemens-venture-cab-car": [0.864, 2.0], "via-rail.siemens-scv42": [0.80, 2.65] };
let doorMarks = [];
function showDoorMarks(on) {          // outline of each door leaf (both sides) while the camera is on doors
  if (!doorMarks.length && on) for (const p of placed) {
    const d = DOORS[p.v.spec]; if (!d) continue;
    const [w, h] = DOOR_SIZE[p.v.spec];
    for (const sg of [1, -1]) {
      const z = sg * (d[2] + 0.03), x0 = d[0] - w / 2, x1 = d[0] + w / 2, y0 = d[1] - h / 2, y1 = d[1] + h / 2;
      const g = new THREE.BufferGeometry().setFromPoints([V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z), V(x0, y0, z)]);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x00e0ff })); p.veh.add(l); doorMarks.push(l);
    }
  }
  for (const l of doorMarks) l.visible = on;
}
const STATION_X = 124.5, YARD_X = 230;
let extras = null, yardData = null, mode = "line", tween = null, shotIdx = {}, tour = null;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });

function shadowAll(g) { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }
function extraTrack(lateral) {          // a second straight track beside the line (lateral + = north)
  const st = drawStations(track), c = GAUGE / 2 + 0.035, rail = mat(0x6b5a4c, { metalness: 0.6, side: THREE.DoubleSide });
  for (const sg of [1, -1]) extras.add(sweep(st, [[lateral + sg * c + 0.035, -0.17], [lateral + sg * c + 0.035, 0], [lateral + sg * c - 0.035, 0], [lateral + sg * c - 0.035, -0.17]], rail));
  extras.add(sweep(st, [[lateral + 2.6, -0.82], [lateral + 1.55, -0.42], [lateral - 1.55, -0.42], [lateral - 2.6, -0.82]], mat(0x5c5955, { roughness: 1 })));
}
function addSwitches(d) {               // schematic switch stand, point tips, tie rod and frog plate at every turnout
  const R = d.lead_radius, a = d.alpha, arc = R * a, off1 = R * (1 - Math.cos(a));
  const sFrog = arc + (1.505 - off1) / Math.sin(a), xFrog = R * Math.sin(a) + (sFrog - arc) * Math.cos(a);
  const yellow = mat(0xf2c200), dark = mat(0x22262b), steel = mat(0x8a8f96, { metalness: 0.7 });
  for (const t of d.turnouts) {
    const x = YARD_X + t.x, sd = t.side;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.35), dark); stand.position.copy(W3(x - 1.5, -sd * 3.0, 0.15)); extras.add(stand);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24), mat(0x1aa34a, { emissive: 0x0a4020 }));
    disc.rotation.z = Math.PI / 2; disc.position.copy(W3(x - 1.5, -sd * 3.0, 0.95)); extras.add(disc);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.9), dark); lever.position.copy(W3(x - 1.5, -sd * 2.6, 0.75)); extras.add(lever);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 4.6), steel); rod.position.copy(W3(x + 0.4, -sd * 0.7, -0.12)); extras.add(rod);
    for (const sg of [1, -1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.03, 0.09), yellow); tip.position.copy(W3(x + 1.1, sg * 0.7525, 0.005)); extras.add(tip); }
    const frog = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.03, 0.5), yellow);
    frog.position.copy(W3(x + xFrog, sd * 0.7525, 0.005)); frog.rotation.y = -sd * a / 2; extras.add(frog);
  }
}
async function setMode(m) {
  mode = m; $("mode").value = m;
  if (extras) scene.remove(extras);
  extras = new THREE.Group(); scene.add(extras);
  $("track").disabled = m !== "line";
  if (m !== "line") $("track").value = "straight"; else if ($("track").value === "straight") $("track").value = "oval600";
  $("throttle").value = 0; $("brake").value = 0; newTrain();
  buildTrack($("track").value);
  if (m === "station") {
    const g = (await loader.loadAsync("exports/glb/stations/gta.brampton.lod1.glb")).scene;
    g.position.set(STATION_X, 0, 2.25); shadowAll(g); extras.add(g); extraTrack(-4.5);
  } else if (m === "yard") {
    const g = (await loader.loadAsync("exports/glb/stations/yards/go.willowbrook-rmf.lod1.glb")).scene;
    g.position.set(YARD_X, 0, 0); shadowAll(g); extras.add(g);
    yardData = yardData || await loadJSON("data/yard-willowbrook.json"); addSwitches(yardData);
  }
  $("sceneinfo").textContent = { line: "Line: drive the trainset with the physics lab.",
    station: "Brampton GO station (FOUNDER APPROVED visual); trainset stopped at the north platform.",
    yard: "Willowbrook RMF ladder (planning layout, AWAITING VISUAL REVIEW); switch markers are schematic." }[m];
  shot("overview");
}

function go(pos, tgt, dur = 1.4) { tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, k: 0, dur }; }
const ray = new THREE.Raycaster();
function clearView(from, to) {          // no station/yard geometry between the camera and the door
  if (!extras) return true;
  const dir = to.clone().sub(from), dist = dir.length();
  ray.set(from, dir.normalize()); ray.far = dist - 0.5;
  return ray.intersectObject(extras, true).length === 0;
}
function doorTargets() {
  return placed.filter((p) => DOORS[p.v.spec]).filter((p, i, arr) => arr.findIndex((q) => q.v.spec === p.v.spec) === i).map((p) => {
    const [x, y, z] = DOORS[p.v.spec];
    const c = p.veh.localToWorld(V(x, y, 0)), along = p.veh.localToWorld(V(x + 1, y, 0)).sub(c).normalize();
    const sides = [p.veh.localToWorld(V(x, y, z)), p.veh.localToWorld(V(x, y, -z))].sort((a, b) => a.z - b.z);   // north (platform) side first
    let best = null;
    for (const door of sides) for (const [o, a, h] of [[7.5, 2.0, 0.2], [7.5, -2.0, 0.2], [5.0, 0.8, 0.6], [9.0, 3.0, 2.5]]) {
      const out = door.clone().sub(c).setY(0).normalize();
      const pos = door.clone().addScaledVector(out, o).addScaledVector(along, a).add(V(0, h, 0));
      if (!best) best = { pos, tgt: door };
      if (clearView(pos, door)) return { label: `${p.v.label} door`, tgt: door, pos };
    }
    return { label: `${p.v.label} door`, ...best };
  });
}
function shot(name) {
  showDoorMarks(name === "doors");
  let label = name;
  if (name === "overview") {
    if (mode === "yard") go(V(YARD_X + 120, 75, 110), V(YARD_X + 260, 0, 0));
    else if (mode === "station") go(V(STATION_X - 140, 28, -70), V(STATION_X, 0, 0));
    else { tween = null; placeTrain(true); }
  } else if (name === "doors") {
    const d = doorTargets(), i = (shotIdx.doors = ((shotIdx.doors ?? -1) + 1) % d.length);
    go(d[i].pos, d[i].tgt); label = d[i].label;
  } else if (name === "switches") {
    if (mode !== "yard") return setMode("yard").then(() => shot("switches"));
    const n = Math.min(4, yardData.turnouts.length), i = (shotIdx.sw = ((shotIdx.sw ?? -1) + 1) % n), t = yardData.turnouts[i];
    const x = YARD_X + t.x;
    go(W3(x - 14, -t.side * 7, 3.2), W3(x + 12, t.side * 2.5, 0)); label = `switch ${i + 1} (${t.track}, ${t.role})`;
  } else if (name === "platform") {
    if (mode !== "station") return setMode("station").then(() => shot("platform"));
    go(W3(STATION_X - 75, 4.2, 1.85), W3(STATION_X + 10, 1.4, 1.6)); label = "north platform";
  } else if (name === "bogies") {
    const p = placed[Math.min(1, placed.length - 1)], b = p.veh.localToWorld(V(-8.0, 0.6, 0));
    const out = p.veh.localToWorld(V(-8.0, 0.6, -6)).sub(b).normalize();
    go(b.clone().addScaledVector(out, 5).add(V(0, 0.3, 0)), b); label = "bogie";
  } else if (name === "cab") {
    const p = placed[0], f = p.veh.localToWorld(V(10.9, 2.6, 0)), fw = p.veh.localToWorld(V(20, 2.6, 0)).sub(f).normalize();
    go(f.clone().addScaledVector(fw, 16).add(V(3, 1.0, 3)), f); label = "cab end";
  }
  $("shotinfo").textContent = "Camera: " + label;
}
function demoTick(dt) {
  if (tween) {
    tween.k = Math.min(1, tween.k + dt / tween.dur);
    const e = tween.k < 0.5 ? 2 * tween.k * tween.k : 1 - Math.pow(-2 * tween.k + 2, 2) / 2;
    camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.t0, tween.t1, e);
    if (tween.k >= 1) tween = null;
  }
  window.__tweenDone = !tween;
  if (false) {
  }
  if (tour) {
    tour.t -= dt;
    if (tour.t <= 0) {
      const step = TOUR[tour.i++ % TOUR.length]; tour.t = step.d;
      Promise.resolve(step.mode && step.mode !== mode ? setMode(step.mode) : null).then(() => {
        if (step.throttle !== undefined) { $("throttle").value = step.throttle; applyControls(); }
        if (step.shot) shot(step.shot);
        $("tourinfo").textContent = step.say || "";
      });
    }
  }
}
const TOUR = [
  { mode: "station", shot: "overview", d: 6, say: "Brampton GO: platforms, shelters and the raised boarding pad." },
  { shot: "doors", d: 5, say: "SCV-42 cab door." }, { shot: "doors", d: 5, say: "Venture coach plug door (No. 2 end)." },
  { shot: "doors", d: 5, say: "Venture cab car door." }, { shot: "platform", d: 6, say: "Along the north platform at the 127 mm edge." },
  { mode: "yard", shot: "overview", d: 6, say: "Willowbrook RMF: lead, turnout ladder, sheds, wash and fuel tracks." },
  { shot: "switches", d: 5, say: "Turnout: switch stand, point tips, tie rod and frog." }, { shot: "switches", d: 5 },
  { shot: "switches", d: 5 }, { shot: "overview", throttle: 0.25, d: 10, say: "The trainset pulls onto the yard lead." },
  { shot: "doors", d: 6, say: "Doors while moving." },
  { mode: "line", shot: "overview", throttle: 0.6, d: 10, say: "On the line: physics lab running (L1 model)." },
  { shot: "bogies", d: 6, say: "Bogies follow the track; wheels turn with distance." }, { shot: "cab", d: 6, throttle: 0, say: "Cab end." },
];
function startTour(on) { tour = on ? { i: 0, t: 0 } : null; $("tour").classList.toggle("on", on); $("tour").textContent = on ? "Stop tour" : "Play guided tour"; if (!on) $("tourinfo").textContent = ""; }

async function main() {
  resize();
  [finishes, data, tracksData] = await Promise.all([loadJSON("data/finishes.json"), loadJSON(`data/${CONSIST}.json`), loadJSON("data/tracks.json")]);
  $("track").innerHTML = Object.entries(tracksData.tracks).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("");
  $("track").value = "oval600";
  for (const id of new Set(data.vehicles.map((v) => v.spec))) metas[id] = await loadJSON(`${ROOT}/assets/vehicles/${id}/metadata.json`);
  $("consistname").textContent = data.name;
  await loadLOD(1);
  buildTrack($("track").value);
  $("track").onchange = () => buildTrack($("track").value);
  $("lod").onchange = () => loadLOD(Number($("lod").value));
  $("show").onchange = () => loadLOD(Number($("lod").value));
  $("livery").onchange = () => applyLivery($("livery").value);
  newTrain();
  $("mode").onchange = () => setMode($("mode").value);
  for (const b of document.querySelectorAll("[data-shot]")) b.onclick = () => { startTour(false); shot(b.dataset.shot); };
  $("tour").onclick = () => startTour(!tour);
  await setMode(new URLSearchParams(location.search).get("scene") || "station");
  frame();
  if (!new URLSearchParams(location.search).has("notour")) startTour(true);
}
main().catch((e) => { $("assetinfo").textContent = "Error: " + e.message; console.error(e); });
