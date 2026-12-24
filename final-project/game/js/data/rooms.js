/* data/rooms.js: шесть комнат кампуса.

   Комната: 20×11 тайлов (16 px). Ряд 0 и 10: верх стены, ряд 1: лицевая сторона
   стены (на ней висят доски и окна), ряды 2–9: пол, столбцы 0 и 19: боковые стены.
   Свою карту можно задать полем map (массив строк: '#' стена, '=' лицо стены, '.' пол).

   Поля комнаты:
     id, name, subtitle         название в HUD и на плашке при входе
     note, noteDays             приписка к названию только в эти дни (G.roomName)
     floor: wood|tile|carpet|parquet,  wall: plain|stripes|panel|brick
     palette: { f, F, f2 пол; a, A, A2 стена; t верх стены; base плинтус; mat коврик }
     spawn: [x, y]              где появляется герой в начале игры
     doors: [{ x, y, to, tx, ty, dir }]   дверь в стене → комната to, тайл (tx, ty)
     objects: [{ id, kind, x, y, w, h, layer, label, interact, ...параметры рисования }]
       kind: вид объекта (desk, bed, shelf, board, whiteboard, window, poster, clock,
             coffee, cooler, plant, plant-big, chair, sofa, bench, beanbag, cabinet,
             roundtable, rug, catbed, floorlamp, ...)
       layer: 'wall' висит на стене, 'floor' лежит на полу (ковер), без layer: стоит
       interact: id действия (G.defineAction) или диалога (G.defineDialogue)
       solid: false, чтобы сквозь объект можно было пройти; box: [dx, dy, w, h] в px */
