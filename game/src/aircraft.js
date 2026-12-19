/* Skyline Rings — code-built jet trainer + lit cockpit instrument panel. Nose faces -Z. */
(function () {
  'use strict';

  function mat(color, rough, metal, extra) {
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal });
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }

  function wingMesh(span, rootChord, tipChord, sweep, thick, material) {
    var s = new THREE.Shape();
    s.moveTo(0, rootChord / 2);
    s.lineTo(span, rootChord / 2 - sweep);
    s.lineTo(span, rootChord / 2 - sweep - tipChord);
    s.lineTo(0, -rootChord / 2);
    s.closePath();
    var geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.08, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2); // shape +Y (leading edge) -> -Z (nose), thickness -> +Y
    var mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  function build() {
    var plane = new THREE.Group();
    var white = mat(0xf2f0ea, 0.32, 0.25);
    var crimson = mat(0xc22430, 0.35, 0.3);
    var navy = mat(0x1d3355, 0.4, 0.35);
    var darkMetal = mat(0x2b2f36, 0.45, 0.7);

    // fuselage (lathe, tail -> nose along +Y, then tipped to -Z)
    var profile = [
      [0.02, -9.6], [0.55, -9.4], [0.95, -8.4], [1.28, -6.2], [1.48, -3.6],
      [1.55, -1.2], [1.5, 1.2], [1.34, 3.4], [1.08, 5.6], [0.74, 7.6],
      [0.4, 9.0], [0.12, 9.9], [0.02, 10.2]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var fusGeo = new THREE.LatheGeometry(profile, 28);
    fusGeo.rotateX(-Math.PI / 2);
    fusGeo.scale(0.92, 1.06, 1);
    var fuselage = new THREE.Mesh(fusGeo, white);
    fuselage.castShadow = true;
    plane.add(fuselage);

    // crimson cheatline rings + tail band
    [[-5.4, 1.3], [2.6, 1.42], [6.4, 0.86]].forEach(function (r) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(r[1], 0.17, 8, 32), crimson);
      ring.position.z = r[0];
      ring.scale.set(0.92, 1.06, 1);
      plane.add(ring);
    });
    // belly stripe
    var belly = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 13.5), navy);
    belly.position.set(0, -1.42, -0.6);
    plane.add(belly);

    // canopy — glossy tinted bubble
    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 24, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0x2a5a8a, roughness: 0.08, metalness: 0.1,
        transparent: true, opacity: 0.82, emissive: 0x1a3a5c, emissiveIntensity: 0.5,
        clearcoat: 1, clearcoatRoughness: 0.12
      }));
    canopy.scale.set(0.82, 0.72, 2.15);
    canopy.position.set(0, 1.12, -2.5);
    canopy.castShadow = true;
    plane.add(canopy);
    // canopy frame spine
    var spine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 4.6), crimson);
    spine.visible = false;
    plane.add(spine);

    // main wings (low-mounted, swept) + winglets + tip tanks lights
    var wingMat = mat(0xece9e2, 0.38, 0.25, { side: THREE.DoubleSide });
    [-1, 1].forEach(function (side) {
      var wing = wingMesh(9.6, 4.4, 1.7, 2.5, 0.24, wingMat);
      wing.scale.x = side;
      wing.position.set(side * 0.7, -0.55, 0.9);
      wing.rotation.z = side * 0.045; // dihedral
      plane.add(wing);
      // crimson tip cap + winglet
      var winglet = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 1.5), crimson);
      winglet.position.set(side * 10.15, 0.35, 2.15);
      winglet.rotation.x = 0.35; winglet.rotation.z = side * -0.18;
      winglet.castShadow = true;
      plane.add(winglet);
      var tipStripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 1.85), crimson);
      tipStripe.position.set(side * 8.9, -0.28, 2.0);
      tipStripe.rotation.y = side * -0.24;
      plane.add(tipStripe);
    });

    // tailplane + vertical fin with crimson flash
    [-1, 1].forEach(function (side) {
      var tail = wingMesh(4.3, 2.5, 1.1, 1.3, 0.18, wingMat);
      tail.scale.x = side;
      tail.position.set(side * 0.35, 0.55, 8.3);
      plane.add(tail);
    });
    var finShape = new THREE.Shape();
    finShape.moveTo(0, 0); finShape.lineTo(3.4, 0.4); finShape.lineTo(2.7, 3.9);
    finShape.lineTo(1.1, 4.15); finShape.lineTo(-0.7, 0.6); finShape.closePath();
    var finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.24, bevelEnabled: false });
    finGeo.rotateY(Math.PI / 2); // shape +X -> -Z? (x,y,z)->(z,y,-x): leading edge toward nose
    var fin = new THREE.Mesh(finGeo, navy);
    fin.position.set(0.12, 0.7, 9.7);
    fin.castShadow = true;
    plane.add(fin);
    var finFlash = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.15, 2.5), crimson);
    finFlash.position.set(0, 3.6, 8.35);
    finFlash.rotation.x = -0.18;
    plane.add(finFlash);

    // side intakes + exhaust
    [-1, 1].forEach(function (side) {
      var intake = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.6, 3.4, 16, 1, true), navy);
      intake.rotation.x = Math.PI / 2;
      intake.position.set(side * 1.45, -0.35, 1.6);
      plane.add(intake);
      var mouth = new THREE.Mesh(new THREE.CircleGeometry(0.66, 16),
        new THREE.MeshBasicMaterial({ color: 0x0a0e14 }));
      mouth.position.set(side * 1.45, -0.35, -0.12);
      mouth.rotation.y = Math.PI;
      plane.add(mouth);
      var lip = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.11, 8, 20), crimson);
      lip.position.set(side * 1.45, -0.35, -0.1);
      plane.add(lip);
    });
    var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 1.1, 16, 1, true), darkMetal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0, 9.7);
    plane.add(nozzle);
    var exhaustGlow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16),
      new THREE.MeshBasicMaterial({ color: 0xffa03c, transparent: true, opacity: 0.85 }));
    exhaustGlow.position.set(0, 0, 10.22);
    plane.add(exhaustGlow);

    // landing gear (fixed): nose + two mains
    var gear = new THREE.Group();
    function leg(x, z, len) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 8),
        mat(0xb8bec6, 0.35, 0.8));
      strut.position.set(x, -1.1 - len / 2, z);
      gear.add(strut);
      var wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 16),
        mat(0x14161a, 0.9, 0.05));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, -1.1 - len, z);
      wheel.castShadow = true;
      gear.add(wheel);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10),
        mat(0xd8dce2, 0.3, 0.8));
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      gear.add(hub);
    }
    leg(0, -6.4, 1.5);
    leg(-2.5, 1.5, 1.7);
    leg(2.5, 1.5, 1.7);
    plane.add(gear);

    // navigation lights: red left, green right, white tail + strobe
    function navLight(color, x, y, z, r) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(r || 0.2, 10, 10),
        new THREE.MeshBasicMaterial({ color: color }));
      s.position.set(x, y, z);
      plane.add(s);
      return s;
    }
    var navL = navLight(0xff2a2a, -10.3, 0.1, 2.2);
    var navR = navLight(0x2aff5a, 10.3, 0.1, 2.2);
    var strobe = navLight(0xffffff, 0, 4.95, 8.6, 0.17);
    var beacon = navLight(0xff3838, 0, 1.72, 3.4, 0.16);

    // ---------- cockpit instrument panel (dynamic canvas) ----------
    var panelCanvas = document.createElement('canvas');
    panelCanvas.width = 1024; panelCanvas.height = 448;
    var panelTex = new THREE.CanvasTexture(panelCanvas);
    panelTex.encoding = THREE.sRGBEncoding;
    var cockpit = new THREE.Group();
    var panel = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 1.6),
      new THREE.MeshBasicMaterial({ map: panelTex }));
    panel.position.set(0, 0.98, -2.95);
    panel.rotation.x = -0.22; // face (+Z) toward pilot, top tilted away
    cockpit.add(panel);
    var panelBack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.7, 0.2),
      mat(0x14181f, 0.7, 0.3));
    panelBack.position.set(0, 0.96, -3.08);
    panelBack.rotation.x = -0.16;
    cockpit.add(panelBack);
    var glareshield = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.13, 0.55),
      mat(0x1a1e26, 0.85, 0.1));
    glareshield.position.set(0, 1.84, -3.05);
    glareshield.rotation.x = 0.1;
    cockpit.add(glareshield);
    [-1, 1].forEach(function (side) {
      var console_ = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 2.6),
        mat(0x1c212b, 0.75, 0.25));
      console_.position.set(side * 1.55, 0.05, -2.4);
      cockpit.add(console_);
      var strip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 2.2),
        new THREE.MeshBasicMaterial({ color: 0x2a7a9a }));
      strip.position.set(side * 1.55, 0.32, -2.4);
      cockpit.add(strip);
    });
    // HUD glass
    var hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.05),
      new THREE.MeshBasicMaterial({ color: 0x66e8ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    hudGlass.position.set(0, 2.28, -3.25);
    hudGlass.rotation.x = -0.12;
    cockpit.add(hudGlass);
    var hudFrame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.09, 0.09),
      mat(0x14181f, 0.6, 0.4));
    hudFrame.position.set(0, 1.8, -3.22);
    cockpit.add(hudFrame);
    // control stick
    var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.95, 8), darkMetal);
    stick.position.set(0, -0.05, -2.55);
    stick.rotation.x = 0.28;
    cockpit.add(stick);
    cockpit.visible = false;
    plane.add(cockpit);

    function gauge(g, cx, cy, r, label, frac, valueText, color) {
      g.beginPath(); g.arc(cx, cy, r, 0, 7);
      g.fillStyle = '#0b1220'; g.fill();
      g.lineWidth = 4; g.strokeStyle = '#3d5a78'; g.stroke();
      for (var i = 0; i <= 10; i++) {
        var a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
        g.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
        g.lineWidth = i % 5 === 0 ? 4 : 2; g.strokeStyle = '#cfe8ff'; g.stroke();
      }
      var na = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
      g.beginPath(); g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16));
      g.lineWidth = 6; g.strokeStyle = color; g.stroke();
      g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fillStyle = '#e8f4ff'; g.fill();
      g.fillStyle = '#8fd8ff'; g.font = 'bold 21px Arial'; g.textAlign = 'center';
      g.fillText(label, cx, cy + r - 18);
      g.fillStyle = '#ffd98a'; g.font = 'bold 30px Arial';
      g.fillText(valueText, cx, cy + 44);
    }

    function drawPanel(st) {
      var g = panelCanvas.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, 448);
      grad.addColorStop(0, '#232a36'); grad.addColorStop(1, '#12161f');
      g.fillStyle = grad; g.fillRect(0, 0, 1024, 448);
      g.strokeStyle = 'rgba(125,220,255,0.35)'; g.lineWidth = 3;
      g.strokeRect(8, 8, 1008, 432);
      gauge(g, 130, 150, 104, 'AIRSPEED KT', st.speedKt / 260, String(Math.round(st.speedKt)), '#ffb84d');
      gauge(g, 894, 150, 104, 'ALTITUDE FT', (st.altFt % 1000) / 1000, String(Math.round(st.altFt)), '#66e8ff');
      gauge(g, 130, 352, 76, 'THROTTLE %', st.throttle, String(Math.round(st.throttle * 100)), '#37e0c8');
      gauge(g, 894, 352, 76, 'VERT FT/M', 0.5 + st.vsFpm / 6000, String(Math.round(st.vsFpm / 10) * 10), '#c792ff');
      // attitude ball centre
      var cx = 512, cy = 196, r = 138;
      g.save();
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
      g.translate(cx, cy); g.rotate(-st.roll);
      var pitchPx = st.pitch * 130;
      g.fillStyle = '#2a6ab8'; g.fillRect(-r - 40, -r - 80 + pitchPx, (r + 40) * 2, r + 80);
      g.fillStyle = '#8a5a30'; g.fillRect(-r - 40, pitchPx, (r + 40) * 2, r + 80);
      g.fillStyle = '#ffe9b0'; g.fillRect(-r - 40, pitchPx - 2, (r + 40) * 2, 4);
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
      [-40, -20, 20, 40].forEach(function (off) {
        g.beginPath(); g.moveTo(-34, pitchPx + off); g.lineTo(34, pitchPx + off); g.stroke();
      });
      g.restore();
      g.beginPath(); g.arc(cx, cy, r, 0, 7);
      g.lineWidth = 5; g.strokeStyle = '#3d5a78'; g.stroke();
      // fixed aircraft symbol
      g.strokeStyle = '#ffd24d'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(cx - 74, cy); g.lineTo(cx - 24, cy); g.lineTo(cx, cy + 16);
      g.lineTo(cx + 24, cy); g.lineTo(cx + 74, cy); g.stroke();
      g.fillStyle = '#8fd8ff'; g.font = 'bold 22px Arial'; g.textAlign = 'center';
      g.fillText('ATTITUDE', cx, cy + r + 34);
      // heading + rings digital strip
      g.fillStyle = '#0b1220'; g.fillRect(352, 376, 320, 52);
      g.strokeStyle = '#3d5a78'; g.strokeRect(352, 376, 320, 52);
      g.fillStyle = '#ffd98a'; g.font = 'bold 34px Arial';
      var hdg = String(Math.round(st.heading)).padStart(3, '0');
      g.fillText('HDG ' + hdg + '°   RINGS ' + st.rings + '/8', 512, 414);
      // warning lamps
      var lamps = [['STALL', st.stall, '#ff4d3c'], ['GEAR', true, '#3ce06a'], ['RING', st.ringNear, '#ffd24d']];
      lamps.forEach(function (L, i) {
        var lx = 330 + i * 132, ly = 44;
        g.fillStyle = L[1] ? L[2] : '#26303e';
        g.beginPath(); g.arc(lx, ly, 17, 0, 7); g.fill();
        g.fillStyle = L[1] ? '#fff' : '#5a6a7a'; g.font = 'bold 19px Arial';
        g.fillText(L[0], lx + 56, ly + 7);
      });
      panelTex.needsUpdate = true;
    }

    return {
      group: plane, canopy: canopy, cockpit: cockpit,
      exhaustGlow: exhaustGlow, navL: navL, navR: navR, strobe: strobe, beacon: beacon,
      drawPanel: drawPanel
    };
  }

  window.SkyAircraft = { build: build };
})();
