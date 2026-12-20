/* events.js: кубик событий и праздники.

   Кубик событий: вечером у кровати бросается d6. Результат ищется в таблице
   events главы следующего дня (или в общей таблице ниже) и срабатывает утром.
     events: [{ d6: [1, 2], id, title, text, effect: эффект }]
   Праздник: легкая сцена в комнате после заданного времени, один раз.
     holidays: [{ id, title, room, from: '18:00', speaker, text: [страницы], reward: эффект }] */
(function () {
  'use strict';
  const G = window.G;
  const E = G.events = {};

  // Общая таблица: бытовой абсурд первокурсника
  E.DEFAULT = [
    { d6: [1], id: 'alarm', title: 'Будильник промолчал', text: 'Утро началось в 10:30. Будильник уверяет, что звонил.', effect: { time: 90 } },
    { d6: [2], id: 'chat300', title: 'Чат за ночь', text: 'Пока ты спал, в чате набралось триста сообщений. Двести девяносто из них «у меня тоже». Нервы −1.', effect: { stats: { HT: -1 } } },
    { d6: [3], id: 'quiet', title: 'Тихое утро', text: 'Ничего не случилось. Подозрительно, но приятно.' },
    { d6: [4], id: 'coffee-fixed', title: 'Кофемашину починили', text: 'В холле снова пахнет кофе. Нервы +1.', effect: { stats: { HT: 1 } } },
    { d6: [5], id: 'cat-door', title: 'Кот у двери', text: 'Корпус проспал ночь у твоей двери, будто так и надо. Нервы +1.', effect: { stats: { HT: 1 } } },
    { d6: [6], id: 'slept', title: 'Выспался', text: 'Восемь часов сна. Редкий артефакт. Выносливость +1.', effect: { stats: { ST: 1 } } }
  ];

  function table(day) {
    const ch = G.chapter(day);
    const own = (ch && ch.events) || [];
    return v => own.find(e => [].concat(e.d6).indexOf(v) >= 0) || E.DEFAULT.find(e => [].concat(e.d6).indexOf(v) >= 0);
  }

  E.rollForTomorrow = function (cb) {
    const s = G.state;
    G.stats.d6('Кубик событий на завтра', v => {
      const ev = Object.assign({ roll: v }, table(s.day + 1)(v));
      s.nextEvent = { id: ev.id, roll: v, day: s.day + 1 };
      G.emit('event:rolled', s.nextEvent);
      if (cb) cb(ev);
    });
  };
  // Закрыли итоги, не бросив кубик: тихое утро
  E.pickSilently = function () {
    G.state.nextEvent = { id: 'quiet', roll: 3, day: G.state.day + 1 };
  };

  // Утро: применить событие и вернуть текст для вступления
  E.morning = function () {
    const s = G.state, ne = s.nextEvent;
    s.nextEvent = null;
    if (!ne) return null;
    const ev = table(s.day)(ne.roll);
    if (!ev) return null;
    G.apply(ev.effect);
    G.log(ev.title, 'event');
    G.emit('event:morning', { id: ev.id, roll: ne.roll });
    return 'Кубик ночью выпал на ' + ne.roll + '. ' + ev.title + '. ' + G.text(ev.text);
  };

  /* ---------- Праздники ---------- */
  const HOLIDAY_ICON = { halloween: 'pumpkin', newyear: 'tree', gameday: 'game' };
  // entered: герой только что вошел в комнату. Если праздник здесь начнется позже,
  // предложить подождать (раз за вход), чтобы не ходить туда-обратно ради часов.
  E.checkHoliday = function (entered) {
    const s = G.state;
    if (G.mode !== 'play') return;
    const ch = G.chapter();
    if (!ch || !ch.holidays || !G.world.rt) return;
    const here = ch.holidays.filter(x => !s.flags['holiday:' + x.id] && x.room === G.world.rt.id && (!x.when || G.cond(x.when)));
    const h = here.find(x => s.time >= G.parseTime(x.from || '9:00'));
    if (!h) {
      // Предложение: за два часа до праздника или когда основные дела дня закончены.
      // Утром во флудилку ходят по делам, там не нужно каждый раз спрашивать про вечер.
      const busy = Object.keys(s.quests).some(id => {
        const q = s.quests[id], def = G.quests.def(id);
        return q.status === 'active' && def && !def.side && (q.day === s.day || def.carry);
      });
      const soon = entered && here.find(x => {
        const at = G.parseTime(x.from || '9:00');
        return s.time < at && (at - s.time <= 120 || !busy);
      });
      if (soon) {
        const at = G.parseTime(soon.from);
        G.dialogue.open({ speaker: 'narrator', nodes: { a: {
          text: soon.title + ' начнется здесь в ' + soon.from + '. Сейчас ' + G.fmtTime(s.time) + '.',
          choices: [
            { text: 'Подождать до ' + soon.from, do: () => G.time.set(at), end: true },
            { text: 'Зайду позже', end: true }
          ] } } }, { object: { label: soon.title } });
      }
      return;
    }
    G.setFlag('holiday:' + h.id);
    G.log(h.title, 'holiday');
    G.emit('holiday', { id: h.id });
    G.dialogue.open({ speaker: h.speaker || 'narrator', nodes: { a: { text: h.text, give: h.reward, end: true } } },
      { object: { label: h.title, icon: h.icon || HOLIDAY_ICON[h.id] || 'cal' } });
    // праздничный реквизит появляется в комнате сразу
    if (G.world.rt) G.world.rebuild();
  };

  /* ---------- Праздничный реквизит в комнатах ----------
     Праздник виден на экране, а не только в тексте: тыквы и паутина на dh-хэллоуин,
     гирлянда, мандарины и кот в колпаке на Новый год, стенды вместо парт на игродне. */
  G.defineSprite('hw-pumpkin', [
    '................', '................', '................', '.......kk.......', '.......kGk......', '....kkkkGkkk....',
    '...koooOkooOok..', '..kooOooooOoook.', '..kokkoooookkok.', '..kokykoookykok.', '..kooooookoooook', '..kookkkkkkkkook',
    '..kooykyyykyyook', '...kookkkkkkook.', '....kkOOOOOOkk..', '......kkkkkk....'
  ]);
  G.defineSprite('hw-web', [
    'k.....k.....k...', '.k....k....k....', '..k...k...k.....', '...kkkkkkk......', '....k.k.k.......', '..kkkkkkkkk.....',
    '.....kkk........', '.kkkkk.kkkkk....', '......k.........', '......k.........', '......k...kkk...', '..........kkk...',
    '.........k.k.k..', '................', '................', '................'
  ]);
  G.defineSprite('ny-mandarins', [
    '................', '................', '................', '................', '................', '................',
    '................', '.....g..........', '....kkk..g......', '...kooOk.kkk....', '..kooooOkooOk...', '..koooookoooOk..',
    '...kooOkkoooOk..', '....kkk..kkk....', '................', '................'
  ]);
  const { fill, outline, box } = G.art;
  // Гирлянда во всю стену: лампочки мигают через раз, как Wi-Fi
  G.definePainter('garland', function (ctx, o, x, y) {
    const W = o.w * 16, cols = ['r', 'y', 'g', 'b', 'l'];
    for (let i = 0; i < W; i += 2) fill(ctx, x + i, y + 3 + Math.round(Math.sin(i / 6) * 2), 2, 1, 'k');
    for (let i = 3, n = 0; i < W - 2; i += 6, n++) {
      const on = (Math.floor(G.t * 2.5) + n) % 2 === 0;
      const yy = y + 4 + Math.round(Math.sin(i / 6) * 2);
      fill(ctx, x + i, yy, 2, 3, on ? cols[n % cols.length] : 'K');
      if (on) { ctx.fillStyle = 'rgba(255,253,247,.6)'; ctx.fillRect(x + i, yy, 1, 1); }
    }
  });
  // Стенд игродня: экран на ножке и табличка с таймером
  G.definePainter('gd-stand', function (ctx, o, x, y) {
    box(ctx, x + 2, y - 10, 28, 16, 'K');
    fill(ctx, x + 4, y - 8, 24, 12, o.color || 'b');
    fill(ctx, x + 7, y - 5, 6, 4, 'y'); fill(ctx, x + 16, y - 4, 8, 2, 'P'); fill(ctx, x + 16, y - 1, 5, 1, 'P');
    fill(ctx, x + 15, y + 6, 2, 6, 'k');
    box(ctx, x + 8, y + 11, 16, 4, 'P');
    fill(ctx, x + 10, y + 12, 6, 2, 'r');
  });
  // Кот в праздничном: обычный кот плюс шапка (колпак или тыква)
  G.definePainter('cat-festive', function (ctx, o, x, y) {
    const set = G.render.chars.cat;
    const fr = set && set.down ? set.down[Math.floor(G.t * 0.7) % 2 ? 3 % set.down.length : 0] || set.down[0] : null;
    fill(ctx, x + 4, y + 14, 8, 2, 'rgba(31,26,51,.25)');
    if (fr) ctx.drawImage(fr, x, y);
    if (o.hat === 'ny') {
      fill(ctx, x + 5, y + 4, 6, 2, 'P'); fill(ctx, x + 6, y + 1, 4, 3, 'r'); fill(ctx, x + 7, y - 1, 2, 2, 'r'); fill(ctx, x + 8, y - 2, 2, 2, 'P');
    } else {
      fill(ctx, x + 4, y + 1, 8, 4, 'o'); outline(ctx, x + 4, y + 1, 8, 4, 'k'); fill(ctx, x + 7, y - 1, 2, 2, 'G'); fill(ctx, x + 6, y + 2, 1, 1, 'y'); fill(ctx, x + 9, y + 2, 1, 1, 'y');
    }
  });
  // Голубые лапки на полу холла: две цепочки, к офису и к библиотеке
  G.definePainter('paws', function (ctx, o, x, y) {
    (o.path || []).forEach((pt, i) => {
      const px = pt[0], py = pt[1] + (i % 2 ? 3 : 0);
      ctx.fillStyle = '#7f9df0';
      ctx.fillRect(px + 1, py + 2, 3, 2);
      ctx.fillRect(px, py, 1, 1); ctx.fillRect(px + 2, py - 1, 1, 1); ctx.fillRect(px + 4, py, 1, 1);
    });
  });

  const today = (day, flag) => G.state.day === day && !!G.state.flags[flag];
  G.on('room:build', rt => {
    const s = G.state;
    if (rt.id === 'hall') {
      // от западной двери мимо кофемашины к офису (восток, верх) и вниз к библиотеке
      const toOffice = [], toLib = [];
      for (let px = 24; px <= 300; px += 12) toOffice.push([px, px < 200 ? 104 : Math.max(56, 104 - (px - 200) * 0.6)]);
      for (let py = 112; py <= 160; py += 10) toLib.push([162, py]);
      rt.objects.push({ id: 'paws-office', kind: 'paws', x: 0, y: 0, w: 1, h: 1, layer: 'floor', solid: false, path: toOffice });
      rt.objects.push({ id: 'paws-lib', kind: 'paws', x: 0, y: 0, w: 1, h: 1, layer: 'floor', solid: false, path: toLib });
    }
    if (rt.id === 'cowork' && s.day === 2 && (s.flags['holiday:halloween'] || s.time >= 18 * 60)) {
      rt.objects.push({ id: 'hw-p1', kind: 'hw-pumpkin', x: 5, y: 2, solid: false });
      rt.objects.push({ id: 'hw-p2', kind: 'hw-pumpkin', x: 12, y: 3, dy: 2, solid: false, sortBias: 6 });
      rt.objects.push({ id: 'hw-p3', kind: 'hw-pumpkin', x: 9, y: 8, solid: false });
      rt.objects.push({ id: 'hw-web1', kind: 'hw-web', x: 1, y: 1, layer: 'wall' });
      rt.objects.push({ id: 'hw-web2', kind: 'hw-web', x: 17, y: 1, layer: 'wall' });
      rt.objects.push({ id: 'hw-garland', kind: 'garland', x: 1, y: 1, w: 18, h: 1, solid: false, sortBias: -40 });
      if (s.flags['holiday:halloween']) rt.objects.push({ id: 'hw-cat', kind: 'cat-festive', hat: 'pumpkin', x: 14, y: 3, solid: false, label: 'Корпус в костюме тыквы', interact: 'hw.cat' });
    }
    if (rt.id === 'cowork' && today(4, 'holiday:newyear')) {
      rt.objects.push({ id: 'ny-garland', kind: 'garland', x: 1, y: 1, w: 18, h: 1, solid: false, sortBias: -40 });
      rt.objects.push({ id: 'ny-mand1', kind: 'ny-mandarins', x: 11, y: 4, dx: 8, dy: 2, solid: false, sortBias: 20 });
      rt.objects.push({ id: 'ny-mand2', kind: 'ny-mandarins', x: 15, y: 7, dx: 6, dy: 2, solid: false, sortBias: 20 });
      rt.objects.push({ id: 'ny-cat', kind: 'cat-festive', hat: 'ny', x: 14, y: 3, solid: false, label: 'Корпус в колпаке', interact: 'ny.cat' });
    }
    if (rt.id === 'aud' && today(4, 'holiday:gameday')) {
      // вместо первого ряда парт стенды с играми
      rt.objects.forEach(o => { if (/^(sd|ch)-\d+-(5|6)$/.test(o.id)) o.hidden = true; });
      [[2, 'b'], [6, 'r'], [12, 'g'], [16, 'l']].forEach(([x, c], i) => rt.objects.push({ id: 'gd-stand' + i, kind: 'gd-stand', x, y: 5, w: 2, h: 1, color: c, box: [4, 8, 24, 8] }));
    }
  });
  G.defineAction('hw.cat', o => G.dialogue.say('cat', 'Костюм тыквы, шифр 398.3, фольклор. Выдается только в читальном зале.', { object: o }));
  G.defineAction('ny.cat', o => G.dialogue.say('cat', 'Колпак принят в фонд как головной убор особого хранения. Мандарины на абонемент не выдаются.', { object: o }));

  G.on('room:enter', () => setTimeout(() => E.checkHoliday(true), 450));
  G.on('mode', e => { if (e.to === 'play') setTimeout(() => E.checkHoliday(false), 0); });
  G.on('time:change', () => setTimeout(() => E.checkHoliday(false), 0));
})();
