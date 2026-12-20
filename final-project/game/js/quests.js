/* quests.js: поручения, шаги, журнал (J), дедлайны, диалоги по главам.

   Поручение описывается в главе (js/data/chapters/0N-xxx.js):
     { id, title, giver, summary,
       start: условие (по умолчанию поручение выдается утром дня главы),
       deadline: '15:30' (по умолчанию 23:59 дня главы),
       steps: [{ id, text, done: условие, hint, optional }],
       carry: true | N (не сгорает вечером: живет еще 1 или N дней),
       side: true (по желанию: просрочка без штрафа, в журнале с пометкой),
       reward: эффект, fail: эффект (по умолчанию Нервы −1, у side ничего) }
   Шаги проверяются после каждого события игры, порядок не обязателен:
   поручение выполнено, когда выполнены все обязательные шаги. */
(function () {
  'use strict';
  const G = window.G;
  const Q = G.quests = { index: {} };

  G.on('chapter:register', ch => {
    (ch.quests || []).forEach(q => { Q.index[q.id] = Object.assign({ chapter: ch.id, day: ch.day }, q); });
  });

  Q.def = id => Q.index[id];
  Q.state = id => G.state.quests[id];
  Q.deadline = function (def) {
    const t = def.deadline ? G.parseTime(def.deadline) : G.DAY_END;
    return isNaN(t) ? G.DAY_END : t;
  };

  Q.start = function (id) {
    const def = Q.def(id), s = G.state;
    if (!def) { console.warn('нет поручения ' + id); return false; }
    if (s.quests[id]) return false;
    s.quests[id] = { status: 'active', steps: {}, day: s.day, at: s.time };
    G.log('Новое поручение «' + def.title + '»', 'quest');
    G.emit('quest:start', { id });
    if (!G.loading && G.ui.toast) G.ui.toast('Новое поручение: «' + def.title + '»', 'quest');
    Q.evaluate();
    return true;
  };

  Q.complete = function (id, silent) {
    const def = Q.def(id), q = Q.state(id);
    if (!def || !q || q.status !== 'active') return false;
    (def.steps || []).forEach(st => { q.steps[st.id] = true; });
    q.status = 'done';
    q.doneAt = G.state.time;
    G.log('Поручение «' + def.title + '» выполнено', 'quest');
    if (!silent && G.ui.toast) G.ui.toast('Поручение выполнено: «' + def.title + '»', 'quest');
    G.apply(def.reward);
    G.emit('quest:done', { id });
    Q.evaluate();
    return true;
  };

  Q.fail = function (id, why) {
    const def = Q.def(id), q = Q.state(id);
    if (!def || !q || q.status !== 'active') return false;
    q.status = 'failed';
    q.why = why || 'срок прошел';
    G.log('Поручение «' + def.title + '» просрочено', 'quest');
    if (G.ui.toast) G.ui.toast((def.side ? 'Не успели, и ладно: «' : 'Просрочено: «') + def.title + '»', def.side ? 'step' : 'down');
    G.apply(def.fail || (def.side ? null : { stats: { HT: -1 } }));
    G.emit('quest:fail', { id, why: q.why });
    return true;
  };

  // Проверка всех условий. Вызывается после любого события, повторно не входит
  let busy = false, again = false;
  Q.evaluate = function () {
    if (busy) { again = true; return; }
    busy = true;
    let guard = 0;
    do {
      again = false;
      const s = G.state;
      // старт поручений текущей главы по условию
      Object.values(Q.index).forEach(def => {
        if (s.quests[def.id] || def.day !== s.day || def.start == null || def.start === 'day') return;
        if (G.cond(def.start)) Q.start(def.id);
      });
      // шаги и завершение
      Object.keys(s.quests).forEach(id => {
        const q = s.quests[id], def = Q.def(id);
        if (!def || q.status !== 'active') return;
        (def.steps || []).forEach(st => {
          if (!q.steps[st.id] && G.cond(st.done)) {
            q.steps[st.id] = true;
            G.emit('quest:step', { id, step: st.id });
            if (!G.loading && G.ui.toast) G.ui.toast('Шаг выполнен: ' + G.text(st.text), 'step');
          }
        });
        const left = (def.steps || []).filter(st => !st.optional && !q.steps[st.id]);
        if (!left.length) Q.complete(id);
      });
    } while (again && ++guard < 10);
    busy = false;
  };

  ['flag', 'seen', 'card:add', 'card:shelve', 'rumor:hear', 'rumor:check', 'room:enter', 'dialogue:node', 'dialogue:end',
    'compose:send', 'laptop:item', 'laptop:open', 'roll', 'npc:unlock', 'stats:change', 'day:change', 'game:load', 'time:change', 'finale:grade']
    .forEach(ev => G.on(ev, () => { if (G.mode !== 'title' || ev === 'game:load') Q.evaluate(); }));

  // Утро: выдать поручения главы без условия старта
  G.on('day:change', e => {
    const ch = G.chapter(e.day);
    if (!ch) return;
    (ch.quests || []).forEach(def => { if (def.start == null || def.start === 'day') Q.start(def.id); });
  });

  // Сроки внутри дня. Обработчик стоит после Q.evaluate на time:change:
  // шаг, который засчитался ровно к сроку, успевает закрыть поручение.
  // Пока письмо в пути (Q.hold), сроки ждут, см. laptop.js L.send.
  Q.hold = false;
  Q.checkDeadlines = function () {
    const s = G.state;
    if (Q.hold) return;
    Object.keys(s.quests).forEach(id => {
      const q = s.quests[id], def = Q.def(id);
      if (!def || q.status !== 'active' || !def.deadline) return;
      if (s.day > q.day || s.time > Q.deadline(def)) Q.fail(id, 'срок ' + G.fmtTime(Q.deadline(def)) + ' прошел');
    });
  };
  G.on('time:change', () => Q.checkDeadlines());

  // Вечер: все незакрытое за день сгорает. carry: true переносит поручение
  // на один следующий день, carry: N на N дней; потом сгорает и оно.
  Q.endOfDay = function () {
    const s = G.state;
    Object.keys(s.quests).forEach(id => {
      const q = s.quests[id], def = Q.def(id);
      if (!def || q.status !== 'active') return;
      const days = def.carry === true ? 1 : (+def.carry || 0);
      if (s.day - q.day >= days) Q.fail(id, days ? 'перенос закончился' : 'день закончился');
    });
  };

  Q.ofDay = day => Object.keys(G.state.quests).map(id => Object.assign({ id, def: Q.def(id) }, G.state.quests[id]))
    .filter(q => q.def && q.day === day);
  Q.active = () => Object.keys(G.state.quests).filter(id => G.state.quests[id].status === 'active');

  /* ---------- Диалоги по главам ----------
     В главе: talk: { manager: 'manager.sep' | (state, G) => id | null }.
     Если глава ничего не говорит про персонажа, звучит его вступительный диалог. */
  G.dialogue.resolvers.push((npc, s) => {
    const ch = G.chapter(s.day);
    const t = ch && ch.talk && ch.talk[npc.id];
    if (!t) return null;
    return typeof t === 'function' ? t(s, G) : t;
  });

  /* ---------- Журнал (J) ---------- */
  function stepsHtml(def, q) {
    let current = true;
    return '<ol class="steps">' + (def.steps || []).map(st => {
      const done = !!q.steps[st.id];
      const cur = !done && current && q.status === 'active';
      if (cur) current = false;
      return '<li class="' + (done ? 'done' : cur ? 'cur' : '') + (st.optional ? ' opt' : '') + '"><i class="box"></i><span>' + G.escape(G.text(st.text)) +
        (st.optional ? ' <em>по желанию</em>' : '') + '</span>' +
        (cur && st.hint ? '<small>' + G.escape(G.text(st.hint)) + '</small>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function giverName(def) {
    const n = def.giver && G.data.npcs[def.giver];
    return n ? n.name : (def.giver || '');
  }

  Q.journal = function () {
    const s = G.state;
    const all = Object.keys(s.quests).map(id => Object.assign({ id, def: Q.def(id) }, s.quests[id])).filter(q => q.def);
    const active = all.filter(q => q.status === 'active');
    const past = all.filter(q => q.status !== 'active').sort((a, b) => b.day - a.day);
    const dl = active.map(q => ({ q, t: Q.deadline(q.def) })).sort((a, b) => a.t - b.t);
    const ch = G.chapter();
    const hol = ch && ch.holidays ? ch.holidays.filter(h => !s.flags['holiday:' + h.id]) : [];
    const html =
      '<div class="journal">' +
      '<section class="j-main"><h3>Поручения</h3>' +
      (active.length ? active.map(q => '<article class="quest">' +
        '<header><b>' + G.escape(q.def.title) + '</b>' + (q.def.side ? '<em class="side">по желанию</em>' : '') + (giverName(q.def) ? '<span class="giver">' + G.escape(giverName(q.def)) + '</span>' : '') + '</header>' +
        (q.def.summary ? '<p class="muted">' + G.escape(G.text(q.def.summary)) + '</p>' : '') +
        stepsHtml(q.def, q) + '</article>').join('')
        : '<p class="muted">Активных поручений нет. Можно сходить за кофе, погладить кота или лечь спать.</p>') +
      (past.length ? '<h3>Закрыто</h3><ul class="j-past">' + past.map(q => '<li class="' + q.status + '"><i class="box"></i>' +
        G.escape(q.def.title) + ' <span>день ' + q.day + (q.status === 'failed' ? (q.def.side ? ', не сделано' : ', просрочено') : '') + '</span></li>').join('') + '</ul>' : '') +
      '</section>' +
      '<aside class="j-side"><h3>Дедлайны</h3>' +
      (dl.length ? '<ul class="deadlines">' + dl.map(d => '<li><span class="t">' + G.fmtTime(d.t) + '</span><span>' + G.escape(d.q.def.title) +
        '<small>' + G.escape(G.time.left(d.t)) + '</small></span></li>').join('') + '</ul>' : '<p class="muted small">Сегодня сроков нет.</p>') +
      '<p class="muted small">Все сроки по Москве. Сейчас ' + G.fmtTime(s.time) + ' МСК.</p>' +
      (hol.length ? '<h3>Сегодня</h3><ul class="deadlines">' + hol.map(h => '<li><span class="t">' + G.escape(h.from || '') + '</span><span>' + G.escape(h.title) +
        '<small>' + G.escape((G.data.rooms[h.room] || {}).name || '') + '</small></span></li>').join('') + '</ul>' : '') +
      '</aside></div>';
    G.ui.openPanel('Журнал · день ' + s.day, html, { kind: 'journal' });
  };
  G.ui.journal = () => Q.journal();
})();
