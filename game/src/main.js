/* Skyline Rings — Golden Hour Run. Flight model, HUD, cameras, scoring, shot staging. */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var SHOT = params.get('shot'); // hero | cockpit | ring | landing

  var canvas = document.getElementById('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 20000);
  var world = window.SkyWorld.build(scene);
  var aircraft = window.SkyAircraft.build();
  scene.add(aircraft.group);
  var RUNWAY = world.RUNWAY;
  var GEAR = 3.25;

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------------- state ----------------
  var S = {
    mode: 'title',            // title | flying | paused | ended | shot
    pos: new THREE.Vector3(RUNWAY.x, RUNWAY.y + GEAR, 740),
    quat: new THREE.Quaternion(),
    speed: 0, throttle: 0, vspeed: 0,
    airborne: false, started: false, time: 0, ringsPassed: 0, score: 0,
    cameraMode: 'chase', ended: false, endKind: '', landingQuality: 0,
    stall: false, bannerUntil: 0, warnBeepAt: 0, rollout: 0
  };
  var prevPos = S.pos.clone();
  var camQuat = new THREE.Quaternion();
  var camPos = new THREE.Vector3(0, 200, 900);
  var clock = new THREE.Clock();
  var elapsed = 0;

  function headingDeg() {
    var f = forward();
    var h = Math.atan2(f.x, -f.z) * 180 / Math.PI;
    return (h + 360) % 360;
  }
  function forward() { return new THREE.Vector3(0, 0, -1).applyQuaternion(S.quat); }
  function rightVec() { return new THREE.Vector3(1, 0, 0).applyQuaternion(S.quat); }
  function pitchRad() { return Math.asin(Math.max(-1, Math.min(1, forward().y))); }
  function bankRad() { return Math.asin(Math.max(-1, Math.min(1, -rightVec().y))); }

  function posePlane(x, y, z, heading, pitchDeg, bankDeg) {
    S.pos.set(x, y, z);
    var e = new THREE.Euler(pitchDeg * Math.PI / 180, -heading * Math.PI / 180,
                            -bankDeg * Math.PI / 180, 'YXZ');
    S.quat.setFromEuler(e);
    prevPos.copy(S.pos);
  }

  function resetRun() {
    posePlane(RUNWAY.x, RUNWAY.y + GEAR, 740, 0, 0, 0);
    S.speed = 0; S.throttle = 0; S.vspeed = 0; S.airborne = false;
    S.started = false; S.time = 0; S.ringsPassed = 0; S.score = 0;
    S.ended = false; S.endKind = ''; S.landingQuality = 0; S.rollout = 0;
    world.rings.forEach(function (r) { r.passed = false; });
    camQuat.copy(S.quat);
    camPos.copy(S.pos).add(new THREE.Vector3(0, 8, 32));
    setObjective('Full throttle (W), rotate at 80 kt, chase the golden ring.');
  }

  // ---------------- DOM / HUD ----------------
  function $(id) { return document.getElementById(id); }
  var bannerEl = $('banner'), warnEl = $('warn');
  function banner(text, secs) {
    bannerEl.textContent = text;
    bannerEl.style.opacity = '1';
    S.bannerUntil = elapsed + (secs || 2.2);
  }
  function setObjective(t) { $('objective').textContent = t; }

  // minimap static layer sampled from the real heightfield
  var mapStatic = document.createElement('canvas');
  mapStatic.width = mapStatic.height = 168;
  (function paintMap() {
    var g = mapStatic.getContext('2d');
    var img = g.createImageData(168, 168);
    for (var py = 0; py < 168; py++) {
      for (var px = 0; px < 168; px++) {
        var wx = -1500 + (px / 168) * 2600;
        var wz = -1700 + (py / 168) * 3400;
        var h = world.terrainHeight(wx, wz);
        var r, gg, b;
        if (h < 1) { r = 24; gg = 84; b = 116; }
        else if (h < 7) { r = 196; gg = 168; b = 106; }
        else if (h < 70) { r = 74; gg = 116; b = 58; }
        else if (h < 220) { r = 52; gg = 88; b = 52; }
        else if (h < 340) { r = 112; gg = 100; b = 92; }
        else { r = 238; gg = 234; b = 226; }
        var i = (py * 168 + px) * 4;
        img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  })();
  function mapXY(x, z) {
    return [((x + 1500) / 2600) * 168, ((z + 1700) / 3400) * 168];
  }

  function drawCompass(hdg) {
    var c = $('compass'), g = c.getContext('2d');
    g.clearRect(0, 0, 420, 34);
    g.fillStyle = 'rgba(8,18,38,0.55)';
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, 420, 34, 8) : g.rect(0, 0, 420, 34); g.fill();
    g.strokeStyle = 'rgba(125,220,255,0.45)'; g.stroke();
    var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    g.textAlign = 'center';
    for (var d = -60; d <= 60; d += 5) {
      var deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
      var x = 210 + (deg - hdg + 540) % 360 - 180;
      x = 210 + ((deg - hdg + 540) % 360 - 180) * 3.4;
      if (x < 8 || x > 412) continue;
      var major = deg % 30 === 0;
      g.strokeStyle = major ? '#ffe9b0' : 'rgba(200,235,255,0.7)';
      g.lineWidth = major ? 2.4 : 1.4;
      g.beginPath(); g.moveTo(x, 13); g.lineTo(x, major ? 4 : 8); g.stroke();
      if (major) {
        g.fillStyle = names[deg] ? '#ffd98a' : '#cfeeff';
        g.font = 'bold ' + (names[deg] ? 15 : 12) + 'px Arial';
        g.fillText(names[deg] || String(deg / 10), x, 29);
      }
    }
    g.fillStyle = '#ffd24d';
    g.beginPath(); g.moveTo(210, 2); g.lineTo(203, 12); g.lineTo(217, 12); g.closePath(); g.fill();
  }

  function drawHorizon(pitch, bank) {
    var c = $('horizon'), g = c.getContext('2d');
    g.clearRect(0, 0, 96, 96);
    g.save();
    g.beginPath(); g.arc(48, 48, 45, 0, 7); g.clip();
    g.translate(48, 48); g.rotate(-bank);
    var py = pitch * 62;
    g.fillStyle = '#2a6ab8'; g.fillRect(-70, -80 + py, 140, 80);
    g.fillStyle = '#8a5a30'; g.fillRect(-70, py, 140, 80);
    g.fillStyle = '#ffe9b0'; g.fillRect(-70, py - 1.5, 140, 3);
    g.restore();
    g.beginPath(); g.arc(48, 48, 45, 0, 7);
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(125,220,255,0.8)'; g.stroke();
    g.strokeStyle = '#ffd24d'; g.lineWidth = 3.4;
    g.beginPath(); g.moveTo(24, 48); g.lineTo(40, 48); g.lineTo(48, 55);
    g.lineTo(56, 48); g.lineTo(72, 48); g.stroke();
  }

  function drawMinimap() {
    var c = $('minimap'), g = c.getContext('2d');
    g.drawImage(mapStatic, 0, 0);
    // runway
    var a = mapXY(RUNWAY.x - 32, RUNWAY.z - RUNWAY.len / 2);
    var b = mapXY(RUNWAY.x + 32, RUNWAY.z + RUNWAY.len / 2);
    g.fillStyle = '#e8e4d8'; g.fillRect(a[0], a[1], Math.max(3, b[0] - a[0]), b[1] - a[1]);
    // rings
    world.rings.forEach(function (r, i) {
      var p = mapXY(r.pos.x, r.pos.z);
      g.beginPath(); g.arc(p[0], p[1], i === S.ringsPassed ? 6 : 4, 0, 7);
      g.fillStyle = r.passed ? 'rgba(80,230,140,0.9)' : (i === S.ringsPassed ? '#ffd24d' : 'rgba(90,220,255,0.9)');
      g.fill();
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(0,10,30,0.8)'; g.stroke();
    });
    // plane arrow
    var pp = mapXY(S.pos.x, S.pos.z);
    g.save(); g.translate(pp[0], pp[1]); g.rotate(headingDeg() * Math.PI / 180);
    g.fillStyle = '#fff'; g.strokeStyle = '#c22430'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath();
    g.fill(); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(125,220,255,0.5)'; g.lineWidth = 2; g.strokeRect(1, 1, 166, 166);
  }

  function fmtTime(t) {
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  var panelTick = 0;
  function updateHUD() {
    var kt = S.speed * 1.944;
    var altFt = Math.max(0, S.pos.y * 3.281);
    var hdg = headingDeg();
    $('spdVal').textContent = Math.round(kt);
    $('altVal').textContent = Math.round(altFt).toLocaleString('en-US');
    $('vsVal').textContent = (S.vspeed >= 0 ? '+' : '') + Math.round(S.vspeed * 196.85 / 10) * 10;
    $('ringVal').textContent = S.ringsPassed + ' / 8';
    $('timeVal').textContent = fmtTime(S.time);
    $('scoreVal').textContent = S.score.toLocaleString('en-US');
    $('thrBar').style.width = Math.round(S.throttle * 100) + '%';
    $('thrPct').textContent = Math.round(S.throttle * 100) + '%';
    $('gearVal').textContent = '● GEAR DOWN  ·  CAM ' + S.cameraMode.toUpperCase() +
      (S.airborne ? '  ·  AIRBORNE' : '  ·  ON GROUND');
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    $('hdgRead').textContent = 'HDG ' + String(Math.round(hdg)).padStart(3, '0') + '° ' +
      dirs[Math.round(hdg / 45) % 8];
    drawCompass(hdg);
    drawHorizon(pitchRad(), bankRad());
    drawMinimap();

    // target arrow + distance
    var target = S.ringsPassed < 8 ? world.rings[S.ringsPassed].pos
                                   : new THREE.Vector3(RUNWAY.x, 60, RUNWAY.z + 300);
    var dx = target.x - S.pos.x, dz = target.z - S.pos.z;
    var dist = Math.hypot(dx, dz, target.y - S.pos.y);
    var bearing = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
    var rel = ((bearing - hdg + 540) % 360) - 180;
    var arrow = $('targetArrow');
    arrow.style.transform = 'translateX(-50%) rotate(' + rel + 'deg)';
    arrow.style.color = Math.abs(rel) < 12 ? '#7dff9a' : '#ffd24d';
    $('targetDist').textContent = (S.ringsPassed < 8 ? 'RING ' + (S.ringsPassed + 1) : 'RUNWAY 36') +
      ' · ' + (dist > 950 ? (dist / 1000).toFixed(1) + ' KM' : Math.round(dist) + ' M');

    if (S.cameraMode === 'cockpit' && (panelTick++ % 3 === 0)) {
      aircraft.drawPanel({
        speedKt: kt, altFt: altFt, throttle: S.throttle,
        vsFpm: S.vspeed * 196.85, pitch: pitchRad(), roll: bankRad(),
        heading: hdg, rings: S.ringsPassed, stall: S.stall,
        ringNear: dist < 420
      });
    }
  }

  // ---------------- input ----------------
  var keys = {};
  var mouse = { x: 0, y: 0, active: false };
  window.addEventListener('keydown', function (ev) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(ev.code) >= 0) ev.preventDefault();
    keys[ev.code] = true;
    window.SkyAudio.init();
    if (S.mode === 'title' && (ev.code === 'Enter' || ev.code === 'Space')) startGame();
    else if (ev.code === 'KeyC' && (S.mode === 'flying' || S.mode === 'shot')) toggleCamera();
    else if (ev.code === 'KeyR' && S.mode !== 'title') { hideEnd(); resetRun(); S.mode = 'flying'; banner('RESET — RUNWAY 36', 1.6); }
    else if (ev.code === 'KeyP' && (S.mode === 'flying' || S.mode === 'paused')) {
      S.mode = S.mode === 'flying' ? 'paused' : 'flying';
      banner(S.mode === 'paused' ? '❚❚ PAUSED' : '▶ RESUMED', 1.4);
    }
  });
  window.addEventListener('keyup', function (ev) { keys[ev.code] = false; });
  window.addEventListener('mousemove', function (ev) {
    mouse.x = (ev.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (ev.clientY / window.innerHeight) * 2 - 1;
    mouse.active = true;
  });
  window.addEventListener('mousedown', function () { window.SkyAudio.init(); });

  function toggleCamera() {
    S.cameraMode = S.cameraMode === 'chase' ? 'cockpit' : 'chase';
    applyCameraMode();
    banner(S.cameraMode === 'cockpit' ? 'COCKPIT CAM' : 'CHASE CAM', 1.2);
  }
  function applyCameraMode() {
    var cockpit = S.cameraMode === 'cockpit';
    aircraft.cockpit.visible = cockpit;
    aircraft.canopy.visible = !cockpit;
    if (cockpit) panelTick = 0;
  }

  // ---------------- game flow ----------------
  function showHud(show) {
    ['compassWrap', 'leftHud', 'rightHud', 'throttleWrap', 'mapWrap', 'reticle',
     'targetArrow', 'targetDist', 'hint'].forEach(function (id) {
      $(id).classList.toggle('hidden', !show);
    });
  }
  function startGame() {
    window.SkyAudio.init();
    $('title').classList.add('hidden');
    hideEnd();
    resetRun();
    S.mode = 'flying';
    showHud(true);
    banner('CLEARED FOR TAKEOFF — RWY 36', 2.6);
    $('status').textContent = 'Flight started. Throttle up with W.';
  }
  function hideEnd() { $('end').style.display = 'none'; }
  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', startGame);

  function endRun(kind, title, detail) {
    S.mode = 'ended'; S.ended = true; S.endKind = kind;
    var rank = '—';
    if (kind === 'landed') {
      rank = S.score >= 10500 ? 'S' : S.score >= 9000 ? 'A' : S.score >= 6800 ? 'B' : 'C';
      window.SkyAudio.jingle();
    } else {
      window.SkyAudio.thud();
    }
    $('endTitle').textContent = title;
    $('rankBig').textContent = rank;
    $('rankBig').style.color = kind === 'landed' ? '#ffd24d' : '#ff7a6a';
    $('endStats').innerHTML = detail;
    $('end').style.display = 'flex';
    $('status').textContent = title + ' Score ' + S.score;
  }

  function groundInfo() {
    var onRunway = Math.abs(S.pos.x - RUNWAY.x) < RUNWAY.wid / 2 + 6 &&
                   Math.abs(S.pos.z - RUNWAY.z) < RUNWAY.len / 2 + 10;
    var terrain = world.terrainHeight(S.pos.x, S.pos.z);
    var y = onRunway ? RUNWAY.y : Math.max(terrain, 0);
    return { y: y, onRunway: onRunway, water: !onRunway && terrain < 0.5 };
  }

  function passRing(idx) {
    var ring = world.rings[idx];
    ring.passed = true;
    S.ringsPassed++;
    S.score += 1000;
    window.SkyAudio.ringChime(S.ringsPassed);
    if (S.ringsPassed >= 8) {
      banner('ALL RINGS! LAND ON RWY 36', 3);
      setObjective('All 8 rings! Line up on runway 36 and land gently.');
    } else {
      banner('RING ' + S.ringsPassed + ' / 8  +1000', 1.8);
      setObjective('Ring ' + (S.ringsPassed + 1) + ' of 8 — follow the golden beacon.');
    }
  }

  function checkRingCrossing() {
    if (S.ringsPassed >= 8 || !S.airborne) return;
    var ring = world.rings[S.ringsPassed];
    var normal = new THREE.Vector3(0, 0, 1).applyQuaternion(ring.group.quaternion);
    var dPrev = prevPos.clone().sub(ring.pos).dot(normal);
    var dNow = S.pos.clone().sub(ring.pos).dot(normal);
    var crossed = (dPrev <= 0 && dNow > 0) || (dPrev >= 0 && dNow < 0);
    if (crossed) {
      var t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow) + 1e-6);
      var hit = prevPos.clone().lerp(S.pos, t);
      if (hit.distanceTo(ring.pos) < ring.radius + 4) { passRing(S.ringsPassed); return; }
    }
    if (S.pos.distanceTo(ring.pos) < 22) passRing(S.ringsPassed);
  }

  function touchdown(gi) {
    var vs = S.vspeed;
    var bank = Math.abs(bankRad());
    var hdgErr = Math.min(headingDeg(), 360 - headingDeg()); // vs north (36)
    if (gi.water) {
      endRun('crashed', 'DITCHED IN THE BAY',
        'The bay is not a runway.<br>Rings ' + S.ringsPassed + '/8 · Score ' + S.score.toLocaleString('en-US'));
      return;
    }
    if (vs < -11 || bank > 1.05 || (!gi.onRunway && S.speed > 34)) {
      endRun('crashed', gi.onRunway ? 'HARD IMPACT' : 'CRASHED',
        (vs < -11 ? 'Descent rate was far too high.' : 'Too fast / too steep for that surface.') +
        '<br>Rings ' + S.ringsPassed + '/8 · Score ' + S.score.toLocaleString('en-US'));
      return;
    }
    if (gi.onRunway && S.started && S.time > 20) {
      // a real landing: score it
      var vsScore = Math.max(0, 900 - Math.abs(vs) * 130);
      var alignScore = Math.max(0, 600 - hdgErr * 22);
      var speedScore = Math.max(0, 500 - Math.max(0, S.speed * 1.944 - 75) * 9);
      S.landingQuality = Math.round(vsScore + alignScore + speedScore);
      var timeBonus = S.ringsPassed >= 8 ? Math.max(0, Math.round((260 - S.time) * 8)) : 0;
      S.score += S.landingQuality + timeBonus;
      S.rollout = 0.0001; // start rollout timer; end screen when slow
      S.pendingEnd = {
        title: S.ringsPassed >= 8 ? 'GOLDEN HOUR CHAMPION!' : 'LANDED SAFELY',
        detail: 'Rings <b>' + S.ringsPassed + '/8</b> · Time <b>' + fmtTime(S.time) + '</b><br>' +
          'Landing quality <b>+' + S.landingQuality + '</b> (sink ' +
          Math.abs(Math.round(vs * 196.85)) + ' ft/min, alignment ' + Math.round(hdgErr) + '°)<br>' +
          (timeBonus ? 'Time bonus <b>+' + timeBonus + '</b><br>' : '') +
          'Final score <b>' + S.score.toLocaleString('en-US') + '</b>'
      };
      banner('TOUCHDOWN!', 2);
      setObjective('Roll out and brake with Space.');
    } else {
      banner(gi.onRunway ? 'TOUCHDOWN' : 'ROUGH FIELD LANDING', 2);
    }
    S.airborne = false;
    S.pos.y = gi.y + GEAR;
  }

  // ---------------- physics ----------------
  var tmpQ = new THREE.Quaternion(), tmpAxis = new THREE.Vector3();
  function rotLocal(axis, angle) {
    tmpQ.setFromAxisAngle(axis, angle);
    S.quat.multiply(tmpQ).normalize();
  }
  var AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);

  function step(dt) {
    // throttle
    if (keys.KeyW || keys.ShiftLeft || keys.ShiftRight) S.throttle = Math.min(1, S.throttle + dt * 0.55);
    if (keys.KeyS || keys.ControlLeft) S.throttle = Math.max(0, S.throttle - dt * 0.7);
    if (S.throttle > 0.08 && !S.started) { S.started = true; }
    if (S.started && !S.ended) S.time += dt;

    // control inputs
    var pitchIn = 0, rollIn = 0, yawIn = 0;
    if (keys.ArrowUp) pitchIn += 1;    // casual scheme: up = climb (matches mouse)
    if (keys.ArrowDown) pitchIn -= 1;
    if (keys.ArrowLeft) rollIn -= 1;
    if (keys.ArrowRight) rollIn += 1;
    if (mouse.active && !keys.ArrowUp && !keys.ArrowDown && !keys.ArrowLeft && !keys.ArrowRight) {
      rollIn = Math.max(-1, Math.min(1, mouse.x * 1.5));
      pitchIn = Math.max(-1, Math.min(1, -mouse.y * 1.35));
      if (Math.abs(rollIn) < 0.08) rollIn = 0;
      if (Math.abs(pitchIn) < 0.08) pitchIn = 0;
    }
    if (keys.KeyA) yawIn -= 1;
    if (keys.KeyD) yawIn += 1;
    var brake = !!keys.Space;

    var authority = S.airborne ? Math.max(0.35, Math.min(1.15, S.speed / 55)) : 0;
    if (S.airborne) {
      var pitchDelta = pitchIn * 0.62 * authority * dt;
      if ((pitchRad() > 0.62 && pitchDelta > 0) || (pitchRad() < -0.95 && pitchDelta < 0)) pitchDelta = 0;
      rotLocal(AX, pitchDelta);
      rotLocal(AZ, -rollIn * 1.9 * authority * dt);
      // gentle auto-level when hands off roll
      if (Math.abs(rollIn) < 0.05) rotLocal(AZ, bankRad() * 0.55 * dt);
      if (Math.abs(pitchIn) < 0.05) rotLocal(AX, -pitchRad() * 0.3 * dt);
      // coordinated turn from bank + rudder
      var turnRate = Math.max(-0.6, Math.min(0.6, 9.81 * Math.tan(bankRad()) / Math.max(30, S.speed)));
      tmpQ.setFromAxisAngle(AY, -(turnRate + yawIn * 0.32 * authority) * dt);
      S.quat.premultiply(tmpQ).normalize();
      // stall: nose drops, sink builds
      S.stall = S.speed < 36;
      if (S.stall) {
        rotLocal(AX, -0.5 * dt);
        if (elapsed > S.warnBeepAt) { window.SkyAudio.warnBeep(); S.warnBeepAt = elapsed + 0.9; }
      }
    } else {
      S.stall = false;
      // ground steering + keep wings level, nose level
      tmpQ.setFromAxisAngle(AY, -yawIn * 0.45 * Math.min(1, S.speed / 18) * dt);
      S.quat.premultiply(tmpQ).normalize();
      var level = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, -headingDeg() * Math.PI / 180, 0, 'YXZ'));
      S.quat.slerp(level, Math.min(1, dt * 5));
      // rotate for takeoff
      if (S.speed > 40 && pitchIn > 0.18) {
        S.airborne = true;
        rotLocal(AX, 0.16);
        banner('AIRBORNE — GEAR UP (FIXED)', 1.8);
        setObjective('Climb north through ring 1, over the departure end.');
      }
    }

    // speed dynamics
    var target = S.throttle * 104;
    var accel = (target - S.speed) * (S.airborne ? 0.2 : 0.34);
    if (S.airborne) accel -= Math.sin(pitchRad()) * 10.5;
    if (brake) accel -= S.airborne ? 13 : 20;
    if (!S.airborne && S.throttle < 0.05) accel -= 3.2; // rolling friction
    S.speed = Math.max(0, Math.min(120, S.speed + accel * dt));

    prevPos.copy(S.pos);
    var vel = forward().multiplyScalar(S.speed);
    if (S.airborne && S.stall) vel.y -= (36 - S.speed) * 0.55;
    if (!S.airborne) vel.y = 0;
    S.vspeed = vel.y;
    S.pos.addScaledVector(vel, dt);

    // soft world bounds
    var range = Math.hypot(S.pos.x, S.pos.z);
    if (range > 3300) {
      banner('TURN BACK — COURSE AREA', 1.2);
      S.pos.x *= 3300 / range; S.pos.z *= 3300 / range;
    }
    if (S.pos.y > 1500) S.pos.y = 1500;

    var gi = groundInfo();
    if (S.airborne) {
      checkRingCrossing();
      if (S.pos.y <= gi.y + GEAR && S.vspeed <= 0.5) {
        S.pos.y = gi.y + GEAR;
        touchdown(gi);
      }
    } else {
      S.pos.y = gi.y + GEAR;
      if (S.rollout > 0) {
        S.rollout += dt;
        if (S.speed < 9 || S.rollout > 6) {
          var p = S.pendingEnd; S.rollout = 0;
          endRun('landed', p.title, p.detail);
        }
      }
    }

    // warnings
    var warn = '';
    if (S.stall) warn = '⚠ STALL — NOSE DOWN, ADD POWER';
    else if (S.airborne && S.vspeed < -16 && S.pos.y - gi.y < 130) warn = '⚠ PULL UP';
    warnEl.textContent = warn;
    warnEl.style.opacity = warn ? '1' : '0';
  }

  // ---------------- cameras ----------------
  function updateCamera(dt) {
    if (S.cameraMode === 'cockpit') {
      var head = new THREE.Vector3(0, 2.14, -0.85).applyQuaternion(S.quat).add(S.pos);
      camera.position.copy(head);
      camera.quaternion.copy(S.quat);
      camera.fov = 68;
    } else {
      camQuat.slerp(S.quat, Math.min(1, dt * 3.2));
      var off = new THREE.Vector3(0, 7.6, 31).applyQuaternion(camQuat);
      var desired = S.pos.clone().add(off);
      // keep camera out of the ground
      var minY = world.terrainHeight(desired.x, desired.z) + 3;
      if (desired.y < minY) desired.y = minY;
      camPos.lerp(desired, Math.min(1, dt * 7));
      camera.position.copy(camPos);
      var look = S.pos.clone().add(forward().multiplyScalar(46)).add(new THREE.Vector3(0, 1.5, 0));
      camera.lookAt(look);
      camera.fov = 60 + (S.speed / 120) * 9;
    }
    camera.updateProjectionMatrix();
  }

  // ---------------- shot staging ----------------
  var SHOTS = {
    // hero: big plane lower-centre, golden ring dead ahead, runway right,
    // lit city + coast left, peaks beyond, sun upper-left.
    hero:    { pos: [150, 182, 300], hdg: 356, pitch: 3, bank: -12, speed: 62, throttle: 0.82,
               rings: 0, cam: 'chase', camOff: [0, 6, 29], lookAhead: 65, lookUp: 5, time: 24.5, score: 0 },
    cockpit: { pos: [348, 142, -35], hdg: 357, pitch: 1, bank: -4, speed: 58, throttle: 0.74,
               rings: 0, cam: 'cockpit', time: 31.2, score: 0 },
    ring:    { pos: [-318, 240, -1238], hdg: 284, pitch: 2, bank: -27, speed: 66, throttle: 0.85,
               rings: 2, cam: 'chase', camOff: [7, 5.5, 30], lookAhead: 55, lookUp: 3, time: 68.4, score: 2000 },
    landing: { pos: [430, 74, 1330], hdg: 0, pitch: -3, bank: 2, speed: 44, throttle: 0.32,
               rings: 8, cam: 'chase', camOff: [0, 8.5, 33], lookAhead: 70, lookUp: 0, time: 171.6, score: 8000 }
  };
  var shotDef = null;
  function stageShot(name) {
    shotDef = SHOTS[name] || SHOTS.hero;
    S.mode = 'shot';
    posePlane(shotDef.pos[0], shotDef.pos[1], shotDef.pos[2], shotDef.hdg, shotDef.pitch, shotDef.bank);
    S.speed = shotDef.speed; S.throttle = shotDef.throttle;
    S.vspeed = Math.sin(shotDef.pitch * Math.PI / 180) * S.speed;
    S.airborne = true; S.started = true; S.time = shotDef.time; S.score = shotDef.score;
    S.ringsPassed = shotDef.rings;
    world.rings.forEach(function (r, i) { r.passed = i < shotDef.rings; });
    S.cameraMode = shotDef.cam;
    applyCameraMode();
    $('title').classList.add('hidden');
    showHud(true);
    setObjective(shotDef.rings >= 8 ? 'All 8 rings! Line up on runway 36 and land gently.'
      : 'Ring ' + (shotDef.rings + 1) + ' of 8 — follow the golden beacon.');
    camQuat.copy(S.quat);
    var off = shotDef.camOff || [0, 7.6, 31];
    camPos.copy(S.pos).add(new THREE.Vector3(off[0], off[1], off[2]).applyQuaternion(S.quat));
    if (S.cameraMode === 'cockpit') {
      camera.position.copy(new THREE.Vector3(0, 2.14, -0.85).applyQuaternion(S.quat).add(S.pos));
      camera.quaternion.copy(S.quat);
      camera.fov = 68;
    } else {
      camera.position.copy(camPos);
      var look = S.pos.clone()
        .add(forward().multiplyScalar(shotDef.lookAhead || 55))
        .add(new THREE.Vector3(0, shotDef.lookUp || 0, 0));
      camera.lookAt(look);
      camera.fov = 62;
    }
    camera.updateProjectionMatrix();
    updateHUD();
  }

  // ---------------- ambient animation ----------------
  function animateWorld(dt) {
    // ring states + pulse
    world.rings.forEach(function (r, i) {
      var m = r.torus.material;
      if (r.passed) {
        m.emissive.setHex(0x2aff7a); m.emissiveIntensity = 0.4; m.opacity = 0.18;
        r.inner.material.opacity = 0.15; r.beam.material.opacity = 0;
      } else if (i === S.ringsPassed) {
        var pulse = 1.15 + Math.sin(elapsed * 4.2) * 0.35;
        m.emissive.setHex(0xff9a1a); m.emissiveIntensity = pulse; m.opacity = 1;
        r.inner.material.color.setHex(0xffd98a); r.inner.material.opacity = 0.95;
        r.beam.material.opacity = 0.05 + Math.sin(elapsed * 4.2) * 0.02;
        var s = 1 + Math.sin(elapsed * 4.2) * 0.022;
        r.group.scale.set(s, s, s);
      } else {
        m.emissive.setHex(0x2ab8e8); m.emissiveIntensity = 1.05; m.opacity = 0.92;
        r.inner.material.color.setHex(0xbdf3ff); r.inner.material.opacity = 0.7;
        r.beam.material.opacity = 0;
        r.group.scale.set(1, 1, 1);
      }
    });
    // nav strobes
    var blink = (elapsed % 1.1) < 0.09;
    aircraft.strobe.material.color.setHex(blink ? 0xffffff : 0x555555);
    aircraft.beacon.material.color.setHex((elapsed % 1.4) < 0.7 ? 0xff3838 : 0x7a1414);
    aircraft.exhaustGlow.material.opacity = 0.25 + S.throttle * 0.45;
    var es = 0.55 + S.throttle * 0.55;
    aircraft.exhaustGlow.scale.set(es, es, 1);
    // ocean shimmer + cloud drift
    world.oceanTex.offset.x += dt * 0.004;
    world.oceanTex.offset.y += dt * 0.0016;
    world.clouds.position.x = Math.sin(elapsed * 0.008) * 60;
    // sun shadow follows the plane
    world.sun.position.copy(S.pos).addScaledVector(world.sunDir, 1900);
    world.sun.target.position.copy(S.pos);
    // plane transform
    aircraft.group.position.copy(S.pos);
    aircraft.group.quaternion.copy(S.quat);
  }

  // ---------------- main loop ----------------
  function frame() {
    requestAnimationFrame(frame);
    var dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    if (S.mode === 'flying') {
      step(dt);
      updateCamera(dt);
      updateHUD();
    } else if (S.mode === 'title') {
      // slow cinematic drift around the staged hero pose
      var t = elapsed * 0.05;
      camera.position.set(
        S.pos.x + Math.sin(t) * 46, S.pos.y + 9 + Math.sin(elapsed * 0.3) * 2.5,
        S.pos.z + Math.cos(t) * 40);
      camera.lookAt(S.pos.x, S.pos.y + 2, S.pos.z - 60);
      camera.fov = 58; camera.updateProjectionMatrix();
    } else if (S.mode === 'ended') {
      // settle: bleed speed on the ground / freeze after crash
      if (S.endKind === 'landed') {
        S.speed = Math.max(0, S.speed - dt * 9);
        S.pos.addScaledVector(forward(), S.speed * dt);
        var gi = groundInfo(); S.pos.y = gi.y + GEAR;
      }
      updateCamera(dt);
      updateHUD();
    }
    if (bannerEl.style.opacity === '1' && elapsed > S.bannerUntil) bannerEl.style.opacity = '0';
    animateWorld(S.mode === 'paused' ? 0 : dt);
    window.SkyAudio.update(S.throttle, S.speed / 120, S.mode === 'flying');
    renderer.render(scene, camera);
  }

  // ---------------- boot ----------------
  if (SHOT) {
    stageShot(SHOT);
  } else {
    // title backdrop: staged airborne pose, HUD hidden
    var hero = SHOTS.hero;
    posePlane(hero.pos[0], hero.pos[1], hero.pos[2], hero.hdg, hero.pitch, hero.bank);
    S.speed = hero.speed; S.throttle = hero.throttle; S.airborne = true;
    showHud(false);
  }
  frame();

  // debug / playtest hook
  window.__game = {
    state: S,
    start: startGame,
    reset: function () { hideEnd(); resetRun(); S.mode = 'flying'; showHud(true); },
    setThrottle: function (v) { S.throttle = v; },
    setCamera: function (m) { S.cameraMode = m; applyCameraMode(); },
    teleport: function (x, y, z, hdg, speed) {
      posePlane(x, y, z, hdg || 0, 0, 0);
      S.speed = speed || 60; S.airborne = y > groundInfo().y + GEAR + 2;
      S.started = true; camQuat.copy(S.quat);
      camPos.copy(S.pos).add(new THREE.Vector3(0, 8, 32).applyQuaternion(S.quat));
    },
    setKey: function (code, down) { keys[code] = !!down; },
    // deterministic fixed-step simulation for automated playtests (headless GPUs run at ~1 fps)
    step: function (seconds) {
      var n = Math.round(seconds * 60);
      for (var i = 0; i < n; i++) { elapsed += 1 / 60; if (S.mode === 'flying') step(1 / 60); }
      animateWorld(0);
      updateHUD();
    },
    snapshot: function () {
      return {
        mode: S.mode, speed: S.speed, throttle: S.throttle, airborne: S.airborne,
        rings: S.ringsPassed, score: S.score, time: S.time, ended: S.ended,
        endKind: S.endKind, heading: headingDeg(), camera: S.cameraMode,
        pos: [S.pos.x, S.pos.y, S.pos.z], vspeed: S.vspeed, stall: S.stall
      };
    }
  };
})();
