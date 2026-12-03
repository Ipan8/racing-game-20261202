// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), effects
// update, and the renderer paints what is there. The game moves between
// five screens: title, countdown, race, paused and finished.
//
// ?seed=N fixes the race. ?shot=start|drift|bridge|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRace, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './race.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

// The longest frame the loop catches up on; a longer stall (a hidden tab)
// is dropped, not replayed.
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam)
  ? seedParam
  : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas, race.track);
const effects = createEffects();
const audio = createAudio();
// A debug handle for play-testing (read-only state, never used by the game).
window.__serpent = { race, effects };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this
    // visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, effects, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  void scene;
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevX = 0;
  let prevY = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();
    const screen = race.state.screen;
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.resume();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) {
        race.startCountdown();
        announce('3, 2, 1, go!');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) {
        race.state.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        race.state.screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
  }

  function emitEffects() {
    // Skid marks and smoke while the player drifts; dust off the road; a
    // shake when the player goes off the road; flames on boost.
    const me = race.cars[0].state;
    const rearX = me.x - Math.cos(me.angle) * 14;
    const rearY = me.y - Math.sin(me.angle) * 14;
    if (me.drifting && Math.abs(me.speed) > 120) {
      if (prevX !== 0 || prevY !== 0) effects.addMark(prevX, prevY, rearX, rearY);
      effects.smoke(rearX, rearY, false);
    }
    prevX = rearX;
    prevY = rearY;
    if (me.offRoad && Math.abs(me.speed) > 60) {
      effects.dust(me.x, me.y);
      if (race.state.offRoadCar === 0) effects.addTrauma(0.25);
    }
    if (me.boostTimer > 0 && Math.abs(me.speed) > 200) {
      const flameX = me.x - Math.cos(me.angle) * 20;
      const flameY = me.y - Math.sin(me.angle) * 20;
      effects.flame(flameX, flameY, me.angle);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const screen = race.state.screen;
    const racing = screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE;
    if (racing) {
      while (accumulator >= STEP) {
        const current = race.state.screen;
        if (current !== SCREEN_COUNTDOWN && current !== SCREEN_RACE) break;
        const countBefore = race.state.countLight;
        const prevScreen = current;
        if (current === SCREEN_RACE) {
          race.step(input.drive());
        } else {
          race.step({ steer: 0, throttle: 0, brake: 0 });
        }
        if (race.state.screen === SCREEN_COUNTDOWN && race.state.countLight !== countBefore) {
          audio.countBeep(race.state.countLight === 0);
        }
        if (prevScreen === SCREEN_COUNTDOWN && race.state.screen === SCREEN_RACE) {
          audio.countBeep(true);
        }
        if (race.state.screen === SCREEN_RACE) emitEffects();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const me = race.cars[0].state;
    audio.update(me.speed, me.drifting, race.state.screen === SCREEN_RACE);
    // The session's best total time, kept in this browser for the title screen.
    const done = race.state.screen === SCREEN_FINISHED;
    if (done && race.state.bestMs > 0 && (best === 0 || race.state.bestMs < best)) {
      best = race.state.bestMs;
      saveBest(best);
    }
    effects.update(STEP);
    renderer.draw(race, effects, best);
  }

  // Leaving the tab pauses a running race rather than letting cars race unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.state.screen === SCREEN_RACE) {
      race.state.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Serpent GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
