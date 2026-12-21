/* time.js: день 9:00–23:59 МСК, расход времени, пять глав-месяцев, дневной цикл.

   Сколько стоит действие (минуты):
     переход через дверь 5 · разговор с персонажем 10 · открыть приложение ноутбука 5
     поиск в сервисе 2 · отправить письмо или заявку 15 · кофе 5
   Выносливость 5 и ниже: все действия на треть дольше.
   В 23:59 день заканчивается сам: герой засыпает где стоял, Выносливость −1.

   Цикл дня: утро (событие кубика, вступление главы, автосейв) → поручения →
   вечером кровать в общежитии → итоги дня → бросок d6 на завтра → следующий день. */
(function () {
  'use strict';
  const G = window.G;
  const COST = { door: 5, talk: 10, app: 5, search: 2, send: 15, coffee: 5 };
  const EVENING = 18 * 60;

  const Tm = G.time = { COST, EVENING, overdue: false };
  const Dy = G.day = { snapshot: null, ending: false };

  /* ---------- Время ---------- */
  Tm.spend = function (min, why) {
    if (!min || G.state.finale && G.state.finale.active) return;
    const s = G.state;
    if (s.time >= G.DAY_END) return;
    const k = s.stats.ST <= 5 ? 4 / 3 : 1;
    const before = s.time;
    // в день сессии ночь не наступает: комиссия ждет, сколько бы ни гулял
    const cap = s.day >= 5 ? 23 * 60 : G.DAY_END;
    if (s.time >= cap) return;
    s.time = Math.min(cap, Math.round(s.time + min * k));
    G.emit('time:change', s.time);
    G.emit('time:spend', { from: before, to: s.time, why: why || '' });
    // полночь наступает после текущего действия: его реплика успеет показаться
    if (s.time >= G.DAY_END) { Tm.overdue = true; setTimeout(tryOverdue, 0); }
  };
  Tm.set = function (min) {
    G.state.time = G.clamp(min, G.DAY_START, G.DAY_END);
    G.emit('time:change', G.state.time);
  };
  Tm.isEvening = () => G.state.time >= EVENING;
  // «до 15:30», «осталось 1 ч 20 мин»
  Tm.left = function (deadline) {
    const d = deadline - G.state.time;
    if (d <= 0) return 'срок прошел';
    const h = Math.floor(d / 60), m = d % 60;
    return 'осталось ' + (h ? h + ' ч ' : '') + m + ' мин';
  };

  function tryOverdue() {
    if (!Tm.overdue || Dy.ending || G.mode !== 'play' || G.state.day >= 5) return;
    Tm.overdue = false;
    G.addStat('ST', -1);
    G.dialogue.say('narrator', 'На часах 23:59. {hero} засыпает прямо в одежде, не дойдя до кровати. Выносливость −1.', { object: { label: 'Полночь', icon: 'cal' } });
    const off = G.on('dialogue:end', () => { G.off('dialogue:end', off); Dy.end({ late: true }); });
  }
  G.on('mode', e => { if (e.to === 'play') setTimeout(tryOverdue, 0); });

  // Расход времени на обычные действия
  G.on('door', () => Tm.spend(COST.door, 'переход'));
  G.on('dialogue:end', e => { if (e.ctx && e.ctx.npc && G.mode !== 'title') Tm.spend(COST.talk, 'разговор'); });

  /* ---------- Начало дня ---------- */
  Dy.begin = function (n, opts) {
    opts = opts || {};
    const s = G.state;
    Dy.ending = false;
    Tm.overdue = false;
    academPending = false;
    s.day = n;
    s.time = G.DAY_START;
    // утро не начинается с нулевыми Нервами: такой день нельзя было бы ни сыграть, ни сохранить
    if (s.stats.HT <= 0) { G.loading = true; G.setStat('HT', 3); G.loading = false; }
    // событие кубика, выпавшее вечером
    const evText = G.events ? G.events.morning() : null;
    s.morning = { day: n, stats: Object.assign({}, s.stats), cards: s.cards.length, logFrom: s.log.length };
    if (!opts.fresh) G.world.teleport('dorm', 3, 4, 'down');
    G.emit('day:change', { day: n });
    G.emit('time:change', s.time);
    // снимок для академа и автосейв
    Dy.snapshot = JSON.stringify(s);
    if (G.save) G.save.write();
    if (opts.quiet) return;
    const ch = G.chapter(n);
    const pages = [];
    if (evText) pages.push(evText);
    const intro = ch && ch.intro ? [].concat(typeof ch.intro === 'function' ? ch.intro(s, G) : ch.intro) : ['День ' + n + '.'];
    intro.forEach(p => pages.push(p));
    G.dialogue.open({ speaker: 'narrator', nodes: { a: { text: pages, end: true } } },
      { object: { label: 'День ' + n + ' · ' + (G.CHAPTERS[n - 1] || ''), icon: 'cal' } });
  };

  // Новая игра: первый день без телепорта (герой уже в общежитии)
  G.on('game:start', () => Dy.begin(1, { fresh: true }));

  /* ---------- Сразу к месяцу (меню Esc) ----------
     Новая игра с утра дня n: карточки прошлых глав уже в базе, их основные
     поручения закрыты, жители заселены. Для проверяющего, у которого десять минут. */
  Dy.jump = function (n) {
    const hero = Object.assign({}, G.state.hero);
    G.state = G.newState(hero.name);
    G.state.hero = hero;               // бэкграунд и внешность переходят в новую игру
    G.emit('game:new', G.state);
    const s = G.state;
    G.loading = true;
    G.chapterList().filter(ch => ch.day < n).forEach(ch => {
      Object.keys(ch.cards || {}).forEach(id => { if (s.cards.indexOf(id) < 0) { s.cards.push(id); s.cardDay[id] = ch.day; } });
      (ch.quests || []).forEach(q => { if (!q.side) s.quests[q.id] = { status: 'done', steps: {}, day: ch.day, at: G.DAY_START }; });
    });
    if (G.unlocks) {
      G.unlocks.BUILD.forEach(b => { if (s.cards.length >= b.n) s.flags['build:' + b.id] = true; });
      Object.keys(G.unlocks.rules).forEach(id => { const r = G.unlocks.rules[id]; if ((r.day || 1) < n && id !== 'cat-home') s.unlocked[id] = r.day || 1; });
    }
    s.flags.jumped = n;
    G.loading = false;
    const start = G.data.rooms[G.START_ROOM || 'dorm'];
    G.world.enter(start.id, start.spawn[0], start.spawn[1], 'down', { silent: true });
    G.setMode('play');
    G.emit('game:load', s);
    Dy.begin(n, { fresh: true });
    G.ui.renderHUD();
  };

  /* ---------- Конец дня ---------- */
  Dy.end = function (opts) {
    opts = opts || {};
    if (Dy.ending) return;
    Dy.ending = true;
    const s = G.state;
    G.dialogue.close();
    if (G.quests) G.quests.endOfDay();
    G.emit('day:end', { day: s.day, late: !!opts.late });
    // вечерние просрочки добили Нервы: академ этого же дня, итогов нет
    if (s.stats.HT <= 0 && !(s.finale && s.finale.active)) {
      Dy.ending = false;
      academPending = false;
      Dy.academ();
      return;
    }
    openSummary();
  };

  function deltaHtml() {
    const s = G.state, m = s.morning || { stats: s.stats };
    return G.STATS.map(st => {
      const d = s.stats[st.id] - (m.stats[st.id] || 0);
      const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
      return '<div class="sum-stat ' + cls + '" style="--c:' + st.color + '"><span>' + st.name + '</span><b>' + s.stats[st.id] +
        '</b><i>' + (d > 0 ? '+' + d : d < 0 ? '−' + Math.abs(d) : '±0') + '</i></div>';
    }).join('');
  }

  // Ретро дня: что узнали. Каждая новая карточка с самим фактом и источником, каждый проверенный слух с вердиктом
  function retroHtml(cards, checked) {
    const rumors = checked.map(id => G.data.rumors[id]).filter(Boolean);
    const head = '<h3>Ретро: что узнали сегодня</h3>';
    if (!cards.length && !rumors.length) {
      return '<section class="retro">' + head + '<p class="muted">Новых фактов сегодня нет. Завтра начни с доски объявлений и чата: там появляется свежее.</p></section>';
    }
    const items = cards.map(c => '<article class="retro-item">' +
        '<b>' + G.escape(c.title) + '</b><p>' + G.escape(G.text(c.text)) + '</p>' +
        (c.source ? '<small>Источник: ' + G.escape(c.source) + '</small>' : '') + '</article>')
      .concat(rumors.map(r => '<article class="retro-item rumor">' +
        '<b>Слух «' + G.escape(r.title) + '»: ' + (r.truth ? 'подтвердился' : 'не подтвердился') + '</b>' +
        '<p>' + G.escape(G.text(r.verdict || '')) + '</p></article>'));
    const count = [cards.length ? 'карточек: ' + cards.length : '', rumors.length ? 'проверено слухов: ' + rumors.length : ''].filter(Boolean).join(', ');
    return '<section class="retro">' + head + '<p class="muted small">Новых ' + count + '. Все это лежит в базе знаний (K) и попадет в шпаргалку.</p>' +
      '<div class="retro-list">' + items.join('') + '</div></section>';
  }

  function openSummary() {
    const s = G.state, day = s.day;
    const qs = G.quests ? G.quests.ofDay(day) : [];
    const done = qs.filter(q => q.status === 'done'), failed = qs.filter(q => q.status === 'failed');
    const newCards = s.cards.filter(id => s.cardDay[id] === day).map(id => G.data.cards[id]).filter(Boolean);
    const checked = Object.keys(s.rumors).filter(id => s.rumors[id] === 'checked' && s.flags['checkedDay:' + id] === day);
    const log = s.log.slice((s.morning && s.morning.logFrom) || 0).filter(l => l.kind === 'event' || l.kind === 'holiday' || l.kind === 'npc');
    const last = day >= 5;
    const wrap = document.createElement('div');
    wrap.className = 'summary';
    wrap.innerHTML =
      '<div class="sum-head"><span class="sum-day">День ' + day + '</span><span class="sum-ch">' + G.escape(G.CHAPTERS[day - 1] || '') + '</span>' +
      '<span class="sum-time">' + G.fmtTime(s.time) + ' МСК</span></div>' +
      retroHtml(newCards, checked) +
      '<div class="sum-grid">' +
      '<section><h3>Поручения</h3>' +
      (qs.length ? '<ul class="sum-list">' + done.map(q => '<li class="ok">' + G.escape(q.def.title) + '</li>').join('') +
        failed.map(q => '<li class="bad">' + G.escape(q.def.title) + ' <span>' + (q.def.side ? 'не сделано, без штрафа' : 'просрочено') + '</span></li>').join('') + '</ul>' : '<p class="muted">Поручений сегодня не было.</p>') +
      (log.length ? '<h3>Что еще было</h3><ul class="sum-list">' + log.map(l => '<li>' + G.escape(l.text) + '</li>').join('') + '</ul>' : '') +
      '</section>' +
      '<section><h3>Характеристики</h3><div class="sum-stats">' + deltaHtml() + '</div>' +
      '<div class="sum-dice"><h3>Кубик событий</h3><p class="muted small" data-ev>' +
      (last ? 'Семестр закончен, кубик отдыхает.' : 'Бросок d6 решит, что случится завтра утром.') + '</p>' +
      (last ? '' : '<button type="button" class="btn" data-a="roll">Бросить d6</button>') + '</div>' +
      '</section></div>' +
      '<div class="sum-foot"><button type="button" class="btn primary" data-a="sleep"' + (last ? '' : ' disabled') + '>' +
      (last ? 'К шпаргалке' : 'Спать (автосейв)') + '</button></div>';
    wrap.addEventListener('click', e => {
      const a = e.target.closest('[data-a]');
      if (!a || a.disabled) return;
      if (a.dataset.a === 'roll') {
        a.disabled = true;
        G.events.rollForTomorrow(ev => {
          wrap.querySelector('[data-ev]').innerHTML = '<b>' + ev.roll + ': ' + G.escape(ev.title) + '.</b> ' + G.escape(G.text(ev.text));
          a.classList.add('hidden');
          wrap.querySelector('[data-a="sleep"]').disabled = false;
        });
      }
      if (a.dataset.a === 'sleep') {
        Dy.ending = false;          // onClose ниже не должен начинать день второй раз
        G.ui.closePanel();
        if (last) { if (G.finale) G.finale.showCheatsheet(); return; }
        Dy.begin(day + 1);
      }
    });
    G.ui.openPanel('Итоги дня', wrap, { kind: 'summary', onClose: () => {
      // закрыли крестиком: день все равно заканчивается
      if (Dy.ending && G.state.day === day && !last) {
        if (!G.state.nextEvent) G.events.pickSilently();
        Dy.begin(day + 1);
      } else if (last) Dy.ending = false;
    } });
  }

  /* ---------- Кровать ---------- */
  G.defineAction('bed', (o, s) => {
    if (s.day >= 5 && !(s.finale && s.finale.done)) {
      return G.dialogue.say('narrator', 'Сессия сама себя не сдаст. Комиссия ждет в аудитории 4208.', { object: o });
    }
    if (s.day >= 5) {
      return G.dialogue.open({ nodes: { a: { text: 'Семестр позади. Можно спать до обеда.', choices: [
        { text: 'Открыть шпаргалку', do: () => { G.dialogue.close(); G.finale.showCheatsheet(); }, end: true },
        { text: 'Еще погулять', end: true }] } } }, { object: o });
    }
    const early = !Tm.isEvening();
    G.dialogue.open({ speaker: 'narrator', nodes: { a: {
      text: early
        ? 'Сейчас ' + G.fmtTime(s.time) + '. До вечера далеко. Если лечь сейчас, день закончится, а незакрытые поручения сгорят.'
        : 'Вечер, ' + G.fmtTime(s.time) + '. Подвести итоги дня и лечь спать?',
      choices: [
        { text: early ? 'Все равно лечь' : 'Лечь спать', do: () => { G.dialogue.close(); Dy.end(); }, end: true },
        { text: 'Еще не все', end: true }
      ] } } }, { object: o });
  });

  /* ---------- Академ ---------- */
  Dy.academ = function () {
    if (!Dy.snapshot) return;
    const keep = Dy.snapshot;
    G.dialogue.say('narrator', ['Нервы на нуле. {hero} уходит в академ ровно на один день.',
      'Деканат разрешает начать этот день заново. Все, что было сделано с утра, придется повторить. Нервы восстановлены до 3.'], { object: { label: 'Академ', icon: 'academ' } });
    const off = G.on('dialogue:end', () => {
      G.off('dialogue:end', off);
      const st = JSON.parse(keep);
      st.flags['academ:' + st.day] = (st.flags['academ:' + st.day] || 0) + 1;
      // академ дает отдышаться: день начинается заново хотя бы с Нервами 3
      st.stats.HT = Math.max(st.stats.HT, 3);
      G.loading = true;
      G.state = st;
      G.loading = false;
      G.world.teleport('dorm', 3, 4, 'down');
      G.emit('game:load', G.state);
      G.emit('time:change', G.state.time);
      G.loading = true;
      G.emit('stats:change', { id: 'HT', from: 0, to: G.state.stats.HT });
      G.loading = false;
      G.ui.renderHUD();
    });
  };
  let academPending = false;
  const academNow = () => G.state.stats.HT <= 0 && !Dy.ending && !(G.state.finale && G.state.finale.active);
  G.on('stats:change', e => {
    if (G.loading || e.id !== 'HT' || e.to > 0) return;
    if (G.state.finale && G.state.finale.active) return;
    if (Dy.ending) return;          // вечер: академ решает Dy.end
    academPending = true;
    if (G.mode === 'play') setTimeout(() => { if (academPending && G.mode === 'play' && academNow()) { academPending = false; Dy.academ(); } }, 0);
  });
  G.on('mode', e => {
    if (e.to === 'play' && academPending) {
      academPending = false;
      setTimeout(() => { if (G.mode === 'play' && academNow()) Dy.academ(); }, 0);
    }
  });
  // новая игра и загрузка начинаются с чистого листа
  ['game:new', 'game:load'].forEach(ev => G.on(ev, () => { Dy.ending = false; Tm.overdue = false; academPending = false; }));

  /* ---------- Вечер: свет гаснет ---------- */
  G.on('draw:overlay', ctx => {
    if (G.mode === 'title') return;
    const t = G.state.time;
    if (t < 19 * 60) return;
    const a = Math.min(0.32, (t - 19 * 60) / (4 * 60) * 0.32);
    ctx.fillStyle = 'rgba(31,26,70,' + a.toFixed(3) + ')';
    ctx.fillRect(0, 0, G.W, G.H);
  });
})();
