(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const scene = byId('scene');
  const fox = byId('fox');
  const body = byId('pet-body');
  const bubble = byId('bubble');
  const treat = byId('treat');
  const mood = byId('mood');
  const shadow = byId('shadow');
  const glow = byId('sky-glow');
  const sound = byId('sound');
  const tilt = byId('tilt');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = window.makePetPortrait(byId('portrait'), byId('fox-art'));
  const effects = window.winterEffects;
  const pose = { tilt: 0 };
  const camera = { x: 0, y: 0 };
  const clamp = gsap.utils.clamp(-1, 1);
  let action;
  let drag;
  let suppressPetClick = false;
  let tiltEnabled = false;
  let announceTilt = true;
  let experienceStarted = false;
  let reference, latestReading, tiltFrame = 0, readingTimeout = 0;
  const tiltOffset = { x: 0, y: 0 };

  function drawCamera() {
    const { x, y } = camera;
    gsap.set('#scenery', { x: -x * 17, y: -y * 12 });
    gsap.set('#pet-plane', { x: x * 7, y: y * 3 });
    gsap.set('#presents', { x: x * 31, y: y * 18, rotation: x * .9 });
    portrait?.look(x, y);
  }

  function look(x, y, duration = .2) {
    gsap.to(camera, { x, y, duration, overwrite: true, ease: 'power2.out', onUpdate: drawCamera });
  }

  const radians = Math.PI / 180;
  function updateTilt() {
    tiltFrame = 0;
    const { alpha, beta, gamma } = latestReading;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const hasHeading = Number.isFinite(alpha);
    const a = (hasHeading ? alpha : 0) * radians, b = beta * radians, g = gamma * radians;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const cg = Math.cos(g), sg = Math.sin(g);

    // DeviceOrientation uses Z-X-Y rotations. Retain the neutral phone's right/up
    // vectors and project its current screen normal onto them, even near upright.
    if (!reference || reference.angle !== angle || reference.hasHeading !== hasHeading) {
      reference = { angle, hasHeading,
        right: [ca*cg - sa*sb*sg, sa*cg + ca*sb*sg, -cb*sg],
        up: [-sa*cb, ca*cb, sb] };
      clearTimeout(readingTimeout);
      tilt.setAttribute('aria-pressed', 'true');
      reportTilt('轻轻倾斜手机，看看慧子的反应');
    }
    const nx = ca*sg + sa*sb*cg, ny = sa*sg - ca*sb*cg, nz = cb*cg;
    const project = axis => nx*axis[0] + ny*axis[1] + nz*axis[2];
    const x = project(reference.right), y = -project(reference.up);
    const cos = Math.cos(angle * radians), sin = Math.sin(angle * radians);
    // About 18 degrees of tilt reaches the edge of the scene's parallax range.
    const nextX = clamp((x*cos + y*sin) / .31), nextY = clamp((y*cos - x*sin) / .31);
    if (Math.abs(nextX - tiltOffset.x) + Math.abs(nextY - tiltOffset.y) < .008) return;
    tiltOffset.x = nextX;
    tiltOffset.y = nextY;
    if (!drag) look(nextX, nextY, .23);
  }

  function onOrientation(e) {
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    latestReading = e;
    if (!tiltFrame) tiltFrame = requestAnimationFrame(updateTilt);
  }

  function syncTiltSensor() {
    window.removeEventListener('deviceorientation', onOrientation);
    clearTimeout(readingTimeout);
    cancelAnimationFrame(tiltFrame);
    tiltFrame = 0;
    reference = latestReading = null;
    tiltOffset.x = tiltOffset.y = 0;
    if (!drag) look(0, 0, reduced.matches ? 0 : .35);
    if (!tiltEnabled || document.hidden) return;
    window.addEventListener('deviceorientation', onOrientation);
    readingTimeout = setTimeout(() => stopTilt('未收到方向数据，可以用手指拖动雪景'), 4000);
  }

  function stopTilt(message) {
    tiltEnabled = false;
    tilt.setAttribute('aria-pressed', 'false');
    tilt.title = '开启体感视差';
    syncTiltSensor();
    reportTilt(message);
  }

  function reportTilt(message) {
    if (announceTilt) mood.textContent = message;
  }

  async function enableTilt() {
    if (reduced.matches) return reportTilt('系统已开启「减少动态效果」，体感已暂停');
    if (!window.isSecureContext) return reportTilt('请通过 HTTPS 打开网页，再开启体感');
    const sensor = window.DeviceOrientationEvent;
    if (!sensor) return reportTilt('当前浏览器不支持体感，可以拖动雪景');
    tilt.disabled = true;
    try {
      // Safari requires this request to originate directly from the user's tap.
      if (typeof sensor.requestPermission === 'function' && await sensor.requestPermission() !== 'granted') {
        return reportTilt('未获得动作与方向权限，可以拖动雪景');
      }
    } catch {
      return reportTilt('无法读取手机方向，可以拖动雪景');
    } finally {
      tilt.disabled = false;
    }
    if (reduced.matches) return;
    tiltEnabled = true;
    tilt.title = '关闭体感视差';
    reportTilt('请以舒服的姿势握住手机，正在连接体感…');
    syncTiltSensor();
  }

  const firstEvents = ['pointerup', 'touchend', 'keydown', 'click'];
  const firstHint = mood.textContent;
  function startOnInteraction(e) {
    if (experienceStarted || !e.isTrusted) return false;
    if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return false;
    if (e.type === 'pointerup' && (!e.isPrimary || e.button !== 0)) return false;
    if (e.type === 'touchend' && e.touches.length) return false;
    // A switch's own click handles its first activation, including keyboard clicks.
    if (e.type !== 'click' && (sound.contains(e.target) || tilt.contains(e.target))) return false;
    experienceStarted = true;
    firstEvents.forEach(name => document.removeEventListener(name, startOnInteraction));
    if (mood.textContent === firstHint) mood.textContent = '轻点慧子，拖动雪景';
    announceTilt = tilt.contains(e.target);
    // Both APIs need the same live gesture. Start audio before the permission prompt.
    void effects.setSoundEnabled(true);
    void enableTilt();
    effects.welcome(true);
    return true;
  }
  firstEvents.forEach(name => document.addEventListener(name, startOnInteraction));

  tilt.addEventListener('click', e => {
    if (startOnInteraction(e)) return;
    announceTilt = true;
    if (tiltEnabled) stopTilt('体感已关闭，可以拖动雪景');
    else void enableTilt();
  });
  document.addEventListener('visibilitychange', () => { if (tiltEnabled) syncTiltSensor(); });

  scene.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('.controls, .header')) return;
    suppressPetClick = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    (e.target.closest('#fox') || scene).setPointerCapture(e.pointerId);
  });

  scene.addEventListener('pointermove', e => {
    if (reduced.matches || !e.isPrimary) return;
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 7) drag.moved = true;
      if (drag.moved) look(clamp(dx / Math.min(scene.clientWidth * .3, 200)), clamp(dy / 155));
    } else if (!tiltEnabled && e.pointerType === 'mouse' && !e.target.closest('.controls, .header')) {
      look(clamp(e.clientX / scene.clientWidth * 2 - 1) * .65,
        clamp(e.clientY / scene.clientHeight * 2 - 1) * .45, .4);
    }
  });

  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    suppressPetClick = drag.moved || e.type === 'pointercancel';
    drag = undefined;
    look(tiltOffset.x, tiltOffset.y, reduced.matches ? 0 : .55);
  }
  scene.addEventListener('pointerup', release);
  scene.addEventListener('pointercancel', release);
  scene.addEventListener('lostpointercapture', release);
  scene.addEventListener('pointerleave', () => { if (!drag && !tiltEnabled) look(0, 0, .6); });

  function resetAction() {
    action?.kill();
    pose.tilt = 0;
    portrait?.pose(0);
    gsap.set([body, shadow], { clearProps: 'transform,opacity' });
    gsap.set(bubble, { clearProps: 'transform' });
    gsap.set([treat, glow], { opacity: 0 });
  }

  const replies = {
    pet: ['好暖呀！', '慧子把脸颊贴进了你的手心'],
    feed: ['啊呜！', '慧子接住了香喷喷的姜饼'],
    magic: ['看天上！', '慧子陪你一起看圣诞烟花'],
  };

  function interact(kind) {
    resetAction();
    const box = fox.getBoundingClientRect();
    const muzzleX = box.left + box.width * .35;
    const muzzleY = box.top + box.height * .44;
    const burst = () => effects.burst(kind, muzzleX, muzzleY);
    byId('bubble-text').textContent = replies[kind][0];
    mood.textContent = replies[kind][1];
    if (reduced.matches) { burst(); return; }

    action = gsap.timeline({ defaults: { ease: 'power2.out' } });
    action.fromTo(bubble, { scale: .7, rotation: -8 }, { scale: 1, rotation: 3, duration: .35, ease: 'back.out(2)' }, 0);
    const headTilt = value => ({ tilt: value, onUpdate: () => portrait?.pose(pose.tilt) });

    if (kind === 'pet') {
      burst();
      action.to(body, { xPercent: -3, scaleY: .96, rotation: -5, duration: .24 }, 0)
        .to(pose, { ...headTilt(1), duration: .25 }, 0)
        .to(body, { xPercent: 1, rotation: 2, scaleY: 1.015, duration: .25 })
        .to(body, { xPercent: 0, rotation: 0, scaleY: 1, duration: .4 })
        .to(pose, { ...headTilt(0), duration: .5 }, .45);
    } else if (kind === 'feed') {
      const origin = scene.getBoundingClientRect();
      const x = muzzleX - origin.left - treat.offsetWidth / 2;
      const y = muzzleY - origin.top - treat.offsetHeight / 2;
      gsap.set(treat, { x: x + box.width * .65, y: y + box.height * .54, rotation: 75, scale: .7, opacity: 1 });
      action.to(treat, { x, rotation: -12, duration: .55, ease: 'power1.inOut' }, 0)
        .to(treat, { y: y - 50, scale: 1.1, duration: .3 }, 0)
        .to(treat, { y, scale: .55, duration: .25, ease: 'power2.in' }, .3)
        .to(body, { yPercent: -3, rotation: 3, duration: .25 }, .23)
        .to(treat, { opacity: 0, scale: 0, duration: .1 }, .52).call(burst, null, .55)
        .to(body, { yPercent: 0, rotation: 0, scaleY: .96, duration: .18 }, .55)
        .to(body, { scaleY: 1, duration: .28, ease: 'back.out(2)' })
        .to(pose, { ...headTilt(.8), duration: .15, repeat: 3, yoyo: true }, .55);
    } else {
      burst();
      action.to(body, { scaleY: .91, scaleX: 1.05, duration: .17 }, 0)
        .to(body, { scaleY: 1.04, scaleX: .97, yPercent: -12, duration: .29 })
        .to(body, { scaleY: .94, scaleX: 1.03, yPercent: 0, duration: .29, ease: 'power2.in' })
        .to(body, { scaleY: 1, scaleX: 1, duration: .28, ease: 'back.out(2)' })
        .to(shadow, { scale: .72, opacity: .5, duration: .26, repeat: 1, yoyo: true }, .18)
        .to(glow, { opacity: .8, duration: .5 }, .5)
        .to(glow, { opacity: 0, duration: 1.7 }, 1.45);
    }
  }

  fox.addEventListener('click', e => {
    if (!suppressPetClick || e.detail === 0) interact('pet');
    suppressPetClick = false;
  });
  document.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', () => interact(button.dataset.action));
  });
  sound.addEventListener('click', e => {
    if (!startOnInteraction(e)) void effects.toggleSound();
  });
  window.addEventListener('winter-soundchange', ({ detail: enabled }) => {
    sound.setAttribute('aria-pressed', String(enabled));
    sound.title = enabled ? '暂停《铃儿响叮当》' : '播放《铃儿响叮当》';
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      if (tiltEnabled) stopTilt('系统已开启「减少动态效果」，体感已暂停');
      resetAction(); look(0, 0, 0);
    }
  });
})();
