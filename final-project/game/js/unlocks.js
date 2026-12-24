/* unlocks.js: заселение персонажей и обустройство комнаты героя (как в Terraria).

   Заселение: в главе residents: { knowitall: 'app:chat' } или
   { knowitall: { when: 'app:chat', text: 'Во флудилке появился Всезнайка.' } }.
   Персонаж с правилом заселения появляется в мире, когда условие выполнено,
   и дальше живет там всегда. Персонажи без правила живут с первого дня.
   Правило главы проверяется с дня этой главы: правило ноября «time:13:30»
   не заселит персонажа в сентябре. Раньше можно разрешить полем day:
   { when: 'flag:sep.ticket', day: 1 }.

   Обустройство: каждая карточка добавляет книгу на свою полку в общежитии.
   На порогах 4, 10, 18, 28 карточек в комнате героя появляются предметы
   (за семестр можно собрать около сорока карточек).
   Карточки, сданные коту, ставятся на полки фонда в библиотеке. */
(function () {
  'use strict';
  const G = window.G;
  const U = G.unlocks = { rules: {} };

  // Пороги обустройства
  U.BUILD = [
    { n: 4, id: 'lamp', name: 'лампа у стола', obj: { id: 'b-lamp', kind: 'floorlamp', x: 11, y: 2, w: 1, h: 2, box: [4, 22, 8, 8] } },
    { n: 10, id: 'plant', name: 'растение', obj: { id: 'b-plant', kind: 'plant', x: 1, y: 8 } },
    { n: 18, id: 'catbed', name: 'лежанка для кота', obj: { id: 'b-catbed', kind: 'catbed', x: 4, y: 8, solid: false, layer: 'floor' } },
    { n: 28, id: 'deadlines', name: 'доска с дедлайнами', obj: { id: 'b-deadlines', kind: 'board', x: 16, y: 1, w: 2, layer: 'wall', label: 'Доска с дедлайнами', interact: 'deadline-board' } }
  ];

  // Кот, который приходит в гости, когда появилась лежанка
  G.defineNPC({ id: 'cat-home', name: 'Кот Корпус', room: 'dorm', x: 4, y: 8, dir: 'down', sprite: 'cat', portrait: 'cat', idleAnim: 0.5, talk: 'cat.home' });
  G.defineDialogue('cat.home', {
    speaker: 'cat',
    nodes: { a: { text: ['Выездной филиал фонда. Лежанка принята на баланс.', 'Шифр этой полки: «Комната первокурсника, раздел уюта».'], end: true } }
  });
  G.defineAction('deadline-board', () => G.ui.journal());

  /* ---------- Заселение ---------- */
  function collect() {
    U.rules = { 'cat-home': { when: 'flag:build:catbed', day: 1, text: 'Корпус завел у тебя выездной филиал фонда.' } };
    G.chapterList().forEach(ch => Object.keys(ch.residents || {}).forEach(id => {
      const r = ch.residents[id];
      if (U.rules[id]) return;
      U.rules[id] = typeof r === 'object' && !Array.isArray(r) && typeof r !== 'function'
        ? Object.assign({ chapter: ch.id, day: ch.day }, r) : { when: r, chapter: ch.id, day: ch.day };
    }));
    Object.keys(U.rules).forEach(id => {
      const def = G.data.npcs[id];
      if (!def) { console.warn('заселение: нет персонажа ' + id); return; }
      const own = def.present;
      def.present = s => !!s.unlocked[id] && (typeof own !== 'function' || own(s, G));
    });
  }
  G.on('ready', collect);

  U.unlock = function (id, silent) {
    const s = G.state, def = G.data.npcs[id];
    if (!def || s.unlocked[id]) return false;
    s.unlocked[id] = s.day;
    G.world.refreshPresence();
    const rule = U.rules[id] || {};
    const room = G.data.rooms[def.room];
    G.log((rule.text ? G.text(rule.text) : def.name + ' теперь живет здесь: ' + G.roomName(room)), 'npc');
    if (!silent && G.ui.toast) G.ui.toast('Новый житель: ' + def.name + (room ? ' · ' + G.roomName(room) : ''), 'npc');
    G.emit('npc:unlock', { id });
    return true;
  };
  U.check = function () {
    if (G.mode === 'title') return;
    Object.keys(U.rules).forEach(id => {
      const r = U.rules[id];
      if (!G.state.unlocked[id] && G.state.day >= (r.day || 1) && G.cond(r.when)) U.unlock(id);
    });
  };
  ['flag', 'seen', 'card:add', 'rumor:hear', 'rumor:check', 'quest:done', 'quest:start', 'day:change', 'room:enter', 'compose:send', 'laptop:open', 'time:change']
    .forEach(ev => G.on(ev, U.check));
  G.on('game:load', () => { G.world.refreshPresence(); U.check(); });

  /* ---------- Обустройство ---------- */
  G.on('card:add', () => {
    const n = G.state.cards.length;
    U.BUILD.forEach(b => {
      if (n >= b.n && !G.state.flags['build:' + b.id]) {
        G.setFlag('build:' + b.id);
        G.log('В комнате героя теперь есть ' + b.name, 'build');
        if (G.ui.toast) G.ui.toast('В комнате героя: ' + b.name, 'build');
        G.emit('build', { id: b.id });
      }
    });
    if (G.world.rt && (G.world.rt.id === 'dorm' || G.world.rt.id === 'library')) G.world.rebuild();
  });
  G.on('card:shelve', () => { if (G.world.rt && G.world.rt.id === 'library') G.world.rebuild(); });

  G.on('room:build', rt => {
    const s = G.state;
    if (rt.id === 'dorm') {
      const shelf = rt.objects.find(o => o.id === 'hero-shelf');
      if (shelf) shelf.books = 2 + s.cards.length;
      U.BUILD.forEach(b => { if (s.flags['build:' + b.id]) rt.objects.push(Object.assign({}, b.obj)); });
    }
    if (rt.id === 'library') {
      // две книги на каждую карточку в фонде, по порядку на три полки
      let left = Object.keys(s.shelved).length * 2;
      ['kb1', 'kb2', 'kb3'].forEach(id => {
        const o = rt.objects.find(x => x.id === id);
        if (!o) return;
        o.books = Math.min(left, 24);
        left -= o.books;
      });
    }
  });
})();
