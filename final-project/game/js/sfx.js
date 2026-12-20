/* sfx.js: звук без файлов. Маленький синтезатор на WebAudio: квадратная волна
   и шум, как в старых консолях. Работает через file://, лицензии не нужны.

   Звук включается после первого клика или клавиши (так требует браузер).
   Переключатель «Звук» в меню Esc, выбор сохраняется в localStorage.
   Звуки: печать текста, дверь, карточка в базе («штамп»), слух, кубики,
   успех и провал, поручение, праздник, оценка в зачетке, письмо. */
(function () {
  'use strict';
  const G = window.G;
  const KEY = 'itmo-dh-sound';
  let ac = null, master = null, noiseBuf = null;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* без localStorage звук просто включен */ }

  // Контекст создается только внутри жеста пользователя: без предупреждений в консоли
  function unlock() {
    if (!on) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.18;
        master.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, true));
  const ready = () => on && ac && ac.state === 'running';

  // Нота: частота, начало (с от сейчас), длительность, громкость, форма волны
  function tone(freq, at, dur, vol, type, slideTo) {
    if (!ready()) return;
    const t0 = ac.currentTime + (at || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.3, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(at, dur, vol, freq) {
    if (!ready()) return;
    const t0 = ac.currentTime + (at || 0);
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  const N = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, G5: 784, A5: 880, C6: 1047 };

  const SOUNDS = {
    type: () => tone(1400 + Math.random() * 300, 0, 0.025, 0.06, 'square'),
    click: () => tone(900, 0, 0.03, 0.12, 'square'),
    door: () => { noise(0, 0.12, 0.35, 400); tone(140, 0.02, 0.12, 0.2, 'triangle', 90); },
    stamp: () => { noise(0, 0.06, 0.5, 2200); tone(180, 0, 0.09, 0.35, 'square', 110); tone(N.E5, 0.1, 0.08, 0.12); tone(N.A5, 0.17, 0.12, 0.12); },
    rumor: () => { tone(N.A4, 0, 0.08, 0.14, 'triangle'); tone(N.F4, 0.09, 0.14, 0.14, 'triangle'); },
    dice: () => { for (let i = 0; i < 7; i++) noise(i * 0.075, 0.04, 0.35, 1800 + Math.random() * 1600); },
    die: () => { noise(0, 0.05, 0.4, 2600); tone(300, 0, 0.04, 0.15); },
    ok: () => { tone(N.C5, 0, 0.09, 0.18); tone(N.E5, 0.08, 0.09, 0.18); tone(N.G5, 0.16, 0.18, 0.18); },
    bad: () => { tone(N.E4, 0, 0.14, 0.2, 'square'); tone(N.C4 * 0.9, 0.14, 0.26, 0.2, 'square'); },
    quest: () => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.07, 0.12, 0.15)); },
    npc: () => { tone(N.G4, 0, 0.1, 0.15, 'triangle'); tone(N.D5, 0.1, 0.18, 0.15, 'triangle'); },
    build: () => { tone(N.D5, 0, 0.08, 0.13, 'triangle'); tone(N.A5, 0.08, 0.16, 0.13, 'triangle'); },
    send: () => tone(500, 0, 0.18, 0.12, 'triangle', 1600),
    laptop: () => { tone(N.C5, 0, 0.06, 0.1); tone(N.G5, 0.06, 0.1, 0.1); },
    // мотивы праздников: четыре ноты
    halloween: () => { [N.E4, N.G4, N.E4 * 1.06, N.B4 * 0.94].forEach((f, i) => tone(f, i * 0.18, 0.22, 0.16, 'triangle')); },
    newyear: () => { [N.E5, N.E5, N.E5, N.G5, N.C5, N.D5, N.E5].forEach((f, i) => tone(f, i * 0.13, 0.14, 0.13)); },
    gameday: () => { [N.C5, N.G4, N.C5, N.E5, N.G5].forEach((f, i) => tone(f, i * 0.09, 0.1, 0.14)); },
    grade: () => { noise(0, 0.07, 0.5, 2000); tone(160, 0, 0.12, 0.35, 'square', 100); [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, 0.18 + i * 0.09, 0.2, 0.14)); },
    fx: () => { noise(0, 0.07, 0.5, 2000); tone(160, 0, 0.12, 0.35, 'square', 100); tone(N.D4, 0.2, 0.3, 0.18); },
    academ: () => { tone(N.A4, 0, 0.2, 0.15, 'triangle', N.A4 / 2); }
  };

  const S = G.sfx = {
    enabled: () => on,
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* не сохранится, не страшно */ }
      if (on) { unlock(); S.play('click'); }
      return on;
    },
    play(name) { try { if (ready() && SOUNDS[name]) SOUNDS[name](); } catch (e) { /* звук не обязателен */ } }
  };

  /* ---------- Привязка к событиям игры ---------- */
  // печать текста: щелчок через каждые два знака
  let lastShown = 0, lastDlg = null;
  G.on('update', () => {
    const c = G.dialogue.current;
    if (!c || !c.typing || G.mode !== 'dialogue') { lastDlg = c; return; }
    if (c !== lastDlg) { lastDlg = c; lastShown = 0; }
    const n = Math.floor(c.shown);
    if (n < lastShown) lastShown = 0;
    if (n - lastShown >= 2) { lastShown = n; if (c.full[n] && c.full[n] !== ' ') S.play('type'); }
  });
  G.on('door', () => S.play('door'));
  G.on('card:add', () => { if (!G.loading) S.play('stamp'); });
  G.on('card:shelve', () => S.play('stamp'));
  G.on('rumor:hear', () => S.play('rumor'));
  G.on('rumor:check', e => S.play(e.truth ? 'ok' : 'rumor'));
  G.on('quest:done', () => S.play('quest'));
  G.on('quest:fail', () => S.play('bad'));
  G.on('npc:unlock', () => S.play('npc'));
  G.on('build', () => S.play('build'));
  G.on('compose:send', e => S.play(e.ok ? 'send' : 'bad'));
  G.on('laptop:open', e => { if (!e.app) S.play('laptop'); });
  G.on('dialogue:choice', () => S.play('click'));
  G.on('holiday', e => S.play(SOUNDS[e.id] ? e.id : 'quest'));
  G.on('finale:grade', e => S.play(e.grade === 'FX' ? 'fx' : 'grade'));
  G.on('finale:answer', e => S.play(e.verdict === 'right' ? 'ok' : e.verdict === 'half' ? 'click' : 'bad'));
  G.on('roll', r => {
    if (G.stats.speed === 0) return;
    S.play('dice');
    setTimeout(() => { S.play('die'); if (r.kind === '3d6') setTimeout(() => S.play(r.success ? 'ok' : 'bad'), 120); }, 650 * G.stats.speed);
  });
  G.on('dialogue:open', e => { if (e.ctx && e.ctx.object && e.ctx.object.icon === 'academ') S.play('academ'); });
})();
