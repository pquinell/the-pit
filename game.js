// Ottawa Redblacks Field Goal Challenge
// 16-bit style browser game

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ─── Palette ────────────────────────────────────────────────────────────────
const C = {
  // Sky — overcast daylight grey
  sky:        '#c8c8cc',
  skyMid:     '#b8b8bc',
  skyHorizon: '#a8a8ae',
  // Buildings — tan/beige apartment towers
  bldgA:      '#c8aa70',
  bldgB:      '#b89858',
  bldgWindow: '#8a7040',
  bldgShadow: '#9a8050',
  // Trees
  treeLight:  '#3a7a22',
  treeDark:   '#26521a',
  // End zone wall — dark purple/maroon
  wall:       '#1e0e38',
  wallLight:  '#2a1450',
  wallShadow: '#140828',
  // Field
  field:      '#3a8a2a',
  fieldLine:  '#4aaa35',
  endzoneGrn: '#2d7022',
  // Team
  red:        '#B30000',
  redLight:   '#ff2222',
  redDark:    '#800000',
  // Uprights
  gold:       '#FFD700',
  goldDark:   '#cc9900',
  // Sponsors
  budBlue:    '#1a3aaa',
  budBlueLt:  '#2a4abb',
  gpRed:      '#cc1a00',
  tdGreen:    '#006633',
  // Pit / construction
  orange:     '#FF6600',
  pitBrown:   '#4a2c00',
  pitDark:    '#2a1800',
  // UI
  white:      '#FFFFFF',
  grey:       '#888888',
  darkGrey:   '#444444',
  black:      '#000000',
  green:      '#00cc44',
};

// ─── State ───────────────────────────────────────────────────────────────────
const STATES = {
  TITLE: 'TITLE',
  AIMING_DIRECTION: 'AIMING_DIRECTION',
  AIMING_POWER: 'AIMING_POWER',
  KICKING: 'KICKING',
  RESULT: 'RESULT',
  GAME_OVER: 'GAME_OVER',
};

const game = {
  state: STATES.TITLE,
  score: 0,
  highScore: 0,
  kicksLeft: 3,
  kickNum: 0,
  dirAngle: 0,       // -1 to 1 (left to right)
  dirLocked: false,
  power: 0,          // 0 to 1
  powerLocked: false,
  dirTimer: 0,
  powerTimer: 0,
  kickResult: null,  // 'FIELD_GOAL' | 'PIT' | 'MISS'
  resultTimer: 0,
  titleTimer: 0,
  ball: { x: 240, y: 260, vx: 0, vy: 0, active: false },
  kickTimer: 0,
  ballStartX: 240,
  ballStartY: 260,
  screenShake: 0,
  blinkTimer: 0,
  crowdSeeds: [],
  wind: 0,           // -1 (hard left) to 1 (hard right)
};

// ─── Audio ────────────────────────────────────────────────────────────────────
let audioCtx = null;

function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

// Pit audio clip — load pit.mp3 from the game folder if it exists
let pitAudio = null;
(function loadPitClip() {
  const a = new Audio('pit.mp3');
  a.addEventListener('canplaythrough', () => { pitAudio = a; }, { once: true });
  a.load();
})();

function playPitClip() {
  if (pitAudio) {
    pitAudio.currentTime = 0;
    pitAudio.volume = 1.0;
    pitAudio.play().catch(() => {});
  } else {
    sfxLautherSpecial();
  }
}

function stopPitClip() {
  if (pitAudio && !pitAudio.paused) {
    pitAudio.pause();
    pitAudio.currentTime = 0;
  }
}

function playTone(freq, duration, type = 'square', volume = 0.15, startDelay = 0) {
  try {
    const ac = getAudio();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime + startDelay);
    gain.gain.setValueAtTime(volume, ac.currentTime + startDelay);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + startDelay + duration);
    osc.start(ac.currentTime + startDelay);
    osc.stop(ac.currentTime + startDelay + duration + 0.01);
  } catch(e) {}
}

function playNoise(duration, volume = 0.1, startDelay = 0) {
  try {
    const ac = getAudio();
    const buf = ac.createBuffer(1, ac.sampleRate * duration, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const gain = ac.createGain();
    src.connect(gain);
    gain.connect(ac.destination);
    gain.gain.setValueAtTime(volume, ac.currentTime + startDelay);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + startDelay + duration);
    src.start(ac.currentTime + startDelay);
    src.stop(ac.currentTime + startDelay + duration + 0.01);
  } catch(e) {}
}

