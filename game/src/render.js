// Drawing only: the race state in, pixels out. The 1280x720 playfield is
// scaled to fit the window and centred, the margin filled with the backdrop
// colour. The whole Viper Coast circuit is on screen at once — the track's
// serpent shape is the picture — so the HUD sits in the corners, off the road.
import { CAR, FIELD, FONT, LAPS, PALETTE, ROAD_HALF } from './config.js';
import { createRandom } from './random.js';
import {
  SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_TITLE,
} from './race.js';

const TAU = Math.PI * 2;

function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.--';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const c = Math.floor((total % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // Decorations, placed once from a fixed seed so every run looks the same.
  const random = createRandom(20261203);
  const trees = [];
  const dots = [];
  const tyreStacks = [];
  for (let i = 0; i < 220; i += 1) {
    dots.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 1 + random() * 2 });
  }
  let guard = 0;
  while (trees.length < 16 && guard < 400) {
    guard += 1;
    const x = 40 + random() * (FIELD.width - 80);
    const y = 130 + random() * (FIELD.height - 170);
    if (track.nearest(x, y).dist > ROAD_HALF + 46) trees.push({ x, y, r: 11 + random() * 7 });
  }
  // Tyre stacks guard the outside of the two hairpins.
  const hairpinR = track.nearest(1168, 490).index;
  const hairpinL = track.nearest(152, 280).index;
  for (const [apex, side] of [[hairpinR, 1], [hairpinL, -1]]) {
    for (let k = -2; k <= 2; k += 1) {
      const p = track.pointAt(track.progressOf(apex) + k * 55);
      const nx = Math.cos(p.angle + Math.PI / 2) * side;
      const ny = Math.sin(p.angle + Math.PI / 2) * side;
      tyreStacks.push({ x: p.x + nx * (ROAD_HALF + 26), y: p.y + ny * (ROAD_HALF + 26) });
    }
  }
  // Kerb squares around the two hairpins (red/white, both edges).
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
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function roadPath(fromIndex, toIndex) {
    // A do-while: the full loop is called as roadPath(0, 0), and a plain
    // while (i !== toIndex) would never run its first step for that call,
    // leaving the whole road undrawn. (Found from the screenshots: the
    // asphalt was missing everywhere except the bridge deck.)
    context.beginPath();
    const count = track.count;
    let i = fromIndex;
    context.moveTo(track.samples[i][0], track.samples[i][1]);
    do {
      i = (i + 1) % count;
      context.lineTo(track.samples[i][0], track.samples[i][1]);
    } while (i !== toIndex);
    context.closePath();
  }

  function drawBackground() {
    // Sand everywhere, sea along the top, grass between the straights.
    context.fillStyle = PALETTE.sand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.sea;
    context.fillRect(0, 0, FIELD.width, 104);
    context.fillStyle = PALETTE.seaDeep;
    for (let x = 20; x < FIELD.width; x += 90) {
      context.beginPath();
      context.moveTo(x, 88);
      context.quadraticCurveTo(x + 22, 78, x + 45, 88);
      context.quadraticCurveTo(x + 67, 98, x + 90, 88);
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 2;
      context.stroke();
    }
    context.fillStyle = PALETTE.grass;
    roundRect(150, 196, 980, 168, 26);
    context.fill();
    roundRect(150, 396, 980, 168, 26);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.05)';
    for (const d of dots) {
      context.beginPath();
      context.arc(d.x, d.y, d.r, 0, TAU);
      context.fill();
    }
    // Grandstand below the start straight.
    context.fillStyle = PALETTE.grandstand;
    roundRect(280, 664, 220, 40, 6);
    context.fill();
    roundRect(640, 664, 220, 40, 6);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 10; i += 1) context.fillRect(292 + i * 20, 672, 10, 24);
    for (let i = 0; i < 10; i += 1) context.fillRect(652 + i * 20, 672, 10, 24);
    for (const t of trees) {
      context.fillStyle = PALETTE.treeDark;
      context.beginPath();
      context.arc(t.x + 3, t.y + 4, t.r, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, TAU);
      context.fill();
    }
    for (const s of tyreStacks) {
      context.fillStyle = PALETTE.tyre;
      context.beginPath();
      context.arc(s.x, s.y, 9, 0, TAU);
      context.fill();
      context.fillStyle = '#3a3d46';
      context.beginPath();
      context.arc(s.x, s.y, 4, 0, TAU);
      context.fill();
    }
  }

  function drawRoad() {
    // White edge first, asphalt over it: a 3 px white line each side.
    roadPath(0, 0);
    context.strokeStyle = PALETTE.edgeLine;
    context.lineWidth = ROAD_HALF * 2 + 6;
    context.lineJoin = 'round';
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = ROAD_HALF * 2;
    context.stroke();
    // Centre dashes.
    context.strokeStyle = PALETTE.centreDash;
    context.lineWidth = 3;
    context.setLineDash([18, 26]);
    context.stroke();
    context.setLineDash([]);
    // Kerbs at the hairpins.
    for (const k of kerbs) {
      context.save();
      context.translate(k.x, k.y);
      context.rotate(k.angle);
      context.fillStyle = k.red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      context.fillRect(-7, -7, 14, 14);
      context.restore();
    }
    // Start / finish: a checkered band across the road at the start line.
    const start = track.pointAt(0);
    context.save();
    context.translate(start.x, start.y);
    context.rotate(start.angle);
    for (let col = 0; col < 2; col += 1) {
      for (let row = 0; row < 12; row += 1) {
        context.fillStyle = (col + row) % 2 === 0 ? PALETTE.checkLight : PALETTE.checkDark;
        context.fillRect(-8 + col * 8, -ROAD_HALF + row * (ROAD_HALF * 2 / 12), 8, ROAD_HALF * 2 / 12);
      }
    }
    context.restore();
  }

  function drawBridgeShadow() {
    if (bridgeOver === null) return;
    context.save();
    context.translate(12, 14);
    roadPath(bridgeOver.from, bridgeOver.to);
    context.strokeStyle = 'rgba(0,0,0,0.28)';
    context.lineWidth = ROAD_HALF * 2 + 10;
    context.lineJoin = 'round';
    context.stroke();
    context.restore();
  }

  function drawBridgeDeck() {
    if (bridgeOver === null) return;
    roadPath(bridgeOver.from, bridgeOver.to);
    context.strokeStyle = PALETTE.asphaltLight;
    context.lineWidth = ROAD_HALF * 2 + 4;
    context.lineJoin = 'round';
    context.stroke();
    context.strokeStyle = PALETTE.edgeLine;
    context.lineWidth = 2;
    context.stroke();
    // Yellow rail posts along both edges of the deck.
    context.fillStyle = PALETTE.bridgeRail;
    const from = bridgeOver.from;
    const to = bridgeOver.to;
    let i = from;
    let n = 0;
    while (true) {
      const p = track.samples[i];
      const q = track.samples[(i + 1) % track.count];
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const nx = Math.cos(angle + Math.PI / 2);
      const ny = Math.sin(angle + Math.PI / 2);
      if (n % 4 === 0) {
        context.fillRect(p[0] + nx * (ROAD_HALF + 2) - 3, p[1] + ny * (ROAD_HALF + 2) - 3, 6, 6);
        context.fillRect(p[0] - nx * (ROAD_HALF + 2) - 3, p[1] - ny * (ROAD_HALF + 2) - 3, 6, 6);
      }
      n += 1;
      if (i === to) break;
      i = (i + 1) % track.count;
    }
  }

  function drawMarks(effects) {
    context.lineCap = 'round';
    for (const m of effects.marks) {
      context.strokeStyle = `rgba(20,20,24,${0.5 * m.life})`;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(m.x1, m.y1);
      context.lineTo(m.x2, m.y2);
      context.stroke();
    }
  }

  function drawCar(car, isPlayer) {
    const st = car.state;
    const spec = st.spec;
    const slideAngle = Math.atan2(st.slide, Math.max(Math.abs(st.speed), 40)) * 0.55;
    context.save();
    context.translate(st.x, st.y);
    // Ground shadow.
    context.fillStyle = 'rgba(0,0,0,0.22)';
    context.beginPath();
    context.ellipse(2, 4, CAR.length / 2, CAR.width / 2 + 1, st.angle, 0, TAU);
    context.fill();
    context.rotate(st.angle + slideAngle);
    const L = CAR.length * spec.nose;
    const W = CAR.width;
    // Body: a pointed nose, a rear wing.
    context.beginPath();
    context.moveTo(-L / 2 + 4, -W / 2);
    context.lineTo(L * 0.24, -W / 2);
    context.quadraticCurveTo(L / 2, -W / 4, L / 2, 0);
    context.quadraticCurveTo(L / 2, W / 4, L * 0.24, W / 2);
    context.lineTo(-L / 2 + 4, W / 2);
    context.quadraticCurveTo(-L / 2, W / 2, -L / 2, W / 2 - 3);
    context.lineTo(-L / 2, -W / 2 + 3);
    context.quadraticCurveTo(-L / 2, -W / 2, -L / 2 + 4, -W / 2);
    context.closePath();
    context.fillStyle = spec.color;
    context.fill();
    context.strokeStyle = spec.dark;
    context.lineWidth = 1.5;
    context.stroke();
    // Rear wing.
    context.fillStyle = spec.dark;
    context.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
    // Cockpit + windshield.
    context.fillStyle = '#20242e';
    roundRect(-2, -W / 2 + 3, 12, W - 6, 4);
    context.fill();
    context.fillStyle = 'rgba(180,220,255,0.85)';
    context.fillRect(6, -W / 2 + 4, 3, W - 8);
    // Number on the roof.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-6, 0, 6, 0, TAU);
    context.fill();
    context.fillStyle = '#20242e';
    text(spec.number, -6, 3.5, 10, '#20242e', 'center', '700');
    // Boost flame.
    if (st.boostTimer > 0) {
      context.fillStyle = '#f6a028';
      context.beginPath();
      context.moveTo(-L / 2 - 2, -5);
      context.lineTo(-L / 2 - 14 - Math.random() * 6, 0);
      context.lineTo(-L / 2 - 2, 5);
      context.closePath();
      context.fill();
    }
    if (isPlayer) {
      // A small gold ring marks the player's car.
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, L / 2 + 7, 0, TAU);
      context.stroke();
    }
    context.restore();
  }

  function drawParticles(effects) {
    for (const p of effects.particles) {
      context.fillStyle = `rgba(${p.color},${Math.max(0, p.life) * 0.55})`;
      context.beginPath();
      context.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
      context.fill();
    }
  }

  function drawHud(race) {
    const st = race.state;
    const me = race.cars[0].state;
    context.textBaseline = 'alphabetic';
    // Top-left: lap + position.
    context.fillStyle = PALETTE.panel;
    roundRect(14, 12, 210, 74, 10);
    context.fill();
    text(`LAP ${Math.min(me.lap, LAPS)}/${LAPS}`, 28, 44, 30, PALETTE.text, 'left', '800');
    text(`P${st.playerPos}/4`, 28, 74, 20, PALETTE.gold, 'left', '700');
    // Top-centre: race time.
    text(formatTime(Math.round(st.raceTime * 1000)), FIELD.width / 2, 46, 28, PALETTE.text, 'center', '700');
    // Top-right: best lap.
    context.fillStyle = PALETTE.panel;
    roundRect(FIELD.width - 224, 12, 210, 74, 10);
    context.fill();
    text('BEST LAP', FIELD.width - 210, 40, 16, PALETTE.muted, 'left', '700');
    text(formatTime(me.bestLapMs), FIELD.width - 210, 70, 24, PALETTE.text, 'left', '700');
    // Bottom-right: speed.
    const kmh = Math.round(Math.abs(me.speed) * 0.45);
    context.fillStyle = PALETTE.panel;
    roundRect(FIELD.width - 224, FIELD.height - 96, 210, 82, 10);
    context.fill();
    text(String(kmh), FIELD.width - 96, FIELD.height - 30, 46, PALETTE.text, 'right', '800');
    text('km/h', FIELD.width - 88, FIELD.height - 30, 18, PALETTE.muted, 'left', '700');
    if (me.boostTimer > 0) text('BOOST!', FIELD.width - 210, FIELD.height - 66, 18, PALETTE.gold, 'left', '800');
    else if (me.drifting) text('DRIFT!', FIELD.width - 210, FIELD.height - 66, 18, '#9fd8ff', 'left', '800');
    // Bottom-left: standings.
    context.fillStyle = PALETTE.panel;
    roundRect(14, FIELD.height - 132, 210, 118, 10);
    context.fill();
    for (let pos = 0; pos < 4; pos += 1) {
      const idx = st.positions[pos];
      const car = race.cars[idx].state;
      const y = FIELD.height - 104 + pos * 26;
      context.fillStyle = car.spec.color;
      context.fillRect(28, y - 12, 14, 14);
      text(`P${pos + 1}  ${car.spec.name}`, 50, y, 17, pos === 0 && idx === 0 ? PALETTE.gold : PALETTE.text, 'left', pos === 0 ? '800' : '400');
      if (idx === 0) text('YOU', 196, y, 13, PALETTE.gold, 'right', '700');
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = 'rgba(246,201,69,0.6)';
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text(title, FIELD.width / 2, y + 64, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 112 + i * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center', '700');
  }

  function drawCountdown(race) {
    const light = race.state.countLight;
    context.textBaseline = 'alphabetic';
    // Three lights above the number.
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = i < light ? '#d64545' : '#3a3d46';
      context.beginPath();
      context.arc(FIELD.width / 2 - 56 + i * 56, FIELD.height / 2 - 110, 20, 0, TAU);
      context.fill();
    }
    if (light === 0) {
      text('GO!', FIELD.width / 2, FIELD.height / 2 + 20, 92, '#7fb069', 'center', '800');
    } else {
      text(String(light), FIELD.width / 2, FIELD.height / 2 + 20, 92, PALETTE.text, 'center', '800');
    }
  }

  /** Paint one frame: the coast, the road, the cars, the HUD or a panel. */
  function draw(race, effects, bestMs) {
    const shake = effects.shakeOffset();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake.x * view.scale, view.y + shake.y * view.scale);
    drawBackground();
    drawRoad();
    drawMarks(effects);
    drawBridgeShadow();
    // Cars under the bridge first, then the deck, then everyone else.
    for (let i = 0; i < 4; i += 1) {
      if (bridgeUnder !== null && track.inBridgeUnder(race.cars[i].state.nearest)) {
        drawCar(race.cars[i], i === 0);
      }
    }
    drawBridgeDeck();
    for (let i = 0; i < 4; i += 1) {
      if (bridgeUnder === null || !track.inBridgeUnder(race.cars[i].state.nearest)) {
        drawCar(race.cars[i], i === 0);
      }
    }
    drawParticles(effects);
    const screen = race.state.screen;
    if (screen === SCREEN_TITLE) {
      drawPanel('SERPENT GP', [
        'Viper Coast Circuit — 3 laps, 4 cars, one flyover.',
        'Steer with ← → or A D. Hold ↑ or W to race, ↓ or S to brake and drift.',
        'Brake early into the hairpins, hold the drift, and the boost is yours.',
        bestMs ? `Best total: ${formatTime(bestMs)}` : 'No best time yet — set one.',
      ], 'Press Space or click to start');
      return;
    }
    drawHud(race);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(race);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The race waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_FINISHED) {
      const me = race.cars[0].state;
      drawPanel(`FINISH — P${race.state.playerPos}/4`, [
        `Total time ${formatTime(Math.round(me.finishTime * 1000))}`,
        `Best lap ${formatTime(me.bestLapMs)}   •   Best total ${formatTime(bestMs)}`,
      ], 'Press Space to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatTime };
}
