// Drawing only: the world's state and the current screen in, pixels out.
// The camera follows the player's car across the hillside; the HUD is
// drawn in the fixed 1280x720 view on top of it. Flat canvas shapes and
// text, no images: the whole picture is drawn from the track data.
import { CAR, RACE_LAPS, VIEW_H, VIEW_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DONE = 'done';

/** Clickable buttons on the title and results screens, in view coordinates.
 * The renderer lays them out inside the panel each frame and writes the
 * rects it actually used here, so clicks are tested against the real boxes. */
export const BUTTONS = {
  start: { x: 440, y: 462, w: 400, h: 64 },
  help: { x: 440, y: 542, w: 400, h: 46 },
  again: { x: 440, y: 520, w: 400, h: 64 },
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const GRASS = '#4a7c3a';
const GRASS_DARK = '#3f6d31';
const ASPHALT = '#3c4148';
const ASPHALT_INNER = '#464c55';

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW_W, height / VIEW_H);
    view.x = (width - VIEW_W * view.scale) / 2;
    view.y = (height - VIEW_H * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function inView(x, y) {
    return x > cam.x - VIEW_W / 2 - 120 && x < cam.x + VIEW_W / 2 + 120 && y > cam.y - VIEW_H / 2 - 120 && y < cam.y + VIEW_H / 2 + 120;
  }

  function drawGrass(track) {
    context.fillStyle = GRASS;
    context.fillRect(cam.x - VIEW_W / 2 - 4, cam.y - VIEW_H / 2 - 4, VIEW_W + 8, VIEW_H + 8);
    // Mown stripes across the hillside, faint so the track stays the star.
    context.fillStyle = GRASS_DARK;
    const stripe = 130;
    const startY = Math.floor((cam.y - VIEW_H / 2) / stripe) * stripe;
    for (let y = startY; y < cam.y + VIEW_H / 2; y += stripe * 2) {
      context.fillRect(cam.x - VIEW_W / 2 - 4, y, VIEW_W + 8, stripe);
    }
    for (const bush of track.bushes) {
      if (!inView(bush.x, bush.y)) continue;
      context.fillStyle = '#2f5c26';
      context.beginPath();
      context.arc(bush.x, bush.y, bush.r, 0, Math.PI * 2);
      context.fill();
    }
    for (const tree of track.trees) {
      if (!inView(tree.x, tree.y)) continue;
      context.fillStyle = 'rgba(0,0,0,0.18)';
      context.beginPath();
      context.ellipse(tree.x + 4, tree.y + 6, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = tree.shade > 0.5 ? '#2c5a24' : '#35702c';
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3f8a35';
      context.beginPath();
      context.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrackLine(track, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    const s = track.samples;
    context.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i += 1) context.lineTo(s[i].x, s[i].y);
    context.closePath();
    context.stroke();
  }

  function bendAt(track, i) {
    const a = track.samples[(i - 1 + track.count) % track.count];
    const b = track.samples[(i + 1) % track.count];
    let d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    if (d > Math.PI) d -= Math.PI * 2;
    else if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function drawKerbs(track) {
    // Red and white kerb blocks on the outside of the corners only.
    for (let i = 0; i < track.count; i += 4) {
      const s = track.samples[i];
      if (!inView(s.x, s.y)) continue;
      if (Math.abs(bendAt(track, i)) < 0.012) continue;
      const side = bendAt(track, i) > 0 ? 1 : -1;
      const edge = track.halfWidth - 4;
      const cx = s.x + s.nx * side * edge;
      const cy = s.y + s.ny * side * edge;
      context.fillStyle = (Math.floor(i / 4) % 2 === 0) ? '#d33' : '#f2f2f2';
      context.save();
      context.translate(cx, cy);
      context.rotate(Math.atan2(s.ty, s.tx));
      context.fillRect(-7, -7, 14, 14);
      context.restore();
    }
  }

  function drawStartLine(track) {
    const s = track.samples[0];
    const angle = Math.atan2(s.ty, s.tx);
    context.save();
    context.translate(s.x, s.y);
    context.rotate(angle);
    const half = track.halfWidth;
    const rows = 2;
    const cols = 8;
    const cw = (half * 2) / cols;
    const ch = 9;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
        context.fillRect(-half + c * cw, -ch + r * ch, cw, ch);
      }
    }
    context.restore();
  }

  function drawCentreLine(track) {
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 3;
    context.setLineDash([26, 34]);
    context.beginPath();
    const s = track.samples;
    context.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i += 1) context.lineTo(s[i].x, s[i].y);
    context.closePath();
    context.stroke();
    context.setLineDash([]);
  }

  function drawSkids(state) {
    for (const mark of state.skids) {
      if (!inView(mark.x, mark.y)) continue;
      context.fillStyle = `rgba(20,20,20,${Math.max(0, 0.5 - mark.age * 0.32)})`;
      context.beginPath();
      context.arc(mark.x, mark.y, 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(2, 4, CAR.length * 0.62, CAR.width * 0.62, car.angle, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle + car.slip * 0.6);
    // Wheels.
    context.fillStyle = '#16181c';
    const wl = CAR.length * 0.32;
    const ww = CAR.width * 0.5;
    context.fillRect(-wl, -ww - 2, 11, 5);
    context.fillRect(wl - 8, -ww - 2, 11, 5);
    context.fillRect(-wl, ww - 3, 11, 5);
    context.fillRect(wl - 8, ww - 3, 11, 5);
    // Body.
    context.fillStyle = car.color;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(-CAR.length / 2 + 3, -CAR.width / 2 + 3, CAR.length - 6, 5, 3);
    context.fill();
    // Cockpit and stripe.
    context.fillStyle = '#1b2430';
    roundRect(-4, -CAR.width / 2 + 4, 12, CAR.width - 8, 4);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.fillRect(-CAR.length / 2 + 2, -2, 6, 4);
    // Headlights.
    context.fillStyle = '#ffe9a8';
    context.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 4);
    context.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 7, 3, 4);
    // Number.
    context.fillStyle = '#fff';
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.number), -CAR.length / 2 + 9, 0);
    context.restore();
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

  function panel(x, y, w, h, fill) {
    context.fillStyle = fill || 'rgba(12,16,12,0.72)';
    roundRect(x, y, w, h, 10);
    context.fill();
  }

  function drawHud(state, extras) {
    const player = state.player;
    const pos = state.positions[0];
    const lapShown = Math.min(player.lap, RACE_LAPS);
    panel(18, 16, 250, 86);
    text(`LAP ${lapShown}/${RACE_LAPS}`, 34, 48, 26, '#fff', 'left', 'bold');
    text(ordinal(pos), 34, 82, 24, player.lap > RACE_LAPS ? '#ffd23e' : '#9fe870', 'left', 'bold');
    text('POSITION', 200, 82, 13, '#b9c4b2', 'left');
    panel(VIEW_W / 2 - 130, 16, 260, 56);
    text(formatTime(state.raceTime), VIEW_W / 2, 54, 28, '#fff', 'center', 'bold');
    panel(VIEW_W - 268, 16, 250, 86);
    text('BEST LAP', VIEW_W - 252, 40, 13, '#b9c4b2', 'left');
    text(formatTime(player.bestLapMs), VIEW_W - 252, 72, 24, '#fff', 'left', 'bold');
    text('LAST LAP', VIEW_W - 140, 40, 13, '#b9c4b2', 'left');
    text(formatTime(player.lastLapMs), VIEW_W - 140, 72, 24, '#fff', 'left', 'bold');

    // Speedometer, bottom right.
    const kmh = Math.round(Math.abs(player.speed) * 0.45);
    panel(VIEW_W - 228, VIEW_H - 108, 210, 90);
    text(String(kmh), VIEW_W - 48, VIEW_H - 42, 44, '#fff', 'right', 'bold');
    text('km/h', VIEW_W - 48, VIEW_H - 22, 14, '#b9c4b2', 'right');
    const barW = 150;
    context.fillStyle = '#222';
    roundRect(VIEW_W - 208, VIEW_H - 96, barW, 8, 4);
    context.fill();
    context.fillStyle = player.offTrack ? '#e5534b' : '#ffd23e';
    roundRect(VIEW_W - 208, VIEW_H - 96, barW * Math.min(1, Math.abs(player.speed) / 540), 8, 4);
    context.fill();
    if (player.offTrack) text('OFF TRACK', VIEW_W - 208, VIEW_H - 76, 12, '#ff9a94', 'left', 'bold');

    if (player.wrongWay) {
      text('WRONG WAY!', VIEW_W / 2, 140, 30, '#ff6b5e', 'center', 'bold');
    }
    if (state.message && state.raceTime < state.messageUntil) {
      text(state.message, VIEW_W / 2, VIEW_H / 2 - 120, 52, '#ffd23e', 'center', 'bold');
    }
    if (extras.muted) text('MUTED (M)', VIEW_W - 24, VIEW_H - 130, 13, '#b9c4b2', 'right');
  }

  function drawMinimap(state) {
    const track = state.track;
    const box = { x: 18, y: VIEW_H - 158, w: 210, h: 140 };
    panel(box.x, box.y, box.w, box.h);
    const spanX = track.bounds.maxX - track.bounds.minX;
    const spanY = track.bounds.maxY - track.bounds.minY;
    const scale = Math.min((box.w - 24) / spanX, (box.h - 24) / spanY);
    const ox = box.x + 12 + ((box.w - 24) - spanX * scale) / 2;
    const oy = box.y + 12 + ((box.h - 24) - spanY * scale) / 2;
    const mx = (x) => ox + (x - track.bounds.minX) * scale;
    const my = (y) => oy + (y - track.bounds.minY) * scale;
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(mx(track.samples[0].x), my(track.samples[0].y));
    for (let i = 1; i < track.samples.length; i += 6) context.lineTo(mx(track.samples[i].x), my(track.samples[i].y));
    context.closePath();
    context.stroke();
    for (let i = 0; i < state.cars.length; i += 1) {
      const car = state.cars[i];
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(mx(car.x), my(car.y), i === 0 ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      if (i === 0) {
        context.strokeStyle = '#fff';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(mx(car.x), my(car.y), 8.5, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawCountdown(state) {
    const left = state.countdownLeft;
    const n = Math.ceil(left / 1000);
    if (n >= 1 && n <= 3) {
      text(String(n), VIEW_W / 2, VIEW_H / 2 - 40, 120, n === 1 ? '#ff6b5e' : '#fff', 'center', 'bold');
      text('GET READY', VIEW_W / 2, VIEW_H / 2 + 40, 24, '#ffd23e', 'center', 'bold');
    }
  }

  function drawPanelBox(title, lines, prompt, buttons) {
    context.fillStyle = 'rgba(10,14,10,0.55)';
    context.fillRect(0, 0, VIEW_W, VIEW_H);
    const w = 640;
    // The panel grows with its lines and its buttons: title, then the
    // lines, then the buttons stacked with gaps, then the prompt at the foot.
    const buttonHeights = buttons ? buttons.reduce((sum, b) => sum + b.h + 12, -12) : 0;
    const h = 128 + lines.length * 34 + (buttons ? buttonHeights + 44 : 0) + (prompt ? 46 : 24);
    const x = (VIEW_W - w) / 2;
    const y = (VIEW_H - h) / 2;
    panel(x, y, w, h, 'rgba(16,22,16,0.94)');
    context.strokeStyle = '#ffd23e';
    context.lineWidth = 3;
    roundRect(x, y, w, h, 10);
    context.stroke();
    text(title, VIEW_W / 2, y + 70, 46, '#fff', 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW_W / 2, y + 118 + i * 34, 21, '#cfd8cc', 'center');
    }
    if (buttons) {
      let by = y + 118 + lines.length * 34 + 14;
      for (const b of buttons) {
        const rect = { x: (VIEW_W - b.w) / 2, y: by, w: b.w, h: b.h };
        // Tell the input side where this button really ended up.
        BUTTONS[b.key] = rect;
        context.fillStyle = b.primary ? '#ffd23e' : 'rgba(255,255,255,0.12)';
        roundRect(rect.x, rect.y, rect.w, rect.h, 10);
        context.fill();
        text(b.label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8, 24, b.primary ? '#1a1a1a' : '#fff', 'center', 'bold');
        by += b.h + 12;
      }
    }
    if (prompt) text(prompt, VIEW_W / 2, y + h - 22, 18, '#ffd23e', 'center');
  }

  /** Paint one frame: the hillside, the track, the cars, then the HUD or a panel. */
  function draw(state, screen, extras) {
    const player = state.player;
    cam.x = player.x;
    cam.y = player.y;
    // Keep the view inside the hillside with a little margin.
    const m = 90;
    const minCamX = state.track.bounds.minX - m + VIEW_W / 2;
    const maxCamX = state.track.bounds.maxX + m - VIEW_W / 2;
    const minCamY = state.track.bounds.minY - m + VIEW_H / 2;
    const maxCamY = state.track.bounds.maxY + m - VIEW_H / 2;
    if (minCamX < maxCamX) cam.x = Math.max(minCamX, Math.min(maxCamX, cam.x));
    if (minCamY < maxCamY) cam.y = Math.max(minCamY, Math.min(maxCamY, cam.y));

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#1d2b1a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.save();
    context.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
    drawGrass(state.track);
    drawTrackLine(state.track, 152, '#2c3138');
    drawTrackLine(state.track, 144, ASPHALT);
    drawTrackLine(state.track, 136, ASPHALT_INNER);
    drawCentreLine(state.track);
    drawKerbs(state.track);
    drawStartLine(state.track);
    drawSkids(state);
    const order = [...state.cars].sort((a, b) => b.y - a.y);
    for (const car of order) drawCar(car);
    context.restore();

    if (screen === SCREEN_TITLE) {
      const lines = ['Three laps around the ridge. Beat the three rivals.', 'Drive with W A S D or the arrow keys. Space brakes.'];
      if (extras.showHelp) {
        lines.push('Stay on the asphalt: the grass is slow. Pass all four');
        lines.push('quarter gates or the lap does not count. P pauses,');
        lines.push('R restarts, M mutes the engine. First across the');
        lines.push('line after lap 3 wins.');
      }
      if (extras.bestMs) lines.push(`Your best race: ${formatTime(extras.bestMs)}`);
      drawPanelBox('SUNSET RIDGE', ['GRAND PRIX', ...lines], 'Click START RACE or press Enter', [
        { key: 'start', label: 'START RACE', primary: true, w: 400, h: 64 },
        { key: 'help', label: extras.showHelp ? 'HIDE HOW TO PLAY' : 'HOW TO PLAY', primary: false, w: 400, h: 46 },
      ]);
      return;
    }
    drawHud(state, extras);
    drawMinimap(state);
    if (screen === SCREEN_RACE && state.phase === 'countdown') drawCountdown(state);
    if (screen === SCREEN_PAUSED) {
      drawPanelBox('PAUSED', ['The ridge will wait for you.'], 'Press P or click to resume');
    } else if (screen === SCREEN_DONE) {
      const pos = state.positions[0];
      const lines = [
        `You finished ${ordinal(pos)} in ${formatTime(player.finishTime)}.`,
        `Best lap ${formatTime(player.bestLapMs)}  ·  Last lap ${formatTime(player.lastLapMs)}`,
        pos === 1 ? 'Champion of the ridge!' : 'The rivals are already warming up for a rematch.',
      ];
      drawPanelBox(pos === 1 ? 'YOU WIN!' : 'RACE OVER', lines, 'Click RACE AGAIN or press R', [
        { key: 'again', label: 'RACE AGAIN', primary: true, w: 400, h: 64 },
      ]);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
