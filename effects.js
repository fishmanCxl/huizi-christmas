(() => {
  'use strict';

  const canvas = document.getElementById('fx');
  const scene = document.getElementById('scene');
  const fox = document.getElementById('fox');
  const ctx = canvas?.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const berry = '#ff5579', gold = '#ffcc65', ice = '#57e7d0', ivory = '#fff0bd';
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = items => items[Math.floor(Math.random() * items.length)];
  const particles = [], rockets = [], embers = [], snow = [];
  const halos = new Map();
  const snowflake = new Image();
  snowflake.src = './assets/snowflake.webp';
  let width = 0, height = 0, frame = 0, last = 0, bounds, face, radius = 0;
  let audio, master, wanted = false, sound = false, cancelSoundRequest;
  let musicTimer = 0, nextNote = 0, noteIndex = 0;

  function resize() {
    if (!ctx) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3000000 / Math.max(1, width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    radius = scene ? parseFloat(getComputedStyle(scene).borderTopLeftRadius) || 0 : 0;
    measureScene();
    start();
  }

  function measureBounds() {
    bounds = scene?.getBoundingClientRect();
    const box = fox?.getBoundingClientRect();
    face = box?.width && { x: box.left + box.width * .51, y: box.top + box.height * .4,
      rx: box.width * .24, ry: box.height * .19 };
  }

  function measureScene() {
    measureBounds();
    snow.length = 0;
    if (!bounds || motion.matches) return;
    const count = Math.min(46, Math.round(bounds.width * bounds.height / 6800));
    for (let i = 0; i < count; i++) {
      const near = i % 4 === 0;
      snow.push({ x: Math.random(), y: Math.random(), near, phase: rand(0, 6),
        r: near ? rand(5, 11) : rand(.55, 1.15), speed: near ? rand(23, 37) : rand(6, 14),
        turn: rand(-.7, .7) });
    }
  }

  function overFace(x, y) {
    return face && ((x - face.x) / face.rx) ** 2 + ((y - face.y) / face.ry) ** 2 < 1;
  }

  function drawFlake(radius) {
    if (snowflake.naturalWidth) {
      ctx.drawImage(snowflake, -radius, -radius, radius * 2, radius * 2);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, radius * .26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSnow(dt, time) {
    if (!snow.length || bounds.bottom < 0 || bounds.top > height) return;
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bounds.left, bounds.top, bounds.width, bounds.height, radius);
    else ctx.rect(bounds.left, bounds.top, bounds.width, bounds.height);
    ctx.clip();
    for (const f of snow) {
      f.y = (f.y + f.speed * dt / Math.max(1, bounds.height)) % 1;
      const x = bounds.left + bounds.width * f.x + Math.sin(time * .48 + f.phase) * (f.near ? 15 : 5);
      const y = bounds.top + bounds.height * f.y;
      if (overFace(x, y)) continue;
      const twinkle = .5 + .5 * Math.sin(time * 1.65 + f.phase);
      ctx.globalAlpha = f.near ? .42 + .2 * twinkle : .29 + .14 * twinkle;
      ctx.fillStyle = f.near ? '#e1faff' : '#9ccded';
      if (f.near) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(f.phase + time * f.turn);
        drawFlake(f.r);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function particle(shape, x, y, vx, vy, color, size, life, gravity) {
    return { shape, x, y, vx, vy, color, size, life, age: 0, gravity, turn: rand(-1.3, 1.3), angle: rand(-.4, .4) };
  }

  function mark(p) {
    const r = p.size;
    if (p.shape === 'flake') return drawFlake(r);
    if (p.shape === 'light') return glow(0, 0, r * 2, p.color);
    ctx.beginPath();
    if (p.shape === 'heart') {
      ctx.moveTo(0, r);
      ctx.bezierCurveTo(-2*r, -.3*r, -.76*r, -1.63*r, 0, -.59*r);
      ctx.bezierCurveTo(.76*r, -1.63*r, 2*r, -.3*r, 0, r);
    } else if (p.shape === 'star') {
      ctx.moveTo(0, -r);
      for (let i = 1; i < 8; i++) {
        const a = i * Math.PI / 4, s = i % 2 ? r * .27 : r;
        ctx.lineTo(Math.sin(a) * s, -Math.cos(a) * s);
      }
      ctx.closePath();
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  function glow(x, y, size, color) {
    if (!halos.has(color)) {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 48;
      const brush = sprite.getContext('2d'), gradient = brush.createRadialGradient(24,24,0,24,24,24);
      gradient.addColorStop(0,'#fffdfa'); gradient.addColorStop(.13,color);
      gradient.addColorStop(.38,color+'8c'); gradient.addColorStop(1,color+'00');
      brush.fillStyle = gradient; brush.fillRect(0,0,48,48);
      halos.set(color,sprite);
    }
    ctx.drawImage(halos.get(color), x - size / 2, y - size / 2, size, size);
  }

  function firework(r) {
    const speed = Math.max(86, Math.min(r.span * .56, r.rise * .35, 270)) * r.power;
    const spokes = r.power > 1 ? 36 : 27;
    const offset = rand(0, Math.PI);
    for (let i = 0; i < spokes * 2; i++) {
      const outer = i < spokes, a = offset + i * Math.PI * 2 / spokes + rand(-.065, .065);
      const v = speed * (outer ? rand(.81,1.18) : rand(.25,.76));
      embers.push({ x:r.tx, y:r.ty, vx:Math.cos(a)*v, vy:Math.sin(a)*v,
        gravity:outer ? rand(55,96) : rand(25,61), age:0, life:outer ? rand(1.1,1.56) : rand(.6,1.1),
        tail:outer ? rand(.19,.32) : .12, size:outer ? rand(1.4,2.5) : rand(.8,1.6),
        color:outer ? r.color : i%3 ? gold : ivory, flare:i%3 === 0, phase:rand(0,6) });
    }
    if (embers.length > 300) embers.splice(0, embers.length - 300);
    r.flash = .18;
  }

  // A particle's entire curved trail comes from its launch velocity and gravity.
  function drawEmbers(dt) {
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i], t = e.age += dt;
      if (t >= e.life) { embers.splice(i, 1); continue; }
      const from = Math.max(0,t-e.tail), mid = (from+t)*.5;
      const head = -Math.expm1(-t*1.65)/1.65, tail = -Math.expm1(-from*1.65)/1.65;
      const middle = -Math.expm1(-mid*1.65)/1.65;
      const x = e.x + head*e.vx, y = e.y + head*e.vy + e.gravity*t*t*.5;
      const alpha = Math.min(1,(1-t/e.life)*3);
      ctx.globalAlpha = alpha * (.80 + .16*Math.sin(t*18+e.phase));
      ctx.strokeStyle = e.color;
      ctx.lineWidth = e.size * (1-t/e.life*.55);
      ctx.beginPath(); ctx.moveTo(e.x+tail*e.vx, e.y+tail*e.vy+e.gravity*from*from*.5);
      ctx.quadraticCurveTo(e.x+middle*e.vx, e.y+middle*e.vy+e.gravity*mid*mid*.5, x,y); ctx.stroke();
      if (e.flare) glow(x,y,6+e.size*2.5,e.color);
      if (e.flare && t > .28) {
        ctx.globalAlpha = alpha * (.45+.35*Math.sin(t*23+e.phase));
        ctx.fillStyle = ivory; ctx.fillRect(e.x+tail*e.vx-1,e.y+tail*e.vy+e.gravity*from*from*.5-1,2,2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      if (r.flash) {
        r.flash -= dt;
        if (r.flash <= 0) { rockets.splice(i,1); continue; }
        ctx.globalAlpha = r.flash / .18;
        glow(r.tx,r.ty,36 + 116*(1-ctx.globalAlpha),r.color);
        ctx.globalAlpha = 1;
        continue;
      }
      r.age += dt;
      if (r.age < 0) continue;
      const t = Math.min(1, r.age / .69);
      const tail = Math.max(0, t - .18);
      const y = f => r.y + (r.ty - r.y) * (1 - (1 - f) ** 1.55);
      const x = f => r.x + (r.tx - r.x) * f ** 2.4;
      ctx.strokeStyle = '#ffb84988';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x(tail), y(tail));
      ctx.lineTo(x(t), y(t));
      ctx.stroke();
      ctx.strokeStyle = ivory;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      glow(x(t),y(t),19,gold);
      if (t === 1) {
        firework(r);
      }
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      const progress = p.age / p.life;
      p.vx *= Math.exp(-dt * 1.1);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.angle += p.turn * dt;
      ctx.globalAlpha = Math.min(1, (1 - progress) * 2);
      if (p.welcome && overFace(p.x, p.y)) ctx.globalAlpha *= .18;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      mark(p);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function tick(time) {
    frame = 0;
    if (!particles.length && !rockets.length && !embers.length && last && time - last < 31) { start(); return; }
    const dt = last ? Math.min(.12, (time - last) / 1000) : 0;
    last = time;
    ctx.clearRect(0, 0, width, height);
    drawSnow(dt, time / 1000);
    if (rockets.length || embers.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      drawRockets(dt);
      drawEmbers(dt);
      ctx.restore();
    }
    drawParticles(dt);
    if (particles.length || rockets.length || embers.length || snow.length) start();
    else last = 0;
  }

  function start() {
    if (ctx && !frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  let lastWelcome = -Infinity;
  function welcome(interactive = false) {
    if (!ctx || !width || !height || motion.matches || document.hidden) return;
    const now = performance.now();
    if (now - lastWelcome < 850) return;
    lastWelcome = now;
    const unit = Math.min(width, height);
    const groups = [
      [.06, .78, -.98, .04], [.94, .76, -2.18, .12],
      [.14, .47, -.75, .42], [.86, .43, -2.4, .53],
      [.1, .23, .12, .78], [.9, .22, 3.1, .92],
    ];
    const count = interactive ? 24 : 19;
    for (const [x, y, direction, delay] of groups) {
      for (let i = 0; i < count; i++) {
        const shape = i % 5 === 0 ? 'flake' : i % 3 === 0 ? 'light' : 'star';
        const angle = direction + rand(-.82, .82);
        const speed = unit * rand(.31, .93);
        const color = shape === 'flake' ? ivory : pick([gold, gold, ivory, ice, berry]);
        const size = shape === 'flake' ? rand(6, 16) : shape === 'light' ? rand(6, 15) : rand(2, 6);
        const p = particle(shape, x * width + rand(-9, 9), y * height + rand(-12, 12),
          Math.cos(angle) * speed, Math.sin(angle) * speed, color, size, rand(.95, 1.7), unit * .21);
        p.age = -delay - rand(0, .23);
        p.welcome = true;
        particles.push(p);
      }
    }
    if (particles.length > 300) particles.splice(0, particles.length - 300);
    start();
  }

  // The reference site's bell arrangement. Scores use MIDI pitch and quarter-note beats.
  const melody = [
    [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],
    [76,1],[79,1],[72,1.5],[74,.5],[76,4],
    [77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],
    [76,1],[74,1],[74,1],[76,1],[74,2],[79,2]
  ];

  function bell(note, time, volume = .13) {
    const hz = 440 * 2 ** ((note - 69) / 12);
    [1, 2.756].forEach((partial, index) => {
      const oscillator = audio.createOscillator(), envelope = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = hz * partial;
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(volume / (index * 4 + 1), time + .008);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + 1.8);
      oscillator.connect(envelope).connect(master);
      oscillator.start(time);
      oscillator.stop(time + 1.9);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    });
  }

  function scheduleNotes() {
    if (!sound || document.hidden || audio.state !== 'running') return;
    nextNote = Math.max(nextNote, audio.currentTime);
    while (nextNote < audio.currentTime + .35) {
      const [note, beats] = melody[noteIndex % melody.length];
      bell(note, nextNote);
      if (noteIndex % 4 === 0) bell(48 + Math.floor(noteIndex / 8) % 3 * 5, nextNote, .06);
      nextNote += beats * .34;
      if (++noteIndex % melody.length === 0) nextNote += 1.4;
    }
  }

  function reflectSound() {
    const running = wanted && !document.hidden && audio?.state === 'running';
    if (running === sound) return;
    sound = running;
    master.gain.setTargetAtTime(sound ? .45 : 0, audio.currentTime, .15);
    if (sound) {
      nextNote = Math.max(nextNote, audio.currentTime + .05);
      scheduleNotes();
      musicTimer = setInterval(scheduleNotes, 150);
    } else {
      clearInterval(musicTimer);
    }
    window.dispatchEvent(new CustomEvent('winter-soundchange', { detail:sound }));
  }

  async function syncSound() {
    // Browsers can hold a resume promise pending until a later user gesture.
    cancelSoundRequest?.();
    let cancel;
    const superseded = new Promise(resolve => { cancel = resolve; });
    cancelSoundRequest = cancel;
    try {
      if (wanted && !document.hidden) {
        if (!audio) {
          const Audio = window.AudioContext || window.webkitAudioContext;
          audio = new Audio();
          master = audio.createGain();
          master.gain.value = 0;
          master.connect(audio.destination);
          audio.onstatechange = reflectSound;
        }
        // This call must reach the browser during the originating user gesture.
        await Promise.race([audio.resume(), superseded]);
      } else if (audio) {
        reflectSound();
        await Promise.race([audio.suspend(), superseded]);
      }
    } catch {
      if (cancelSoundRequest === cancel && !document.hidden) wanted = false;
    }
    if (cancelSoundRequest === cancel) {
      cancelSoundRequest = undefined;
      reflectSound();
    }
    return sound;
  }

  function setSoundEnabled(value) {
    wanted = Boolean(value);
    return syncSound();
  }

  function burst(kind, x = width / 2, y = height / 2) {
    if (document.hidden) return;
    const magic = kind === 'magic', feed = kind === 'feed';
    if (sound && audio.state === 'running') {
      const chord = magic ? [72,76,79,84] : feed ? [74,78] : [76,81];
      chord.forEach((note, i) => bell(note, audio.currentTime + i * .105, .12));
    }
    if (!ctx) return;
    if (magic && !motion.matches) {
      rockets.length = 0;
      const left = Math.max(0, bounds?.left ?? 0), top = Math.max(0, bounds?.top ?? 0);
      const span = Math.min(width, bounds?.right ?? width) - left;
      const rise = Math.min(height, bounds?.bottom ?? height) - top;
      const pet = fox?.getBoundingClientRect();
      const leftBank = Math.max(left+span*.035, Math.min(left+span*.21, (pet?.left ?? left+span*.13)-9));
      const rightBank = Math.min(left+span*.965, Math.max(left+span*.79, (pet?.right ?? left+span*.87)+9));
      const ground = Math.max(top+rise*.58, Math.min(top+rise*.79, (pet?.bottom ?? top+rise*.73)-8));
      const launch = (bank, tx, ty, delay, color, power) => rockets.push({x:bank, y:ground,
        tx:left+span*tx, ty:top+rise*ty, age:-delay, color, power, span, rise});
      launch(leftBank,.30,.24,0,gold,.90);
      launch(rightBank,.74,.22,.24,berry,.87);
      launch(leftBank,.45,.145,.53,ice,.91);
      launch(rightBank,.62,.175,.78,gold,.95);
      launch(leftBank,.49,.22,1.12,gold,1.25);
      start();
      return;
    }
    const count = motion.matches ? 4 : feed ? 24 : 18;
    for (let i = 0; i < count; i++) {
      const shape = magic ? 'star' : feed && i % 3 ? 'crumb' : i % 4 ? 'heart' : 'star';
      const color = shape === 'crumb' ? pick(['#d88b48','#ad633c',gold]) : pick([berry,gold,ivory]);
      const p = particle(shape, x + rand(-12, 12), y + rand(-5, 5), rand(-117,117),
        rand(-185,-70), color, shape === 'crumb' ? rand(2,4) : rand(4,9), rand(.72,1.28), feed ? 185 : 76);
      if (motion.matches) {
        p.x += rand(-18,18); p.y += rand(-18,18);
        p.vx = p.vy = p.turn = p.gravity = 0; p.life = .45;
      }
      particles.push(p);
    }
    if (particles.length > 300) particles.splice(0, particles.length - 300);
    start();
  }

  window.winterEffects = { burst, welcome, setSoundEnabled, toggleSound: () => setSoundEnabled(!wanted), isSoundOn: () => sound };
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', measureBounds, { passive: true });
  if (scene && window.ResizeObserver) new ResizeObserver(measureScene).observe(scene);
  if (fox && window.ResizeObserver) new ResizeObserver(measureBounds).observe(fox);
  motion.addEventListener('change', () => { particles.length = rockets.length = embers.length = 0; measureScene(); start(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; }
    else start();
    syncSound();
  });
  resize();
  if (document.readyState === 'complete') welcome();
  else window.addEventListener('load', () => welcome(), { once: true });
})();
