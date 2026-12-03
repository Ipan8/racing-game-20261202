// The juice: skid marks, smoke and dust, boost flames, and trauma-based
// screen shake — shake grows with the square of trauma, so a light knock
// barely moves the frame and a hard one punches. Visual only: nothing here
// moves a car or stalls the simulation.
export function createEffects() {
  const marks = []; // {x1, y1, x2, y2, life}
  const particles = []; // {x, y, vx, vy, life, max, size, color, grow}
  let trauma = 0;
  let clock = 0;

  function addTrauma(amount) {
    trauma = Math.min(1, trauma + amount);
  }

  function addMark(x1, y1, x2, y2) {
    marks.push({ x1, y1, x2, y2, life: 1 });
    if (marks.length > 400) marks.splice(0, marks.length - 400);
  }

  function addParticle(p) {
    particles.push(p);
    if (particles.length > 300) particles.splice(0, particles.length - 300);
  }

  function smoke(x, y, big) {
    addParticle({
      x, y,
      vx: (Math.random() - 0.5) * 30,
      vy: -30 - Math.random() * 30,
      life: 1, max: 1,
      size: big ? 12 : 8,
      color: '200,200,205', grow: 26,
    });
  }

  function dust(x, y) {
    addParticle({
      x, y,
      vx: (Math.random() - 0.5) * 40,
      vy: -10 - Math.random() * 25,
      life: 1, max: 1,
      size: 7, color: '214,196,150', grow: 20,
    });
  }

  function flame(x, y, angle) {
    addParticle({
      x, y,
      vx: -Math.cos(angle) * 160,
      vy: -Math.sin(angle) * 160,
      life: 1, max: 1,
      size: 6, color: '246,160,40', grow: -8,
    });
  }

  function update(dt) {
    clock += dt;
    trauma = Math.max(0, trauma - 1.4 * dt);
    for (let i = marks.length - 1; i >= 0; i -= 1) {
      marks[i].life -= dt / 9;
      if (marks[i].life <= 0) marks.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt / 0.7;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.grow * dt;
      if (p.life <= 0 || p.size <= 0) particles.splice(i, 1);
    }
  }

  // This frame's shake offset, in real time so it keeps decaying. Zero
  // once the trauma has faded out.
  function shakeOffset() {
    const shake = trauma * trauma;
    if (shake <= 0.001) return { x: 0, y: 0 };
    return {
      x: 11 * shake * Math.sin(clock * 31),
      y: 8 * shake * Math.sin(clock * 43),
    };
  }

  return {
    marks, particles,
    trauma: () => trauma,
    addTrauma, addMark, smoke, dust, flame, update, shakeOffset,
  };
}
