/* Skyline Rings — procedural golden-hour world: sky, ocean, terrain, city, runway, rings. */
(function () {
  'use strict';

  // ---------- deterministic value noise ----------
  function hash(ix, iz) {
    var n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function vnoise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z, oct) {
    var v = 0, amp = 0.5, f = 1, norm = 0;
    for (var i = 0; i < oct; i++) { v += amp * vnoise(x * f, z * f); norm += amp; amp *= 0.5; f *= 2.03; }
    return v / norm;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Runway: strip along Z at x=RUNWAY_X, centre z=RUNWAY_Z. North end z=-260, south z=860.
  var RUNWAY = { x: 430, z: 300, len: 1120, wid: 64, y: 11 };

  // ---------- terrain height ----------
  function terrainHeight(x, z) {
    // coastline: ocean to the west (x < ~-650) and far south, land to the east/north
    var coast = x + (fbm(x * 0.0006 + 7, z * 0.0006 + 3, 3) - 0.5) * 700;
    var land = smooth(-950, -250, coast);                    // 0 ocean -> 1 land
    var south = smooth(2400, 1500, z);                       // fade land far south
    land *= 0.25 + 0.75 * south;
    // rolling hills
    var hills = Math.pow(fbm(x * 0.0011 + 11, z * 0.0011 + 5, 4), 1.6) * 130;
    // northern + eastern mountain ranges (ridged)
    var ridgeN = 1 - Math.abs(2 * fbm(x * 0.00055 + 21, z * 0.00055 + 9, 4) - 1);
    var mtnMask = Math.max(smooth(-500, -1700, z), smooth(1100, 2100, x) * 0.85);
    var mountains = Math.pow(ridgeN, 2.4) * 560 * mtnMask;
    var h = -16 + land * (14 + hills + mountains);
    // flatten the coastal plain for city + airfield
    var plain = smooth(1500, 700, Math.abs(x - 60)) * smooth(1750, 1050, Math.abs(z - 350));
    plain *= smooth(-350, -80, x);                           // keep the beach slope
    h = lerp(h, 10 + fbm(x * 0.01, z * 0.01, 2) * 2.5, plain * 0.94);
    // dead-flat airfield pad around the runway
    var pad = smooth(320, 130, Math.abs(x - RUNWAY.x)) * smooth(820, 620, Math.abs(z - RUNWAY.z));
    h = lerp(h, RUNWAY.y - 1.2, pad);
    return h;
  }

  // ---------- canvas texture helpers ----------
  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  var rngState = 1234567;
  function rnd() { rngState = (rngState * 16807) % 2147483647; return (rngState - 1) / 2147483646; }

  function buildingTexture() {
    return canvasTex(128, 256, function (g, w, h) {
      var grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#4a5262'); grad.addColorStop(1, '#2e3440');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      for (var y = 7; y < h - 7; y += 11) {
        for (var x = 6; x < w - 6; x += 10) {
          var lit = rnd();
          if (lit > 0.42) {
            var warm = ['#ffd98a', '#ffb84d', '#fff3c4', '#ffc46b'][Math.floor(rnd() * 4)];
            g.fillStyle = warm; g.globalAlpha = 0.35 + rnd() * 0.4;
          } else { g.fillStyle = '#1c2434'; g.globalAlpha = 0.9; }
          g.fillRect(x, y, 6, 7);
        }
      }
      g.globalAlpha = 1;
    });
  }

  function runwayTexture() {
    return canvasTex(256, 1024, function (g, w, h) {
      g.fillStyle = '#33373d'; g.fillRect(0, 0, w, h);
      // asphalt noise
      for (var i = 0; i < 5200; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
        g.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
      g.fillStyle = '#e8e4d8';
      g.fillRect(10, 0, 5, h); g.fillRect(w - 15, 0, 5, h);          // edge lines
      for (var y = 30; y < h - 40; y += 84) g.fillRect(w / 2 - 4, y, 8, 46); // centreline
      // threshold piano keys both ends
      [14, h - 74].forEach(function (ty) {
        for (var k = 0; k < 6; k++) g.fillRect(30 + k * 34, ty, 18, 60);
      });
      // touchdown zone marks
      [150, h - 190].forEach(function (ty) {
        g.fillRect(52, ty, 26, 40); g.fillRect(w - 78, ty, 26, 40);
      });
      g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.fillStyle = '#f4efe2';
      g.fillText('36', w / 2, 190);
      g.save(); g.translate(w / 2, h - 130); g.rotate(Math.PI); g.fillText('18', 0, 22); g.restore();
    });
  }

  function cloudTexture() {
    return canvasTex(256, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      for (var i = 0; i < 46; i++) {
        var x = 30 + rnd() * (w - 60), y = 44 + rnd() * 44, r = 16 + rnd() * 34;
        var gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,244,230,0.55)');
        gr.addColorStop(0.6, 'rgba(255,214,190,0.28)');
        gr.addColorStop(1, 'rgba(255,200,180,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
  }

  function glowTexture() {
    return canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,240,210,1)');
      gr.addColorStop(0.25, 'rgba(255,200,120,0.75)');
      gr.addColorStop(0.6, 'rgba(255,150,70,0.25)');
      gr.addColorStop(1, 'rgba(255,130,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  // ---------- build everything ----------
  function build(scene) {
    var sunDir = new THREE.Vector3(-0.62, 0.30, -0.72).normalize(); // low NW sun

    // sky dome shader
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(9000, 32, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { sunDir: { value: sunDir } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position);' +
          ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: [
          'varying vec3 vDir; uniform vec3 sunDir;',
          'void main(){',
          ' float h = clamp(vDir.y, -0.08, 1.0);',
          ' vec3 zen = vec3(0.13,0.26,0.55);',
          ' vec3 mid = vec3(0.45,0.52,0.78);',
          ' vec3 hor = vec3(1.0,0.62,0.34);',
          ' vec3 col = mix(hor, mid, smoothstep(0.0,0.22,h));',
          ' col = mix(col, zen, smoothstep(0.18,0.65,h));',
          ' float s = max(dot(normalize(vDir), sunDir), 0.0);',
          ' col += vec3(1.0,0.55,0.22) * pow(s, 6.0) * 0.4;',
          ' col += vec3(1.0,0.72,0.38) * pow(s, 48.0) * 0.9;',
          ' col += vec3(1.0,0.88,0.66) * smoothstep(0.9993,0.9997,s) * 2.4;',
          ' gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n')
      })
    );
    scene.add(sky);

    // sun glow sprite
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, opacity: 0.5
    }));
    glow.position.copy(sunDir).multiplyScalar(7800);
    glow.scale.set(1100, 1100, 1);
    scene.add(glow);

    scene.fog = new THREE.Fog(0xd98a5a, 1900, 8200);

    var hemi = new THREE.HemisphereLight(0x9db8e8, 0x7a4a2e, 0.45);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffb066, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -520; sun.shadow.camera.right = 520;
    sun.shadow.camera.top = 520; sun.shadow.camera.bottom = -520;
    sun.shadow.camera.near = 100; sun.shadow.camera.far = 4200;
    sun.shadow.bias = -0.0006;
    scene.add(sun); scene.add(sun.target);
    scene.add(new THREE.AmbientLight(0xffe0c0, 0.12));

    // ocean
    var oceanTex = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#175d7d'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        g.fillStyle = 'rgba(255,190,130,' + (rnd() * 0.16) + ')';
        g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 22, 1.4);
      }
      for (var j = 0; j < 500; j++) {
        g.fillStyle = 'rgba(190,230,255,' + (rnd() * 0.13) + ')';
        g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 14, 1.2);
      }
    });
    oceanTex.wrapS = oceanTex.wrapT = THREE.RepeatWrapping;
    oceanTex.repeat.set(60, 60);
    var ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(16000, 16000),
      new THREE.MeshPhongMaterial({
        map: oceanTex, color: 0x7fa8c0, specular: 0xcc8844, shininess: 90,
        transparent: true, opacity: 0.96
      })
    );
    ocean.rotation.x = -Math.PI / 2; ocean.position.y = 0;
    scene.add(ocean);

    // terrain with vertex colours
    var SIZE = 6800, SEG = 190;
    var tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    tGeo.rotateX(-Math.PI / 2);
    var pos = tGeo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var cSand = new THREE.Color(0xc2a068), cGrass = new THREE.Color(0x3f6d2a),
        cForest = new THREE.Color(0x27512a), cDry = new THREE.Color(0x8a7a42),
        cRock = new THREE.Color(0x5d534c), cSnow = new THREE.Color(0xeef0f2),
        cSea = new THREE.Color(0x8a7a52), tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var h = terrainHeight(x, z);
      pos.setY(i, h);
      var slope = Math.abs(terrainHeight(x + 26, z) - h) + Math.abs(terrainHeight(x, z + 26) - h);
      var n = fbm(x * 0.008 + 31, z * 0.008 + 17, 3);
      if (h < 1.5) tmp.copy(cSea);
      else if (h < 6) tmp.copy(cSand).lerp(cGrass, smooth(3.5, 6, h));
      else if (h < 90) tmp.copy(cGrass).lerp(cDry, clamp(n * 1.05 - 0.38, 0, 1)).lerp(cForest, smooth(45, 90, h) * 0.7);
      else if (h < 300) tmp.copy(cForest).lerp(cRock, smooth(150, 300, h));
      else tmp.copy(cRock).lerp(cSnow, smooth(350, 480, h));
      if (slope > 16 && h > 8) tmp.lerp(cRock, clamp((slope - 16) / 34, 0, 0.85));
      var patch = fbm(x * 0.0016 + 47, z * 0.0016 + 23, 3);
      if (h > 6 && h < 90) tmp.lerp(patch > 0.52 ? cDry : cForest, Math.abs(patch - 0.52) * 1.1);
      var shade = 0.88 + n * 0.22;
      colors[i * 3] = tmp.r * shade; colors[i * 3 + 1] = tmp.g * shade; colors[i * 3 + 2] = tmp.b * shade;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();
    var terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, metalness: 0.0, flatShading: true
    }));
    terrain.receiveShadow = true;
    scene.add(terrain);

    // ---------- city ----------
    var bTex = buildingTexture();
    var bMat = new THREE.MeshStandardMaterial({
      map: bTex, emissiveMap: bTex, emissive: 0xffb066, emissiveIntensity: 0.32,
      roughness: 0.85, metalness: 0.05
    });
    var COUNT = 420;
    var city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, COUNT);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    var placed = 0, guard = 0;
    while (placed < COUNT && guard++ < 6000) {
      // downtown cluster west of runway + sprawl
      var downtown = rnd() < 0.55;
      var bx = downtown ? -260 + rnd() * 430 : -520 + rnd() * 820;
      var bz = downtown ? -60 + rnd() * 760 : -260 + rnd() * 1250;
      if (Math.abs(bx - RUNWAY.x) < 150) continue;              // keep airfield clear
      var bh = terrainHeight(bx, bz);
      if (bh < 4 || bh > 60) continue;
      var centreBoost = Math.max(0, 1 - Math.hypot(bx + 40, bz - 320) / 520);
      var height = 16 + rnd() * 42 + centreBoost * centreBoost * 130 * (0.4 + rnd() * 0.6);
      var wdt = 20 + rnd() * 26, dep = 20 + rnd() * 26;
      e.set(0, (Math.floor(rnd() * 4) * Math.PI / 2) + (rnd() - 0.5) * 0.12, 0);
      q.setFromEuler(e);
      v.set(bx, bh + height / 2 - 1, bz); sc.set(wdt, height, dep);
      m4.compose(v, q, sc);
      city.setMatrixAt(placed, m4);
      if (rnd() < 0.22) col.setHSL(0.58, 0.25, 0.5 + rnd() * 0.3); else col.setHSL(0.07 + rnd() * 0.05, 0.14 + rnd() * 0.18, 0.52 + rnd() * 0.3);
      city.setColorAt(placed, col);
      placed++;
    }
    city.count = placed;
    city.castShadow = true; city.receiveShadow = true;
    scene.add(city);

    // street grid glow under city
    var roadTex = canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = '#3a3f36'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,190,110,0.85)'; g.lineWidth = 3;
      for (var i = 0; i <= 8; i++) {
        g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke();
        g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
      }
      g.strokeStyle = 'rgba(255,230,180,0.5)'; g.lineWidth = 1;
      for (var j = 0; j <= 16; j++) {
        g.beginPath(); g.moveTo(j * 32, 0); g.lineTo(j * 32, h); g.stroke();
        g.beginPath(); g.moveTo(0, j * 32); g.lineTo(w, j * 32); g.stroke();
      }
    });
    var roads = new THREE.Mesh(new THREE.PlaneGeometry(980, 1180),
      new THREE.MeshBasicMaterial({ map: roadTex, transparent: true, opacity: 0.3 }));
    roads.rotation.x = -Math.PI / 2;
    roads.position.set(-60, 10.6, 330);
    scene.add(roads);

    // ---------- trees ----------
    var TREES = 700;
    var trees = new THREE.InstancedMesh(
      new THREE.ConeGeometry(5, 16, 6),
      new THREE.MeshStandardMaterial({ color: 0x2c5a2c, roughness: 1 }), TREES);
    var tp = 0; guard = 0;
    while (tp < TREES && guard++ < 9000) {
      var tx = -700 + rnd() * 2600, tz = -2200 + rnd() * 3600;
      var th = terrainHeight(tx, tz);
      if (th < 12 || th > 150) continue;
      if (Math.abs(tx - RUNWAY.x) < 190 && tz > 620) continue; // final approach corridor
      if (Math.abs(tx - RUNWAY.x) < 170 && Math.abs(tz - RUNWAY.z) < 720) continue;
      if (tx > -620 && tx < 760 && tz > -450 && tz < 1150 && rnd() < 0.88) continue; // sparse on the plain
      var s = 0.5 + rnd() * 0.75;
      e.set(0, rnd() * 6.28, 0); q.setFromEuler(e);
      v.set(tx, th + 7 * s, tz); sc.set(s, s, s);
      m4.compose(v, q, sc);
      trees.setMatrixAt(tp, m4);
      col.setHSL(0.32 + rnd() * 0.05, 0.45, 0.2 + rnd() * 0.14);
      trees.setColorAt(tp, col);
      tp++;
    }
    trees.count = tp;
    scene.add(trees);

    // ---------- runway + airfield ----------
    var rTex = runwayTexture();
    var runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.wid, RUNWAY.len),
      new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.9 }));
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(RUNWAY.x, RUNWAY.y, RUNWAY.z);
    runway.receiveShadow = true;
    scene.add(runway);
    // apron + taxiway
    var apron = new THREE.Mesh(new THREE.PlaneGeometry(240, 300),
      new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.95 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(RUNWAY.x + 175, RUNWAY.y - 0.15, RUNWAY.z + 260);
    apron.receiveShadow = true;
    scene.add(apron);
    // hangars + control tower
    var hangarMat = new THREE.MeshStandardMaterial({ color: 0x8a97a5, roughness: 0.6, metalness: 0.35 });
    for (var hi = 0; hi < 3; hi++) {
      var hangar = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 74, 14, 1, false, 0, Math.PI), hangarMat);
      hangar.rotation.z = Math.PI / 2; hangar.rotation.y = Math.PI / 2;
      hangar.position.set(RUNWAY.x + 185, RUNWAY.y, RUNWAY.z + 130 + hi * 110);
      hangar.castShadow = true;
      scene.add(hangar);
    }
    var tower = new THREE.Group();
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 62, 10),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 }));
    shaft.position.y = 31; shaft.castShadow = true; tower.add(shaft);
    var cab = new THREE.Mesh(new THREE.CylinderGeometry(13, 11, 11, 10),
      new THREE.MeshStandardMaterial({ color: 0x1c2f45, roughness: 0.25, metalness: 0.4, emissive: 0xffb066, emissiveIntensity: 0.35 }));
    cab.position.y = 67; tower.add(cab);
    tower.position.set(RUNWAY.x + 120, RUNWAY.y, RUNWAY.z - 180);
    scene.add(tower);

    // runway edge lights (instanced glowing spheres) + PAPI
    var lightGeo = new THREE.SphereGeometry(1.15, 8, 8);
    var edge = new THREE.InstancedMesh(lightGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), 76);
    var li = 0;
    for (var lz = -RUNWAY.len / 2; lz <= RUNWAY.len / 2 && li < 74; lz += 62) {
      [-RUNWAY.wid / 2 - 4, RUNWAY.wid / 2 + 4].forEach(function (off) {
        if (li >= 76) return;
        m4.makeTranslation(RUNWAY.x + off, RUNWAY.y + 1.4, RUNWAY.z + lz);
        edge.setMatrixAt(li++, m4);
      });
    }
    edge.count = li;
    scene.add(edge);
    // approach light bars south of threshold (landing direction = northbound)
    for (var ai = 1; ai <= 6; ai++) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(20 - ai, 0.8, 1.6),
        new THREE.MeshBasicMaterial({ color: 0xfff2cc }));
      bar.position.set(RUNWAY.x, RUNWAY.y + 1, RUNWAY.z + RUNWAY.len / 2 + ai * 46);
      scene.add(bar);
    }

    // ---------- clouds ----------
    var cTex = cloudTexture();
    var clouds = new THREE.Group();
    for (var ci = 0; ci < 44; ci++) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cTex, transparent: true, depthWrite: false,
        opacity: 0.34 + rnd() * 0.3, color: 0xffe2cc
      }));
      var cx = -3200 + rnd() * 6400, cz = -3400 + rnd() * 6400;
      sp.position.set(cx, 640 + rnd() * 380, cz);
      var cw = 460 + rnd() * 620;
      sp.scale.set(cw, cw * 0.34, 1);
      clouds.add(sp);
    }
    scene.add(clouds);

    // ---------- target rings ----------
    var RING_DEFS = [
      { p: [330, 145, -400] },    // 1 north off departure
      { p: [60, 205, -1120] },    // 2 toward the peaks
      { p: [-640, 250, -1330] },  // 3 swing west over the bay
      { p: [-1120, 215, -560] },  // 4 down the coast over water
      { p: [-980, 175, 300] },    // 5 low over the surf
      { p: [-330, 225, 820] },    // 6 back east over the city
      { p: [430, 190, 1280] },    // 7 turn onto final
      { p: [430, 105, 1080] }     // 8 final approach gate
    ];
    var rings = [];
    RING_DEFS.forEach(function (def, idx) {
      var grp = new THREE.Group();
      grp.position.set(def.p[0], def.p[1], def.p[2]);
      var torus = new THREE.Mesh(
        new THREE.TorusGeometry(43, 2.6, 12, 52),
        new THREE.MeshStandardMaterial({
          color: 0x223344, emissive: 0x33ccff, emissiveIntensity: 1.4,
          roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.96
        }));
      grp.add(torus);
      var inner = new THREE.Mesh(
        new THREE.TorusGeometry(38, 0.9, 8, 52),
        new THREE.MeshBasicMaterial({ color: 0xbdf3ff, transparent: true, opacity: 0.8 }));
      grp.add(inner);
      // beacon pillar of light
      var beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 3.2, 470, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xff9a3c, transparent: true, opacity: 0.0,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
        }));
      beam.position.y = 175;
      grp.add(beam);
      // face the approaching pilot (toward previous ring / departure runway)
      var prev = idx > 0 ? RING_DEFS[idx - 1].p : [RUNWAY.x, 60, 740];
      grp.lookAt(prev[0], def.p[1], prev[2]);
      scene.add(grp);
      rings.push({ group: grp, torus: torus, inner: inner, beam: beam,
                   pos: grp.position.clone(), passed: false, radius: 43 });
    });

    return {
      sun: sun, sunDir: sunDir, oceanTex: oceanTex, clouds: clouds,
      rings: rings, RUNWAY: RUNWAY, terrainHeight: terrainHeight
    };
  }

  window.SkyWorld = { build: build, terrainHeight: terrainHeight, RUNWAY: RUNWAY };
})();