(function () {
  'use strict';
  const G = window.G;
  G.START_ROOM = 'dorm';
  G.TITLE_ROOM = 'hall';

  /* ---------------- Общежитие ---------------- */
  G.defineRoom({
    id: 'dorm', name: 'Общежитие', subtitle: 'комната героя',
    note: '(хотя бы в игре!)', noteDays: [1],   // приписка только в сентябре
    floor: 'wood', wall: 'stripes',
    palette: { f: '#d8a878', F: '#b98a5c', a: '#f6f0e1', A: '#e3d6bd', t: '#4a4560', base: 'W', mat: '#8b6fd6' },
    spawn: [10, 4],
    doors: [{ x: 19, y: 6, to: 'hall', tx: 1, ty: 6, dir: 'right' }],
    objects: [
      { id: 'dorm-window', kind: 'window', x: 3, y: 1, w: 2, layer: 'wall' },
      { id: 'bed', kind: 'bed', x: 2, y: 2, w: 1, h: 2, color: 'b', label: 'Кровать', interact: 'bed' },
      { id: 'hero-shelf', kind: 'shelf', x: 5, y: 1, w: 2, h: 2, books: 4, seed: 3, label: 'Своя полка', interact: 'hero-shelf' },
      { id: 'desk', kind: 'desk', x: 8, y: 2, w: 2, h: 1, label: 'Ноутбук', interact: 'laptop',
        items: [{ s: 'laptop', dx: 2, dy: -4 }, { s: 'mug', dx: 20, dy: 2 }, { s: 'sticky', dx: 26, dy: 0 }], promptAt: [137, 30] },
      { id: 'desk-chair', kind: 'chair', x: 8, y: 3, back: 'down', color: 'l' },
      { id: 'dorm-poster', kind: 'poster', x: 11, y: 1, color: 'l', layer: 'wall' },
      { id: 'dorm-clock', kind: 'clock', x: 12, y: 1, layer: 'wall' },
      { id: 'dorm-window2', kind: 'window', x: 14, y: 1, w: 2, layer: 'wall' },
      { id: 'dorm-plant', kind: 'plant-big', x: 17, y: 2 },
      { id: 'dorm-rug', kind: 'rug', x: 7, y: 5, w: 5, h: 3, color: 'L', color2: 'l', layer: 'floor' },
      { id: 'dorm-wardrobe', kind: 'wardrobe', x: 16, y: 6, w: 2, h: 3, box: [0, 30, 32, 18] },
      { id: 'dorm-beanbag', kind: 'beanbag', x: 13, y: 6 }
    ]
  });

  /* ---------------- Холл ---------------- */
  G.defineRoom({
    id: 'hall', name: 'Холл', subtitle: 'доска объявлений и кофе',
    floor: 'tile', wall: 'panel',
    palette: { f: '#f6f0e1', f2: '#eae3d2', F: '#cfc3a8', a: '#ffe2a8', A: '#e0a640', A2: '#f7c96b', t: '#4a4560', mat: '#b8402f' },
    spawn: [10, 6],
    doors: [
      { x: 10, y: 1, to: 'aud', tx: 10, ty: 9, dir: 'up' },
      { x: 0, y: 6, to: 'dorm', tx: 18, ty: 6, dir: 'left' },
      { x: 19, y: 3, to: 'office', tx: 1, ty: 6, dir: 'right' },
      { x: 19, y: 7, to: 'cowork', tx: 1, ty: 6, dir: 'right' },
      { x: 10, y: 10, to: 'library', tx: 10, ty: 2, dir: 'down' }
    ],
    objects: [
      { id: 'board', kind: 'board', x: 2, y: 1, w: 3, layer: 'wall', label: 'Доска объявлений', interact: 'board' },
      { id: 'hall-window', kind: 'window', x: 6, y: 1, w: 2, layer: 'wall' },
      { id: 'hall-sign', kind: 'poster', x: 12, y: 1, color: 'b', layer: 'wall' },
      { id: 'hall-clock', kind: 'clock', x: 13, y: 1, layer: 'wall' },
      { id: 'coffee', kind: 'coffee', x: 15, y: 1, w: 1, h: 2, label: 'Кофемашина', interact: 'coffee' },
      { id: 'cooler', kind: 'cooler', x: 16, y: 1, w: 1, h: 2 },
      { id: 'hall-plant', kind: 'plant-big', x: 1, y: 2 },
      { id: 'hall-plant2', kind: 'plant-big', x: 18, y: 9 },
      { id: 'hall-rug', kind: 'rug', x: 7, y: 4, w: 6, h: 4, color: 'Y', color2: 'y', layer: 'floor' },
      { id: 'bench1', kind: 'bench', x: 2, y: 8, w: 3 },
      { id: 'bench2', kind: 'bench', x: 14, y: 8, w: 3 }
    ]
  });

  /* ---------------- Аудитория 4208 ---------------- */
  const deskRow = (y, items) => [2, 6, 12, 16].map((x, i) => ({
    id: 'sd-' + x + '-' + y, kind: 'desk', x, y, w: 2, h: 1, color: '#e6c49a', edge: 'w', face: 'W', noGrain: true,
    items: items[i] || []
  }));
  const chairRow = y => [2, 3, 6, 7, 12, 13, 16, 17].map(x => ({ id: 'ch-' + x + '-' + y, kind: 'chair', x, y, back: 'down', color: 'b' }));
  G.defineRoom({
    id: 'aud', name: 'Аудитория 4208', subtitle: 'пары и преподаватели',
    floor: 'carpet', wall: 'plain',
    palette: { f: '#cfe0ff', F: '#a9c1f0', a: '#fffdf7', A: '#cfe0ff', t: '#4a4560', mat: '#2f5bd3' },
    spawn: [10, 8],
    doors: [{ x: 10, y: 10, to: 'hall', tx: 10, ty: 2, dir: 'down' }],
    objects: [
      { id: 'aud-window', kind: 'window', x: 2, y: 1, w: 2, layer: 'wall' },
      { id: 'whiteboard', kind: 'whiteboard', x: 6, y: 1, w: 5, layer: 'wall', text: 'graph', label: 'Доска', interact: 'whiteboard' },
      { id: 'aud-clock', kind: 'clock', x: 12, y: 1, layer: 'wall' },
      { id: 'aud-window2', kind: 'window', x: 15, y: 1, w: 2, layer: 'wall' },
      { id: 'teacher-desk', kind: 'desk', x: 7, y: 3, w: 3, h: 1, items: [{ s: 'papers', dx: 4, dy: 1 }, { s: 'books', dx: 18, dy: 0 }, { s: 'laptop', dx: 30, dy: -4 }] },
      { id: 'aud-plant', kind: 'plant', x: 18, y: 2 }
    ].concat(
      deskRow(5, [[{ s: 'laptop', dx: 1, dy: -2 }], [{ s: 'papers', dx: 18, dy: 1 }], [{ s: 'laptop', dx: 17, dy: -2 }], []]),
      chairRow(6),
      deskRow(7, [[], [{ s: 'laptop', dx: 1, dy: -2 }, { s: 'mug', dx: 22, dy: 2 }], [{ s: 'books', dx: 2, dy: 0 }], [{ s: 'laptop', dx: 1, dy: -2 }]]),
      chairRow(8)
    )
  });

  /* ---------------- Офис программы ---------------- */
  G.defineRoom({
    id: 'office', name: 'Офис программы', subtitle: 'менеджер и силлабусы',
    floor: 'parquet', wall: 'stripes',
    palette: { f: '#ecdfc6', F: '#d8c5a3', a: '#e3d9ff', A: '#c7b6f2', t: '#4a4560', base: 'i', mat: '#6a50b5' },
    spawn: [6, 6],
    doors: [{ x: 0, y: 6, to: 'hall', tx: 18, ty: 3, dir: 'left' }],
    objects: [
      { id: 'cab1', kind: 'cabinet', x: 2, y: 1, w: 1, h: 2, label: ['l', 'P', 'y'] },
      { id: 'cab2', kind: 'cabinet', x: 3, y: 1, w: 1, h: 2, label: ['b', 'P', 'g'] },
      { id: 'office-window', kind: 'window', x: 5, y: 1, w: 2, layer: 'wall' },
      { id: 'schedule', kind: 'board', x: 9, y: 1, w: 2, layer: 'wall', label: 'Распечатка расписания', interact: 'schedule-print' },
      { id: 'syllabi', kind: 'shelf', x: 13, y: 1, w: 2, h: 2, seed: 11, palette: ['l', 'L', 'P', 'i', 'P', 'L'], label: 'Силлабусы', interact: 'syllabi' },
      { id: 'office-poster', kind: 'poster', x: 16, y: 1, color: 'g', layer: 'wall' },
      { id: 'office-plant', kind: 'plant-big', x: 18, y: 2 },
      { id: 'manager-desk', kind: 'desk', x: 7, y: 4, w: 3, h: 1, items: [{ s: 'monitor', dx: 15, dy: -4 }, { s: 'papers', dx: 3, dy: 1 }, { s: 'papers', dx: 6, dy: 3 }, { s: 'mug', dx: 34, dy: 3 }] },
      { id: 'manager-chair', kind: 'chair', x: 8, y: 3, color: 'g', sortBias: -6 },
      { id: 'visitor1', kind: 'chair', x: 7, y: 6, back: 'down', color: 'l' },
      { id: 'visitor2', kind: 'chair', x: 9, y: 6, back: 'down', color: 'l' },
      { id: 'office-rug', kind: 'rug', x: 12, y: 5, w: 5, h: 4, color: 'L', color2: 'l', layer: 'floor' },
      { id: 'office-plant2', kind: 'plant', x: 18, y: 9 },
      { id: 'queue-bench', kind: 'bench', x: 2, y: 9, w: 3, label: 'Скамейка ожидания', interact: 'queue-bench' },
      { id: 'brochures', kind: 'desk', x: 13, y: 6, w: 3, h: 1, color: '#e6c49a', noGrain: true, items: [{ s: 'papers', dx: 4, dy: 1 }, { s: 'papers', dx: 18, dy: 2 }, { s: 'mug', dx: 34, dy: 3 }] }
    ]
  });

  /* ---------------- Библиотека ---------------- */
  G.defineRoom({
    id: 'library', name: 'Библиотека', subtitle: 'кот Корпус и база знаний',
    floor: 'wood', wall: 'panel',
    palette: { f: '#c99b6d', F: '#a87a50', a: '#c9f0de', A: '#3fb68b', A2: '#9fdcc2', t: '#4a4560', base: 'D', mat: '#2a8a68' },
    spawn: [10, 3],
    doors: [{ x: 10, y: 1, to: 'hall', tx: 10, ty: 9, dir: 'up' }],
    objects: [
      { id: 'lib1', kind: 'shelf', x: 1, y: 1, w: 2, h: 2, seed: 21, label: 'Справочники', interact: 'library-shelf' },
      { id: 'lib2', kind: 'shelf', x: 3, y: 1, w: 2, h: 2, seed: 22, label: 'Справочники', interact: 'library-shelf' },
      { id: 'lib3', kind: 'shelf', x: 5, y: 1, w: 2, h: 2, seed: 23, label: 'Справочники', interact: 'library-shelf' },
      { id: 'lib-clock', kind: 'clock', x: 8, y: 1, layer: 'wall' },
      { id: 'kb1', kind: 'shelf', x: 12, y: 1, w: 2, h: 2, seed: 31, books: 0, plate: 'g', label: 'Полки базы знаний', interact: 'kb-shelf' },
      { id: 'kb2', kind: 'shelf', x: 14, y: 1, w: 2, h: 2, seed: 32, books: 0, plate: 'g', label: 'Полки базы знаний', interact: 'kb-shelf' },
      { id: 'kb3', kind: 'shelf', x: 16, y: 1, w: 2, h: 2, seed: 33, books: 0, plate: 'g', label: 'Полки базы знаний', interact: 'kb-shelf' },
      { id: 'lib-plant', kind: 'plant-big', x: 18, y: 2 },
      { id: 'read1', kind: 'desk', x: 2, y: 5, w: 3, h: 1, color: '#b98a5c', edge: 'W', items: [{ s: 'desklamp', dx: 2, dy: -3 }, { s: 'books', dx: 24, dy: 1 }] },
      { id: 'read1c1', kind: 'chair', x: 2, y: 6, back: 'down', color: 'g' },
      { id: 'read1c2', kind: 'chair', x: 4, y: 6, back: 'down', color: 'g' },
      { id: 'read2', kind: 'desk', x: 13, y: 6, w: 3, h: 1, color: '#b98a5c', edge: 'W', items: [{ s: 'desklamp', dx: 34, dy: -3 }, { s: 'papers', dx: 6, dy: 1 }] },
      { id: 'read2c1', kind: 'chair', x: 13, y: 7, back: 'down', color: 'g' },
      { id: 'read2c2', kind: 'chair', x: 15, y: 7, back: 'down', color: 'g' },
      { id: 'issue-desk', kind: 'desk', x: 7, y: 8, w: 2, h: 1, color: '#e6c49a', items: [{ s: 'books', dx: 2, dy: 0 }], label: 'Кафедра выдачи', interact: 'issue-desk' },
      { id: 'catbed-lib', kind: 'catbed', x: 16, y: 4, solid: false, layer: 'floor' },
      { id: 'lib-rug', kind: 'rug', x: 8, y: 3, w: 5, h: 4, color: 'm', color2: 'g', layer: 'floor' }
    ]
  });

  /* ---------------- Коворкинг «флудилка» ---------------- */
  G.defineRoom({
    id: 'cowork', name: 'Коворкинг «флудилка»', subtitle: 'слухи, мемы, взаимопомощь',
    floor: 'carpet', wall: 'brick',
    palette: { f: '#ffd3cb', F: '#f2aea1', a: '#fffdf7', A: '#f3c4b9', t: '#4a4560', base: 'R', mat: '#b8402f' },
    spawn: [6, 6],
    doors: [{ x: 0, y: 6, to: 'hall', tx: 18, ty: 7, dir: 'left' }],
    objects: [
      { id: 'sofa', kind: 'sofa', x: 2, y: 2, w: 3, color: 'b', color2: '#2348a8' },
      { id: 'memes', kind: 'board', x: 6, y: 1, w: 3, layer: 'wall', label: 'Стена мемов', interact: 'memes' },
      { id: 'cw-window', kind: 'window', x: 10, y: 1, w: 2, layer: 'wall' },
      { id: 'games', kind: 'shelf', x: 13, y: 1, w: 2, h: 2, seed: 41, palette: ['r', 'b', 'y', 'g', 'l', 'P'], label: 'Полка с настолками', interact: 'games' },
      { id: 'cw-poster', kind: 'poster', x: 15, y: 1, color: 'r', layer: 'wall' },
      { id: 'cw-plant', kind: 'plant-big', x: 18, y: 2 },
      { id: 'cw-plant2', kind: 'plant', x: 1, y: 9 },
      { id: 'cw-rug', kind: 'rug', x: 1, y: 5, w: 6, h: 4, color: 'Y', color2: 'y', layer: 'floor' },
      { id: 'bb1', kind: 'beanbag', x: 2, y: 6 },
      { id: 'bb2', kind: 'beanbag', x: 4, y: 7 },
      { id: 'table1', kind: 'roundtable', x: 11, y: 4, w: 2, h: 2, box: [3, 6, 26, 22], items: [{ s: 'laptop', dx: 5, dy: 6 }, { s: 'mug', dx: 20, dy: 12 }] },
      { id: 't1c1', kind: 'chair', x: 10, y: 5, color: 'r' },
      { id: 't1c2', kind: 'chair', x: 13, y: 5, color: 'r' },
      { id: 'table2', kind: 'roundtable', x: 15, y: 7, w: 2, h: 2, box: [3, 6, 26, 22], color: '#e6c49a', items: [{ s: 'controller', dx: 7, dy: 10 }, { s: 'pizza', dx: 17, dy: 5 }] },
      { id: 't2c1', kind: 'chair', x: 14, y: 8, color: 'y' },
      { id: 't2c2', kind: 'chair', x: 17, y: 8, color: 'y' },
      { id: 'cw-counter', kind: 'desk', x: 8, y: 9, w: 3, h: 1, color: '#f6f0e1', edge: 's', face: 'q', noGrain: true, items: [{ s: 'kettle', dx: 4, dy: -3 }, { s: 'mug', dx: 20, dy: 2 }, { s: 'mug', dx: 28, dy: 3 }], label: 'Чайный уголок', interact: 'tea' },
      { id: 'cw-lamp', kind: 'floorlamp', x: 17, y: 2, w: 1, h: 2, box: [4, 22, 8, 8] }
    ]
  });

  /* ---------------- Действия объектов (заглушки этапа 1) ----------------
     Этап 2 переопределяет их тем же G.defineAction(id, fn) в своих файлах. */
  const say = (o, text) => G.dialogue.say('narrator', text, { object: o });
  G.defineAction('laptop', o => say(o, 'Ноутбук загружается. Обновления системы: 3 из 47. Все сервисы университета внутри, пароли не нужны.'));
  G.defineAction('bed', o => say(o, s => 'Кровать. На часах ' + G.fmtTime(s.time) + ', ложиться рано: день только начался.'));
  G.defineAction('hero-shelf', o => say(o, 'Своя полка. Пока тут пара учебников и зарядка. Каждая проверенная карточка добавит сюда книгу.'));
  G.defineAction('board', o => say(o, 'Доска объявлений. Сверху закреп: «Все сроки по Москве, сдача до 23:59». Остальное перекрыто афишами.'));
  G.defineAction('coffee', (o, s) => {
    const key = 'coffee:' + s.day;
    if (s.flags[key]) return say(o, 'Кофемашина смотрит с укором. Одна чашка в день, дальше уже тревожность.');
    s.flags[key] = true;
    if (G.time) G.time.spend(G.time.COST.coffee, 'кофе');
    G.addStat('HT', 2);
    say(o, 'Кофемашина работает. Само по себе событие. Нервы +2.');
  });
  G.defineAction('whiteboard', o => say(o, 'На доске схема с прошлой пары и подпись «не стирать». Чья она, никто уже не помнит.'));
  G.defineAction('syllabi', o => say(o, 'Папки с силлабусами, на корешках даты. Объявления в чате курса все равно свежее.'));
  G.defineAction('schedule-print', o => say(o, 'Распечатка расписания. Дата печати: позапрошлый понедельник. Живое расписание в таблице программы, и правят его вечером накануне.'));
  G.defineAction('kb-shelf', o => say(o, 'Полки базы знаний. Шифры подписаны, книг пока нет. Корпус ждет проверенных фактов.'));
  G.defineAction('library-shelf', o => say(o, 'Справочники, словари и чья-то забытая тетрадь по цифровым методам.'));
  G.defineAction('issue-desk', o => say(o, 'Звонок на кафедре выдачи. Звонить можно. Отвечает кот.'));
  G.defineAction('queue-bench', o => say(o, 'Скамейка для тех, кто ждет справку. Нагрета предыдущими поколениями.'));
  G.defineAction('games', o => say(o, 'Настолки. В коробке с «Каркассоном» лежат фишки от трех других игр и чей-то студенческий.'));
  G.defineAction('tea', o => say(o, 'Чайный уголок. Чайник общий, кружки тоже, ложка одна на всех и где-то потерялась.'));
  G.defineAction('memes', o => say(o, 'Стена мемов. Самый свежий: «три расписания, ноль совпадений».'));
})();
