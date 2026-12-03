// Drawing only: the race state in, pixels out. The 1280x720 playfield is
// scaled to fit the window and centred, the margin filled with the backdrop
// colour. The whole Viper Coast circuit is on screen at once — the track's
// serpent shape IS the picture — so the HUD sits in the corners, off the
// road.
import { CAR, FIELD, FONT, LAPS, PALETTE, ROAD_HALF } from './config.js';
import { createRandom } from './random.js';
import {
  SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_TITLE,
} from './race.js';

const TAU = Math.PI * 2;

function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.--';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const centis = Math.floor((total % 1000) / 10);
  const pad = (n) => String(n).padStart(2, '0');
  return `${minutes}:${pad(seconds)}.${pad(centis)}`;
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const frame = { scale: 1, x: 0, y: 0 };
  const fontCache = new Map();

  // Decorations, placed once from a fixed seed so every run looks the same.
  const random = createRandom(20261203);
  const dots = [];
  for (let i = 0; i < 220; i += 1) {
    dots.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 1 + random() * 2,
    });
  }
  const trees = [];
  let guard = 0;
  while (trees.length < 16 && guard < 400) {
    guard += 1;
    const x = 40 + random() * (FIELD.width - 80);
    const y = 130 + random() * (FIELD.height - 170);
    if (track.nearest(x, y).dist > ROAD_HALF + 46) {
      trees.push({ x, y, r: 11 + random() * 7 });
    }
  }
  // Tyre stacks guard the outside of the two hairpins.
  const tyreStacks = [];
  const hairpinR = track.nearest(1168, 490).index;
  const hairpinL = track.nearest(152, 280).index;
  for (const [apex, side] of [[hairpinR, 1], [hairpinL, -1]]) {
    for (let k = -2; k <= 2; k += 1) {
      const p = track.pointAt(track.progressOf(apex) + k * 55);
      const nx = Math.cos(p.angle + Math.PI / 2) * side;
      const ny = Math.sin(p.angle + Math.PI / 2) * side;
      tyreStacks.push({
        x: p.x + nx * (ROAD_HALF + 26),
        y: p.y + ny * (ROAD_HALF + 26),
      });
    }
  }
  // Kerb squares around both hairpins, red/white, both edges.
  const kerbs = [];
  for (const apex of [hairpinR, hairpinL]) {
    for (let k = -22; k <= 22; k += 2) {
      const p = track.pointAt(track.progressOf(apex) + k * 14);
      for (const side of [1, -1]) {
        const nx = Math.cos(p.angle + Math.PI / 2) * side;
        const ny = Math.sin(p.angle + Math.PI / 2) * side;
        kerbs.push({
          x: p.x + nx * (ROAD_HALF + 6),
          y: p.y + ny * (ROAD_HALF + 6),
          angle: p.angle,
          red: ((k / 2 + (side + 1) / 2) | 0) % 2 === 0,
        });
      }
    }
  }
  const bridgeOver = track.bridge.over;
  const bridgeUnder = track.bridge.under;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    frame.scale = Math.min(width / FIELD.width, height / FIELD.height);
    frame.x = (width - FIELD.width * frame.scale) / 2;
    frame.y = (height - FIELD.height * frame.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fontCache.has(key)) {
      fontCache.set(key, `${weight || ''} ${size}px ${FONT}`);
    }
    ctx.font = fontCache.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // The road as a path from one sample to another. A do-while: the full
  // loop is called as traceRoad(0, 0), and a plain while (i !== toIndex)
  // would never run its first step for that call, leaving the whole road
  // undrawn. (Found from the screenshots: the asphalt was missing
  // everywhere except the bridge deck.)
  function traceRoad(fromIndex, toIndex) {
    ctx.beginPath();
    const count = track.count;
    let i = fromIndex;
    ctx.moveTo(track.samples[i][0], track.samples[i][1]);
    do {
      i = (i + 1) % count;
      ctx.lineTo(track.samples[i][0], track.samples[i][1]);
    } while (i !== toIndex);
    ctx.closePath();
  }

  function paintBackdrop() {
    // Sand everywhere, sea along the top, grass between the straights.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, 0, FIELD.width, 104);
    ctx.fillStyle = PALETTE.seaDeep;
    for (let x = 20; x < FIELD.width; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 88);
      ctx.quadraticCurveTo(x + 22, 78, x + 45, 88);
      ctx.quadraticCurveTo(x + 67, 98, x + 90, 88);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.grass;
    roundRect(150, 196, 980, 168, 26);
    ctx.fill();
    roundRect(150, 396, 980, 168, 26);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
    }
    // Grandstands below the start straight.
    ctx.fillStyle = PALETTE.grandstand;
    roundRect(280, 664, 220, 40, 6);
    ctx.fill();
    roundRect(640, 664, 220, 40, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 10; i += 1) ctx.fillRect(292 + i * 20, 672, 10, 24);
    for (let i = 0; i < 10; i += 1) ctx.fillRect(652 + i * 20, 672, 10, 24);
    for (const t of trees) {
      ctx.fillStyle = PALETTE.treeDark;
      ctx.beginPath();
      ctx.arc(t.x + 3, t.y + 4, t.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, TAU);
      ctx.fill();
    }
    for (const s of tyreStacks) {
      ctx.fillStyle = PALETTE.tyre;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3a3d46';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, TAU);
      ctx.fill();
    }
  }

  function paintRoad() {
    // White edge first, asphalt over it: a 3 px white line each side.
    traceRoad(0, 0);
    ctx.strokeStyle = PALETTE.edgeLine;
    ctx.lineWidth = ROAD_HALF * 2 + 6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = PALETTE.centreDash;
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs at the hairpins.
    for (const k of kerbs) {
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(k.angle);
      ctx.fillStyle = k.red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
    // Start / finish: a checkered band across the road at the start line.
    const start = track.pointAt(0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    for (let col = 0; col < 2; col += 1) {
      for (let row = 0; row < 12; row += 1) {
        ctx.fillStyle = (col + row) % 2 === 0 ? PALETTE.checkLight : PALETTE.checkDark;
        const cellH = ROAD_HALF * 2 / 12;
        ctx.fillRect(-8 + col * 8, -ROAD_HALF + row * cellH, 8, cellH);
      }
    }
    ctx.restore();
  }

  function paintBridgeShade() {
    if (bridgeOver === null) return;
    ctx.save();
    ctx.translate(12, 14);
    traceRoad(bridgeOver.from, bridgeOver.to);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = ROAD_HALF * 2 + 10;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function paintBridgeDeck() {
    if (bridgeOver === null) return;
    traceRoad(bridgeOver.from, bridgeOver.to);
    ctx.strokeStyle = PALETTE.asphaltLight;
    ctx.lineWidth = ROAD_HALF * 2 + 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = PALETTE.edgeLine;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Yellow rail posts along both edges of the deck.
    ctx.fillStyle = PALETTE.bridgeRail;
    let i = bridgeOver.from;
    let n = 0;
    while (true) {
      const p = track.samples[i];
      const q = track.samples[(i + 1) % track.count];
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const nx = Math.cos(angle + Math.PI / 2);
      const ny = Math.sin(angle + Math.PI / 2);
      if (n % 4 === 0) {
        const off = ROAD_HALF + 2;
        ctx.fillRect(p[0] + nx * off - 3, p[1] + ny * off - 3, 6, 6);
        ctx.fillRect(p[0] - nx * off - 3, p[1] - ny * off - 3, 6, 6);
      }
      n += 1;
      if (i === bridgeOver.to) break;
      i = (i + 1) % track.count;
    }
  }

  function paintMarks(effects) {
    ctx.lineCap = 'round';
    for (const m of effects.marks) {
      ctx.strokeStyle = `rgba(20,20,24,${0.5 * m.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
  }

  function paintCar(car, isPlayer) {
    const st = car.state;
    const spec = st.spec;
    const slideAngle = Math.atan2(st.slide, Math.max(Math.abs(st.speed), 40)) * 0.55;
    ctx.save();
    ctx.translate(st.x, st.y);
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR.length / 2, CAR.width / 2 + 1, st.angle, 0, TAU);
    ctx.fill();
    ctx.rotate(st.angle + slideAngle);
    const L = CAR.length * spec.nose;
    const W = CAR.width;
    const halfL = L / 2;
    const halfW = W / 2;
    // Body: a pointed nose and a rear wing.
    ctx.beginPath();
    ctx.moveTo(-halfL + 4, -halfW);
    ctx.lineTo(L * 0.24, -halfW);
    ctx.quadraticCurveTo(halfL, -W / 4, halfL, 0);
    ctx.quadraticCurveTo(halfL, W / 4, L * 0.24, halfW);
    ctx.lineTo(-halfL + 4, halfW);
    ctx.quadraticCurveTo(-halfL, halfW, -halfL, halfW - 3);
    ctx.lineTo(-halfL, -halfW + 3);
    ctx.quadraticCurveTo(-halfL, -halfW, -halfL + 4, -halfW);
    ctx.closePath();
    ctx.fillStyle = spec.color;
    ctx.fill();
    ctx.strokeStyle = spec.dark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Rear wing.
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-halfL - 2, -halfW - 2, 5, W + 4);
    // Cockpit and windshield.
    ctx.fillStyle = '#20242e';
    roundRect(-2, -halfW + 3, 12, W - 6, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.85)';
    ctx.fillRect(6, -halfW + 4, 3, W - 8);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6, 0, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    text(spec.number, -6, 3.5, 10, '#20242e', 'center', '700');
    // Boost flame.
    if (st.boostTimer > 0) {
      ctx.fillStyle = '#f6a028';
      ctx.beginPath();
      ctx.moveTo(-halfL - 2, -5);
      ctx.lineTo(-halfL - 14 - Math.random() * 6, 0);
      ctx.lineTo(-halfL - 2, 5);
      ctx.closePath();
      ctx.fill();
    }
    // A small gold ring marks the player's car.
    if (isPlayer) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, halfL + 7, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function paintParticles(effects) {
    for (const p of effects.particles) {
      ctx.fillStyle = `rgba(${p.color},${Math.max(0, p.life) * 0.55})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
      ctx.fill();
    }
  }

  function paintHud(race) {
    const st = race.state;
    const me = race.cars[0].state;
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap and position.
    ctx.fillStyle = PALETTE.panel;
    roundRect(14, 12, 210, 74, 10);
    ctx.fill();
    text(`LAP ${Math.min(me.lap, LAPS)}/${LAPS}`, 28, 44, 30, PALETTE.text, 'left', '800');
    text(`P${st.playerPos}/4`, 28, 74, 20, PALETTE.gold, 'left', '700');
    // Top-centre: race time.
    text(formatTime(Math.round(st.raceTime * 1000)), FIELD.width / 2, 46, 28, PALETTE.text, 'center', '700');
    // Top-right: best lap.
    ctx.fillStyle = PALETTE.panel;
    roundRect(FIELD.width - 224, 12, 210, 74, 10);
    ctx.fill();
    text('BEST LAP', FIELD.width - 210, 40, 16, PALETTE.muted, 'left', '700');
    text(formatTime(me.bestLapMs), FIELD.width - 210, 70, 24, PALETTE.text, 'left', '700');
    // Bottom-right: speed.
    const kmh = Math.round(Math.abs(me.speed) * 0.45);
    ctx.fillStyle = PALETTE.panel;
    roundRect(FIELD.width - 224, FIELD.height - 96, 210, 82, 10);
    ctx.fill();
    text(String(kmh), FIELD.width - 96, FIELD.height - 30, 46, PALETTE.text, 'right', '800');
    text('km/h', FIELD.width - 88, FIELD.height - 30, 18, PALETTE.muted, 'left', '700');
    if (me.boostTimer > 0) {
      text('BOOST!', FIELD.width - 210, FIELD.height - 66, 18, PALETTE.gold, 'left', '800');
    } else if (me.drifting) {
      text('DRIFT!', FIELD.width - 210, FIELD.height - 66, 18, '#9fd8ff', 'left', '800');
    }
    // Bottom-left: standings.
    ctx.fillStyle = PALETTE.panel;
    roundRect(14, FIELD.height - 132, 210, 118, 10);
    ctx.fill();
    for (let pos = 0; pos < 4; pos += 1) {
      const idx = st.positions[pos];
      const car = race.cars[idx].state;
      const y = FIELD.height - 104 + pos * 26;
      ctx.fillStyle = car.spec.color;
      ctx.fillRect(28, y - 12, 14, 14);
      const label = `P${pos + 1}  ${car.spec.name}`;
      const isLeader = pos === 0;
      const color = isLeader && idx === 0 ? PALETTE.gold : PALETTE.text;
      text(label, 50, y, 17, color, 'left', isLeader ? '800' : '400');
      if (idx === 0) text('YOU', 196, y, 13, PALETTE.gold, 'right', '700');
    }
  }

  function paintPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,201,69,0.6)';
    ctx.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    ctx.stroke();
    text(title, FIELD.width / 2, y + 64, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 112 + i * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center', '700');
  }

  function paintCountdown(race) {
    const light = race.state.countLight;
    ctx.textBaseline = 'alphabetic';
    // Three lights above the number.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < light ? '#d64545' : '#3a3d46';
      ctx.beginPath();
      ctx.arc(FIELD.width / 2 - 56 + i * 56, FIELD.height / 2 - 110, 20, 0, TAU);
      ctx.fill();
    }
    const big = light === 0 ? 'GO!' : String(light);
    const bigColor = light === 0 ? '#7fb069' : PALETTE.text;
    text(big, FIELD.width / 2, FIELD.height / 2 + 20, 92, bigColor, 'center', '800');
  }

  // Paint one frame: the coast, the road, the cars, the HUD or a panel.
  function draw(race, effects, bestMs) {
    const shake = effects.shakeOffset();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const sx = frame.x + shake.x * frame.scale;
    const sy = frame.y + shake.y * frame.scale;
    ctx.setTransform(frame.scale, 0, 0, frame.scale, sx, sy);
    paintBackdrop();
    paintRoad();
    paintMarks(effects);
    paintBridgeShade();
    // Cars under the bridge first, then the deck, then everyone else.
    for (let i = 0; i < 4; i += 1) {
      const under = bridgeUnder !== null && track.inBridgeUnder(race.cars[i].state.nearest);
      if (under) paintCar(race.cars[i], i === 0);
    }
    paintBridgeDeck();
    for (let i = 0; i < 4; i += 1) {
      const under = bridgeUnder !== null && track.inBridgeUnder(race.cars[i].state.nearest);
      if (!under) paintCar(race.cars[i], i === 0);
    }
    paintParticles(effects);
    const screen = race.state.screen;
    if (screen === SCREEN_TITLE) {
      paintPanel('SERPENT GP', [
        'Viper Coast Circuit — 3 laps, 4 cars, one flyover.',
        'Steer with ← → or A D. Hold ↑ or W to race, ↓ or S to brake and drift.',
        'Brake early into the hairpins, hold the drift, and the boost is yours.',
        bestMs ? `Best total: ${formatTime(bestMs)}` : 'No best time yet — set one.',
      ], 'Press Space or click to start');
      return;
    }
    paintHud(race);
    if (screen === SCREEN_COUNTDOWN) paintCountdown(race);
    else if (screen === SCREEN_PAUSED) {
      paintPanel('Paused', ['The race waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_FINISHED) {
      const me = race.cars[0].state;
      paintPanel(`FINISH — P${race.state.playerPos}/4`, [
        `Total time ${formatTime(Math.round(me.finishTime * 1000))}`,
        `Best lap ${formatTime(me.bestLapMs)}   •   Best total ${formatTime(bestMs)}`,
      ], 'Press Space to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatTime };
}
