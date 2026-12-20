/* stats.js: характеристики по GURPS и броски кубиков.

   Выносливость (ST), Тайм-менеджмент (DX), Знания (IQ), Нервы (HT), старт 10.
   Проверка: 3d6 ≤ навык. Подходящая карточка +2, непроверенный слух −3.
   3–4 всегда успех, 17–18 всегда провал. Провал: Нервы −1.
   Потолок характеристик 15. Усталость семестра: в ноябре −1, в декабре −2.
   Нервы 0: академ, день начинается заново (см. time.js).

   Проверка в диалоге описывается у варианта ответа:
     { text: 'Успеть к началу', roll: { stat: 'DX', label: 'Успеть к началу пары',
       bonus: 'card:schedule-dh', malus: 'rumor:rumor-ics', mod: 0, ok: 'узел', fail: 'узел' } }
   bonus и malus: условие или массив условий (G.cond), каждое выполненное дает +2 или −3.
   Свой модификатор: { if: условие, v: −2, label: 'опоздание' }. */
(function () {
  'use strict';
  const G = window.G;

  const S = G.stats = {
    forced: [],        // заданные заранее значения кубиков (для тестов): [3, 4, 2, 6]
    speed: 1,          // 0: без анимации
    busy: false
  };

  const statName = id => (G.STATS.find(s => s.id === id) || { name: id }).name;
  const statShort = id => (G.STATS.find(s => s.id === id) || { short: id }).short;

  function die() {
    if (S.forced.length) return G.clamp(S.forced.shift() | 0, 1, 6);
    return 1 + Math.floor(Math.random() * 6);
  }

  // Итоговая цель проверки с разбором модификаторов
  S.target = function (spec) {
    const base = G.state.stats[spec.stat] != null ? G.state.stats[spec.stat] : 10;
    const parts = [{ label: statName(spec.stat), v: base }];
    // элемент: условие (+2 или −3) или объект { if: условие, v: число, label: 'опоздание' }
    const add = (c, v, fb) => {
      if (c && typeof c === 'object' && !Array.isArray(c)) { if (G.cond(c.if)) parts.push({ label: c.label || fb, v: c.v != null ? c.v : v }); }
      else if (G.cond(c)) parts.push({ label: bonusLabel(c, fb), v });
    };
    [].concat(spec.bonus || []).forEach(c => add(c, 2, 'карточка'));
    [].concat(spec.malus || []).forEach(c => add(c, -3, 'слух'));
    if (spec.mod) parts.push({ label: spec.modLabel || 'обстоятельства', v: spec.mod });
    if (G.state.stats.ST <= 5 && spec.stat !== 'ST') parts.push({ label: 'усталость', v: -1 });
    // к концу семестра броски тяжелее: ноябрь −1, декабрь −2 (рост характеристик не обнуляет риск)
    const month = { 3: -1, 4: -2 }[G.state.day];
    if (month) parts.push({ label: G.state.day === 3 ? 'ноябрь' : 'декабрь', v: month });
    return { value: parts.reduce((a, p) => a + p.v, 0), parts };
  };
  function bonusLabel(c, fallback) {
    if (typeof c !== 'string') return fallback;
    const m = c.match(/^(card|rumor|checked|unchecked):(.+)$/);
    if (!m) return fallback;
    const d = G.data.cards[m[2]] || G.data.rumors[m[2]];
    return d ? (m[1] === 'rumor' || m[1] === 'unchecked' ? 'слух «' + d.title + '»' : '«' + d.title + '»') : fallback;
  }
  // Короткая подпись к варианту ответа: «ТМ 12 · 3d6»
  S.describe = function (spec) {
    const t = S.target(spec);
    return statShort(spec.stat) + ' ' + t.value + ' · 3d6';
  };

  // Чистый бросок без анимации
  S.roll3d6 = function (spec) {
    const dice = [die(), die(), die()];
    const total = dice[0] + dice[1] + dice[2];
    const t = S.target(spec);
    const success = total <= 4 ? true : total >= 17 ? false : total <= t.value;
    return { kind: '3d6', stat: spec.stat, label: spec.label || '', dice, total, target: t.value, parts: t.parts, success, margin: t.value - total };
  };

  // Проверка с анимацией и последствиями. cb(result)
  S.check = function (spec, cb) {
    const res = S.roll3d6(spec);
    G.emit('roll', res);
    animate(res, () => {
      if (!res.success) {
        G.addStat('HT', -1);
        G.log('Провал проверки «' + res.label + '»: Нервы −1', 'roll');
      } else G.log('Успех проверки «' + res.label + '»', 'roll');
      if (cb) cb(res);
    });
    return res;
  };

  // Бросок d6 (события). cb(value)
  S.d6 = function (label, cb) {
    const v = die();
    const res = { kind: 'd6', label: label || 'Кубик событий', dice: [v], total: v };
    G.emit('roll', res);
    animate(res, () => cb && cb(v));
    return v;
  };

  /* ---------- Анимация ---------- */
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function face(v) {
    let h = '<span class="die">';
    for (let i = 0; i < 9; i++) h += '<i' + (PIPS[v].indexOf(i) >= 0 ? ' class="on"' : '') + '></i>';
    return h + '</span>';
  }
  let el = null;
  function animate(res, done) {
    if (!el || S.speed === 0) { done(); return; }
    const prev = G.mode;
    S.busy = true;
    G.setMode('roll');
    const k = S.speed;
    const is3 = res.kind === '3d6';
    el.innerHTML =
      '<div class="dice-card">' +
      '<div class="dice-label">' + G.escape(res.label) + '</div>' +
      (is3 ? '<div class="dice-target">' + (res.parts.length > 1
        ? res.parts.map(p => G.escape(p.label) + ' ' + (p.v > 0 && p !== res.parts[0] ? '+' : '') + p.v).join(' · ') + ' = <b>' + res.target + '</b>'
        : G.escape(res.parts[0].label) + ': цель <b>' + res.target + '</b>') + '</div>' : '') +
      '<div class="dice-row"></div>' +
      '<div class="dice-result"></div>' +
      '</div>';
    el.classList.remove('hidden');
    const row = el.querySelector('.dice-row'), out = el.querySelector('.dice-result');
    let t = 0, closed = false, settle = 0, auto = 0;
    const spin = setInterval(() => {
      t++;
      row.innerHTML = res.dice.map(() => face(1 + Math.floor(Math.random() * 6))).join('');
      row.classList.toggle('shake', t % 2 === 0);
    }, 70);
    // докатить сразу (клик, E, тестовый closeAll): кубики останавливаются, результат применяется
    const finish = () => {
      if (closed) return;
      closed = true;
      clearInterval(spin); clearTimeout(settle); clearTimeout(auto);
      el.classList.add('hidden');
      el.removeEventListener('click', finish);
      S.busy = false;
      S._finish = null;
      G.setMode(prev === 'roll' ? 'play' : prev);
      done();
    };
    S._finish = finish;
    S._settled = false;
    settle = setTimeout(() => {
      clearInterval(spin);
      row.classList.remove('shake');
      row.innerHTML = res.dice.map(face).join('');
      if (is3) {
        out.innerHTML = '<span class="sum">' + res.total + ' ≤ ' + res.target + '?</span> ' +
          (res.success ? '<b class="ok">Успех</b>' : '<b class="bad">Провал · Нервы −1</b>');
      } else out.innerHTML = '<span class="sum">Выпало ' + res.total + '</span>';
      el.addEventListener('click', finish);
      S._settled = true;
      auto = setTimeout(finish, 1100 * k);
    }, 650 * k);
  }
  // Ускорить: E или пробел закрывают результат
  G.on('update', () => {
    // E закрывает результат, но не прячет сам бросок: сначала кубики останавливаются
    if (G.mode === 'roll' && S._finish && S._settled && G.input.consume('act')) S._finish();
  });

  /* ---------- Всплывающие изменения характеристик ---------- */
  G.on('stats:change', e => {
    if (G.loading || !G.ui || !G.ui.toast) return;
    const d = e.to - e.from;
    if (!d) return;
    G.ui.toast(statName(e.id) + ' ' + (d > 0 ? '+' : '−') + Math.abs(d), d > 0 ? 'up' : 'down');
  });

  G.on('boot', () => {
    el = document.getElementById('dice');
  });
})();