function sfxKick() {
  playNoise(0.12, 0.3);
  playTone(80, 0.15, 'sine', 0.2);
}

function sfxFieldGoal() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => playTone(f, 0.15, 'square', 0.2, i * 0.12));
}

function sfxLautherSpecial() {
  playTone(880, 0.08, 'square', 0.2, 0);
  playTone(440, 0.08, 'square', 0.2, 0.1);
  playTone(220, 0.08, 'square', 0.2, 0.2);
  playTone(110, 0.2,  'square', 0.2, 0.3);
  playNoise(0.2, 0.15, 0.35);
}

function sfxMiss() {
  playTone(440, 0.1, 'sawtooth', 0.15, 0);
  playTone(330, 0.1, 'sawtooth', 0.15, 0.1);
  playTone(220, 0.2, 'sawtooth', 0.15, 0.2);
}

function sfxTick() {
  playTone(880, 0.04, 'square', 0.05);
}

function sfxStart() {
  playTone(262, 0.1, 'square', 0.15, 0);
  playTone(330, 0.1, 'square', 0.15, 0.1);
  playTone(392, 0.2, 'square', 0.15, 0.2);
}

// ─── Wind ────────────────────────────────────────────────────────────────────
function generateWind() {
  // Mostly moderate wind, occasionally strong or calm
  const r = Math.random();
  if (r < 0.12) {
    game.wind = (Math.random() - 0.5) * 0.15; // rare calm
  } else {
    const dir = Math.random() < 0.5 ? -1 : 1;
    game.wind = dir * (0.2 + Math.random() * 0.8); // 0.2–1.0
  }
}

function windLabel() {
  const abs = Math.abs(game.wind);
  const arrow = game.wind < 0 ? '←' : '→'; // ← →
  if (abs < 0.12) return 'CALM';
  if (abs < 0.35) return arrow + ' LIGHT';
  if (abs < 0.62) return arrow + ' MEDIUM';
  if (abs < 0.82) return arrow + ' STRONG';
  return arrow + arrow + ' HOWLING';
}

function windColor() {
  const abs = Math.abs(game.wind);
  if (abs < 0.12) return C.white;
  if (abs < 0.62) return C.gold;
  return C.redLight;
}

// ─── Pixel drawing helpers ────────────────────────────────────────────────────
function px(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function text(str, x, y, color = C.white, size = 8) {
  ctx.fillStyle = color;
  ctx.font = `${size}px monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(str, x, y);
}

function textCenter(str, x, y, color = C.white, size = 8) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(str, x, y);
}

// ─── Draw: background scene ───────────────────────────────────────────────────
function drawBackground() {
  // Sky — flat overcast grey (daytime game)
  px(0, 0, 480, 108, C.sky);
  px(0, 0, 480, 45, '#d2d2d6');
  px(0, 70, 480, 38, C.skyHorizon);

  drawBuildings();
  drawCrane();

  // End zone back wall — drawn before uprights so posts appear in front
  px(0, 108, 480, 100, C.wall);
  px(0, 108, 480, 3, C.wallLight);
  px(0, 205, 480, 3, C.wallShadow);

  drawRedblacksLogo(240, 152);
  drawSponsorBanners();

  // Turf — bright green with alternating stripes and white yard lines
  // Alternating darker/lighter stripe pairs (mowing pattern)
  const stripeColors = [C.field, C.fieldLine];
  for (let i = 0; i < 8; i++) {
    const y = 208 + i * 14;
    const h = i === 0 ? 10 : 14;
    px(0, y, 480, h, stripeColors[i % 2]);
  }

  // White yard lines in perspective — closer together toward the wall
  const lineYs = [216, 222, 230, 241, 256, 277, 308];
  for (const ly of lineYs) {
    px(0, ly, 480, 2, 'rgba(255,255,255,0.55)');
  }
  // Bold end zone line at the wall/turf boundary
  px(0, 208, 480, 3, C.white);

  // Uprights drawn last so they sit in front of the wall
  drawUprights();
}

// ─── Draw: apartment buildings ────────────────────────────────────────────────
function drawBuildings() {
  // Three mid-rise towers visible above wall — from photo reference
  const towers = [
    { x: 12,  y: 14, w: 62, h: 95, color: '#c8aa70', shadow: '#a88850' },
    { x: 155, y: 22, w: 48, h: 87, color: '#bea060', shadow: '#9e8040' },
    { x: 380, y: 18, w: 70, h: 90, color: '#c8aa70', shadow: '#a88850' },
  ];

  for (const t of towers) {
    // Main body
    px(t.x, t.y, t.w, t.h, t.color);
    // Shadow / depth on right side
    px(t.x + t.w - 8, t.y, 8, t.h, t.shadow);
    // Rooftop detail
    px(t.x, t.y, t.w, 4, '#d4b878');
    // Windows grid (darker squares)
    for (let row = 0; row < Math.floor(t.h / 12) - 1; row++) {
      for (let col = 0; col < Math.floor((t.w - 10) / 10); col++) {
        const wx = t.x + 5 + col * 10;
        const wy = t.y + 10 + row * 12;
        px(wx, wy, 5, 6, C.bldgWindow);
        // Occasional lit window
        if ((row * 7 + col * 3) % 5 === 0) px(wx, wy, 5, 6, '#e0c888');
      }
    }
  }
}


// ─── Draw: crane (bottom visible above wall, left side) ──────────────────────
function drawCrane() {
  // Only the lower mast section is visible — the crane towers far above the frame.
  // Positioned left of centre, behind the wall (drawn before wall covers the base).
  const mx = 72;   // mast centre x
  const mTop = 0;  // mast enters from top of canvas (crane is very tall)
  const mBot = 112; // wall hides everything below this

  const railW  = 5;   // each vertical rail width
  const spread = 10;  // half-gap between the two rails

  // Left rail
  px(mx - spread - railW, mTop, railW, mBot, '#5a5a5a');
  px(mx - spread - railW + 1, mTop, railW - 2, mBot, '#6e6e6e');

  // Right rail
  px(mx + spread, mTop, railW, mBot, '#5a5a5a');
  px(mx + spread + 1, mTop, railW - 2, mBot, '#6e6e6e');

  // Diagonal cross-bracing between the rails (lattice pattern)
  const bracingStep = 18;
  for (let y = mTop; y < mBot; y += bracingStep) {
    // Diagonal going down-right
    for (let i = 0; i < bracingStep; i++) {
      const bx = mx - spread + Math.round((i / bracingStep) * (spread * 2));
      if (y + i < mBot) px(bx, y + i, 2, 1, '#4a4a4a');
    }
    // Diagonal going down-left (X cross)
    for (let i = 0; i < bracingStep; i++) {
      const bx = mx + spread - Math.round((i / bracingStep) * (spread * 2));
      if (y + i < mBot) px(bx, y + i, 2, 1, '#4a4a4a');
    }
  }

  // Horizontal platform / chord at visible top of mast (around y=8)
  px(mx - spread - railW, 6, spread * 2 + railW * 2, 4, '#666666');

  // Cabin box — operator cab sitting on top platform, partially cut by canvas top
  px(mx - 14, 0, 28, 12, '#cc6600');   // orange cab body
  px(mx - 12, 0, 24, 10, '#dd7711');   // lighter face
  px(mx - 10, 2,  8,  6, '#88ccff');   // cab window (blue tint)
}

// ─── Draw: uprights ──────────────────────────────────────────────────────────
function drawUprights() {
  // Goal posts stand IN FRONT of the end zone wall, base on the turf.
  // Single centre stem from ground to crossbar, then two parallel uprights.
  const cx      = 240;
  const baseY   = 214;  // stem base — sits on the turf/wall line
  const crossY  = 140;  // crossbar height
  const tipY    = 16;   // top of the two uprights
  const halfBar = 50;   // half-width of crossbar (posts are at cx ± 50)

  function goldLine(x1, y1, x2, y2, thick) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = thick + 2;
    ctx.strokeStyle = C.gold;
    ctx.stroke();
    ctx.lineWidth = thick - 1;
    ctx.strokeStyle = C.goldDark;
    ctx.stroke();
  }

  // Centre stem (ground → crossbar)
  goldLine(cx, baseY, cx, crossY, 6);

  // Crossbar
  goldLine(cx - halfBar, crossY, cx + halfBar, crossY, 5);

  // Left vertical post (crossbar → tip, straight up)
  goldLine(cx - halfBar, crossY, cx - halfBar, tipY, 5);

  // Right vertical post
  goldLine(cx + halfBar, crossY, cx + halfBar, tipY, 5);

  // Small base cap on the turf
  px(cx - 4, baseY, 8, 4, C.gold);

  ctx.lineWidth = 1;

  // Flags at each post tip — blow in wind direction
  drawPostFlag(cx - halfBar, tipY);
  drawPostFlag(cx + halfBar, tipY);
}

function drawPostFlag(postX, postY) {
  const abs     = Math.abs(game.wind);
  const dir     = game.wind >= 0 ? 1 : -1;
  const len     = Math.round(8 + abs * 18);  // 8px calm → 26px howling
  const flutter = Math.sin(game.titleTimer * (0.15 + abs * 0.25)) * (1 + abs * 3);

  // Thin white flagpole stub at tip so flag has a visible attachment point
  px(postX - 1, postY - 2, 3, 4, C.white);

  // Pennant: 5 rows tapering to a point, each row 2px tall, bright orange
  for (let row = 0; row < 5; row++) {
    const rowLen = Math.max(1, Math.round(len * (1 - row * 0.2)));
    const sag    = Math.round(row * 1.4 + flutter * (row / 4));
    const rx     = dir > 0 ? postX : postX - rowLen;
    const col    = row < 3 ? C.orange : '#cc4400';
    px(rx, postY + row * 2 + sag, rowLen, 2, col);
  }
}


// ─── Draw: Redblacks "R" roundel on end zone wall ────────────────────────────
function drawRedblacksLogo(cx, cy) {
  const r = 28;
  // Outer dark ring
  for (let dy = -r; dy <= r; dy++) {
    const halfW = Math.round(Math.sqrt(r * r - dy * dy));
    px(cx - halfW, cy + dy, halfW * 2, 1, C.wallShadow);
  }
  // Inner red circle
  const ri = r - 5;
  for (let dy = -ri; dy <= ri; dy++) {
    const halfW = Math.round(Math.sqrt(ri * ri - dy * dy));
    px(cx - halfW, cy + dy, halfW * 2, 1, C.red);
  }
  // White inner ring
  const rw = ri - 3;
  for (let dy = -rw; dy <= rw; dy++) {
    const halfW = Math.round(Math.sqrt(rw * rw - dy * dy));
    px(cx - halfW, cy + dy, halfW * 2, 1, C.white);
  }
  // Red fill for the inner circle
  const rc = rw - 2;
  for (let dy = -rc; dy <= rc; dy++) {
    const halfW = Math.round(Math.sqrt(rc * rc - dy * dy));
    px(cx - halfW, cy + dy, halfW * 2, 1, C.red);
  }

  // Pixel-art "R" letter centered in the circle
  const lx = cx - 7, ly = cy - 10;
  // Vertical stem
  px(lx,     ly,     4, 20, C.white);
  // Top bowl
  px(lx + 4, ly,     6,  2, C.white);
  px(lx + 10, ly + 2, 2,  6, C.white);
  px(lx + 4, ly + 8,  6,  2, C.white);
  // Leg (diagonal)
  px(lx + 4,  ly + 10, 4, 2, C.white);
  px(lx + 8,  ly + 12, 3, 2, C.white);
  px(lx + 10, ly + 14, 3, 4, C.white);
}

// ─── Draw: sponsor banners on wall ───────────────────────────────────────────
function drawSponsorBanners() {
  // Four equal panels spanning full 480px width, sitting at bottom of wall
  const y = 184, h = 20, panelW = 120;

  // Panel 1 — Gabriel Pizza (red)
  px(0, y, panelW, h, C.gpRed);
  px(1, y + 1, panelW - 2, h - 2, '#dd2200');
  textCenter('Gabriel Pizza', 60, y + 12, C.white, 8);

  // Panel 2 — Bud Light (blue)
  px(panelW, y, panelW, h, C.budBlue);
  px(panelW + 1, y + 1, panelW - 2, h - 2, C.budBlueLt);
  textCenter('BUD LIGHT', 180, y + 12, C.white, 9);

  // Panel 3 — TD Bank (green)
  px(panelW * 2, y, panelW, h, C.tdGreen);
  px(panelW * 2 + 1, y + 1, panelW - 2, h - 2, '#007744');
  textCenter('TD', 300, y + 12, C.white, 9);

  // Panel 4 — OLG (grey/dark — common Ottawa venue sponsor)
  px(panelW * 3, y, panelW, h, '#333344');
  px(panelW * 3 + 1, y + 1, panelW - 2, h - 2, '#3a3a52');
  textCenter('OLG', 420, y + 12, C.white, 9);

  // Thin dividers between panels
  for (let i = 1; i < 4; i++) {
    px(panelW * i - 1, y, 2, h, C.wallShadow);
  }
}

// ─── Draw: Kicker (Lauther sprite) ───────────────────────────────────────────
function drawKicker(kicking) {
  const x = 228;
  const y = 255;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x + 12, y + 38, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs — black pants
  if (kicking) {
    // Kicking pose: right leg up
    px(x + 8, y + 20, 5, 12, C.black);   // left leg
    px(x + 15, y + 14, 5, 10, C.black);  // right leg raised
    px(x + 15, y + 24, 6, 6, C.black);   // right shoe
    px(x + 7, y + 32, 6, 6, C.black);    // left shoe
  } else {
    px(x + 8, y + 20, 5, 14, C.black);
    px(x + 15, y + 20, 5, 14, C.black);
    px(x + 7, y + 32, 6, 6, C.black);
    px(x + 14, y + 32, 6, 6, C.black);
  }

  // Jersey — red #B30000
  px(x + 6, y + 8, 16, 14, C.red);
  // Number 4 on jersey
  px(x + 11, y + 10, 2, 8, C.white);
  px(x + 13, y + 10, 2, 4, C.white);
  px(x + 13, y + 14, 2, 4, C.white);

  // Arms
  if (kicking) {
    px(x + 2, y + 8, 4, 10, C.red);     // left arm out
    px(x + 22, y + 6, 4, 8, C.red);     // right arm up
  } else {
    px(x + 2, y + 10, 4, 8, C.red);
    px(x + 22, y + 10, 4, 8, C.red);
  }

  // Helmet — black
  px(x + 7, y - 2, 14, 12, C.black);
  // Helmet red stripe
  px(x + 13, y - 2, 3, 12, C.red);
  // Face mask
  px(x + 7, y + 4, 3, 6, C.grey);
  px(x + 8, y + 6, 8, 2, C.grey);
  // Eye
  px(x + 10, y + 2, 2, 2, C.white);

  // Shoulder pads
  px(x + 3, y + 7, 6, 3, C.red);
  px(x + 19, y + 7, 6, 3, C.red);
}

// ─── Draw: Ball ───────────────────────────────────────────────────────────────
function drawBall(bx, by, scale) {
  scale = scale || 1;
  const w = Math.max(2, Math.round(8 * scale));
  const h = Math.max(2, Math.round(6 * scale));
  px(bx - w/2, by - h/2, w, h, '#8B4513');
  if (scale > 0.5) {
    px(bx - 1, by - h/2, 2, h, C.white);
    px(bx - w/2 + 1, by - 1, w - 2, 2, C.white);
  }
}

// ─── Draw: Ball on tee ───────────────────────────────────────────────────────
function drawBallOnTee() {
  px(238, 236, 4, 8, C.orange);
  px(235, 241, 10, 3, C.orange);
  drawBall(240, 232, 1);
}

// ─── Draw: HUD ────────────────────────────────────────────────────────────────
function drawHUD() {
  // Score box
  px(4, 4, 90, 18, C.black);
  px(5, 5, 88, 16, '#1a0000');
  textCenter(`SCORE: ${game.score}`, 50, 16, C.gold, 9);

  // Kicks remaining
  px(386, 4, 90, 18, C.black);
  px(387, 5, 88, 16, '#1a0000');
  textCenter(`KICK ${game.kickNum} OF 3`, 431, 16, C.white, 9);

  // High score
  textCenter(`HI: ${game.highScore}`, 240, 12, C.grey, 8);

  // Wind indicator — below the score box, left side (clear of the post-tip flags)
  px(4, 24, 120, 14, C.black);
  px(5, 25, 118, 12, '#0a0a18');
  textCenter('WIND: ' + windLabel(), 65, 34, windColor(), 8);
}

// ─── Draw: Direction meter ────────────────────────────────────────────────────
function drawDirectionMeter() {
  const cx = 240, cy = 278;
  const r = 44;

  // Background arc
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI);
  ctx.strokeStyle = C.darkGrey;
  ctx.lineWidth = 8;
  ctx.stroke();

  // Sweet spot (center green zone)
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.38, Math.PI * 1.62);
  ctx.strokeStyle = C.green;
  ctx.lineWidth = 8;
  ctx.stroke();

  // Label
  textCenter('DIRECTION', cx, cy + 22, C.white, 7);
  textCenter('< PRESS SPACE >', cx, cy + 32, C.gold, 7);

  // Needle
  const angle = Math.PI * 1.5 + (game.dirAngle * Math.PI * 0.45);
  const nx = cx + Math.cos(angle) * r;
  const ny = cy + Math.sin(angle) * r;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nx, ny);
  ctx.strokeStyle = C.red;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Needle tip
  px(nx - 2, ny - 2, 4, 4, C.redLight);
}

// ─── Draw: Power meter ───────────────────────────────────────────────────────
function drawPowerMeter() {
  const x = 14, y = 200;
  const w = 16, h = 100;

  // Background
  px(x, y, w, h, C.darkGrey);
  px(x + 1, y + 1, w - 2, h - 2, C.black);

  // Fill
  const fillH = Math.round(game.power * (h - 2));
  const fillY = y + 1 + (h - 2) - fillH;

  // Color: green → yellow → red based on power
  let fillColor;
  if (game.power < 0.5) fillColor = C.green;
  else if (game.power < 0.75) fillColor = C.gold;
  else if (game.power < 0.9) fillColor = C.orange;
  else fillColor = C.redLight;

  px(x + 1, fillY, w - 2, fillH, fillColor);

  // Tick marks
  for (let i = 1; i < 4; i++) {
    px(x - 2, y + i * 25, w + 4, 1, C.grey);
  }

  // Label
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-Math.PI / 2);
  textCenter('POWER', 0, 3, C.white, 7);
  ctx.restore();

  // Danger zone marker
  px(x - 3, y + 1 + Math.round(0.1 * (h - 2)), w + 6, 1, C.redLight);
  textCenter('PIT!', x + w / 2, y - 4, C.orange, 7);

  textCenter('SPACE', x + w / 2, y + h + 10, C.gold, 7);
}

// ─── Draw: Locked direction indicator ────────────────────────────────────────
function drawLockedDirection() {
  const cx = 240, cy = 290;
  textCenter(`DIR LOCKED`, cx, cy + 22, C.green, 7);
  const angle = Math.PI * 1.5 + (game.dirAngle * Math.PI * 0.45);
  const nx = cx + Math.cos(angle) * 50;
  const ny = cy + Math.sin(angle) * 50;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nx, ny);
  ctx.strokeStyle = C.green;
  ctx.lineWidth = 3;
  ctx.stroke();
  px(nx - 2, ny - 2, 4, 4, C.green);
}

// ─── Draw: Result text ────────────────────────────────────────────────────────
function drawResult() {
  const blink = Math.floor(game.resultTimer / 8) % 2 === 0;
  if (game.kickResult === 'FIELD_GOAL') {
    px(90, 155, 300, 40, C.black);
    px(92, 157, 296, 36, '#001a00');
    textCenter('FIELD GOAL!', 240, 175, C.green, 18);
    textCenter('+ 3 POINTS', 240, 190, C.gold, 9);
  } else if (game.kickResult === 'PIT') {
    px(60, 150, 360, 50, C.black);
    px(62, 152, 356, 46, '#1a0800');
    textCenter('LAUTHER SPECIAL!', 240, 172, C.orange, 14);
    textCenter('INTO THE PIT!  + 5 POINTS', 240, 190, C.gold, 9);
  } else if (game.kickResult === 'MISS') {
    px(100, 155, 280, 40, C.black);
    px(102, 157, 276, 36, '#1a0000');
    textCenter('MISSED!', 240, 175, C.red, 18);
    textCenter('NO POINTS', 240, 190, C.grey, 9);
  }
}

// ─── Draw: Title screen ───────────────────────────────────────────────────────
function drawTitle() {
  // Full background
  drawBackground();

  // Title overlay
  px(40, 60, 400, 200, C.black);
  px(42, 62, 396, 196, '#0d0000');
  // Red border
  px(40, 60, 400, 4, C.red);
  px(40, 256, 400, 4, C.red);
  px(40, 60, 4, 200, C.red);
  px(436, 60, 4, 200, C.red);

  textCenter('OTTAWA REDBLACKS', 240, 95, C.red, 14);
  textCenter('FIELD GOAL CHALLENGE', 240, 115, C.white, 11);

  // Logo-ish separator
  px(100, 122, 280, 3, C.gold);

  textCenter('3 KICKS TO PROVE', 240, 145, C.white, 9);
  textCenter('LAUTHER CAN KICK STRAIGHT!', 240, 160, C.white, 9);

  px(100, 168, 280, 2, C.darkGrey);

  textCenter('FIELD GOAL = 3 PTS', 240, 185, C.gold, 8);
  textCenter('INTO THE PIT = 5 PTS (LAUTHER SPECIAL!)', 240, 198, C.orange, 8);
  textCenter('MISS = 0 PTS', 240, 211, C.grey, 8);

  if (Math.floor(game.titleTimer / 30) % 2 === 0) {
    textCenter('PRESS SPACE TO KICK OFF!', 240, 237, C.white, 9);
  }

  textCenter(`HI SCORE: ${game.highScore}`, 240, 252, C.grey, 8);
}

// ─── Draw: Game Over screen ───────────────────────────────────────────────────
function drawGameOver() {
  drawBackground();
  px(80, 70, 320, 190, C.black);
  px(82, 72, 316, 186, '#0d0000');
  px(80, 70, 320, 4, C.red);
  px(80, 256, 320, 4, C.red);
  px(80, 70, 4, 190, C.red);
  px(396, 70, 4, 190, C.red);

  textCenter('GAME OVER', 240, 105, C.red, 18);
  px(100, 112, 280, 3, C.gold);

  textCenter(`FINAL SCORE: ${game.score}`, 240, 140, C.gold, 12);

  if (game.score === game.highScore && game.score > 0) {
    textCenter('NEW HIGH SCORE!', 240, 163, C.green, 10);
  } else {
    textCenter(`HIGH SCORE: ${game.highScore}`, 240, 163, C.grey, 9);
  }

  // Rating
  let rating, rColor;
  if (game.score >= 15) { rating = 'LAUTHER LEGEND!'; rColor = C.gold; }
  else if (game.score >= 12) { rating = 'ELITE KICKER!'; rColor = C.green; }
  else if (game.score >= 9) { rating = 'SOLID BOOT!'; rColor = C.white; }
  else if (game.score >= 5) { rating = 'NEEDS PRACTICE...'; rColor = C.orange; }
  else if (game.score >= 3) { rating = 'MAYBE LAUTHER DOES IT BETTER'; rColor = C.grey; }
  else { rating = 'INTO THE PIT, EVERY TIME'; rColor = C.red; }

  textCenter(rating, 240, 190, rColor, 9);

  if (Math.floor(game.titleTimer / 30) % 2 === 0) {
    textCenter('PRESS SPACE TO PLAY AGAIN', 240, 225, C.white, 8);
  }
}

// ─── Ball flight animation ────────────────────────────────────────────────────
function updateBall(dt) {
  if (!game.ball.active) return;
  game.ball.vx += game.wind * 0.022; // wind accelerates ball laterally
  game.ball.x += game.ball.vx;
  game.ball.y += game.ball.vy;
  game.ball.vy += 0.12; // gravity pulls ball back down
  game.kickTimer++;

  // End when ball falls back below the tee or max frames
  if (game.kickTimer > 110 || (game.kickTimer > 40 && game.ball.y > 248)) {
    game.ball.active = false;
    triggerResult();
  }
}

function launchBall() {
  const dir = game.dirAngle;   // -1 to 1
  const pow = game.power;      // 0 to 1

  game.ball.x = 240;
  game.ball.y = 232;
  // Negative vy = upward in canvas coordinate space
  game.ball.vy = -(6 + pow * 2.5);
  // Lateral drift: direction pushes ball left or right
  game.ball.vx = dir * 2.0;
  game.ball.active = true;
  game.kickTimer = 0;

  sfxKick();
  game.screenShake = 8;
}

function triggerResult() {
  const dir = Math.abs(game.dirAngle);
  const pow = game.power;

  let result;
  if (dir < 0.35 && pow >= 0.4 && pow <= 0.87) {
    result = 'FIELD_GOAL';
    game.score += 3;
    sfxFieldGoal();
    game.screenShake = 5;
  } else if (dir < 0.5 && pow > 0.87) {
    result = 'PIT';
    game.score += 5;
    playPitClip();
    game.screenShake = 10;
  } else {
    result = 'MISS';
    sfxMiss();
  }

  game.kickResult = result;
  game.state = STATES.RESULT;
  game.resultTimer = 0;

  if (game.score > game.highScore) game.highScore = game.score;
}

// ─── Flash effects ────────────────────────────────────────────────────────────
function drawFieldGoalFlash() {
  if (game.kickResult === 'FIELD_GOAL' && game.resultTimer < 20) {
    ctx.fillStyle = `rgba(255,215,0,${0.35 * (1 - game.resultTimer / 20)})`;
    ctx.fillRect(193, 22, 95, 122);  // between the posts, crossbar to tips
  }
  if (game.kickResult === 'PIT' && game.resultTimer < 20) {
    ctx.fillStyle = `rgba(255,102,0,${0.4 * (1 - game.resultTimer / 20)})`;
    ctx.fillRect(170, 108, 140, 100); // lights up the wall behind
  }
}

// ─── Main render ─────────────────────────────────────────────────────────────
function render() {
  ctx.clearRect(0, 0, 480, 320);

  // Screen shake
  let sx = 0, sy = 0;
  if (game.screenShake > 0) {
    sx = (Math.random() - 0.5) * game.screenShake;
    sy = (Math.random() - 0.5) * game.screenShake;
    game.screenShake = Math.max(0, game.screenShake - 1);
    ctx.save();
    ctx.translate(sx, sy);
  }

  if (game.state === STATES.TITLE) {
    drawTitle();
  } else if (game.state === STATES.GAME_OVER) {
    drawGameOver();
  } else {
    drawBackground();
    drawKicker(game.state === STATES.KICKING && game.kickTimer > 5);

    if (game.state === STATES.AIMING_DIRECTION || game.state === STATES.AIMING_POWER) {
      drawBallOnTee();
    } else if (game.state === STATES.KICKING) {
      if (game.ball.active) {
        // Scale ball smaller as it recedes toward uprights (y decreases)
        const scale = Math.max(0.2, (game.ball.y - 50) / 215);
        drawBall(game.ball.x, game.ball.y, scale);
      }
    } else if (game.state === STATES.RESULT) {
      drawFieldGoalFlash();
      drawResult();
    }

    if (game.state === STATES.AIMING_DIRECTION) {
      drawDirectionMeter();
    } else if (game.state === STATES.AIMING_POWER) {
      drawLockedDirection();
      drawPowerMeter();
    }

    drawHUD();
  }

  if (game.screenShake > 0) ctx.restore();
}

// ─── Input ────────────────────────────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space') return;
  e.preventDefault();
  handleSpace();
});

// Touch support
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  handleSpace();
});

function handleSpace() {
  switch (game.state) {
    case STATES.TITLE:
      startGame();
      break;
    case STATES.AIMING_DIRECTION:
      game.dirLocked = true;
      sfxTick();
      game.state = STATES.AIMING_POWER;
      game.powerTimer = 0;
      break;
    case STATES.AIMING_POWER:
      game.powerLocked = true;
      game.state = STATES.KICKING;
      launchBall();
      break;
    case STATES.RESULT:
      if (game.resultTimer > 60) nextKick();
      break;
    case STATES.GAME_OVER:
      if (game.titleTimer > 60) startGame();
      break;
  }
}

// ─── Game flow ────────────────────────────────────────────────────────────────
function startGame() {
  stopPitClip();
  game.score = 0;
  game.kicksLeft = 3;
  game.kickNum = 1;
  game.state = STATES.AIMING_DIRECTION;
  game.dirAngle = 0;
  game.dirLocked = false;
  game.powerLocked = false;
  game.dirTimer = 0;
  game.power = 0;
  game.kickResult = null;
  game.ball.active = false;
  generateWind();
  sfxStart();
}

function nextKick() {
  stopPitClip();
  game.kicksLeft--;
  if (game.kicksLeft <= 0) {
    game.state = STATES.GAME_OVER;
    game.titleTimer = 0;
    return;
  }
  game.kickNum++;
  game.state = STATES.AIMING_DIRECTION;
  game.dirAngle = 0;
  game.dirLocked = false;
  game.powerLocked = false;
  game.dirTimer = 0;
  game.power = 0;
  game.kickResult = null;
  game.ball.active = false;
  generateWind();
}

// ─── Game loop ────────────────────────────────────────────────────────────────
let last = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min((ts - last) / 16.67, 3);
  last = ts;

  game.titleTimer++;
  game.blinkTimer++;

  if (game.state === STATES.AIMING_DIRECTION) {
    game.dirTimer += dt;
    game.dirAngle = Math.sin(game.dirTimer * 0.04);
  }

  if (game.state === STATES.AIMING_POWER) {
    game.powerTimer += dt;
    game.power = (Math.sin(game.powerTimer * 0.055) + 1) / 2;
  }

  if (game.state === STATES.KICKING) {
    updateBall(dt);
  }

  if (game.state === STATES.RESULT) {
    game.resultTimer++;
  }

  render();
}

requestAnimationFrame(loop);
