/* core.js: глобальный объект G, события, состояние, ввод, главный цикл.
   Все остальные файлы дописывают в G свои части. Модулей нет: игра должна
   открываться двойным кликом (file://), поэтому порядок <script> важен. */
(function () {
  'use strict';

  const G = window.G = {
    W: 320, H: 180, TILE: 16,
    mode: 'boot',              // boot | title | play | dialogue | panel | transition
    data: { rooms: {}, npcs: {}, dialogues: {}, actions: {}, chapters: {}, cards: {}, rumors: {} },
    errors: [],
    t: 0                       // секунды с запуска, для анимаций
  };

  /* ---------- События ---------- */
  const handlers = {};
  G.on = function (name, fn) { (handlers[name] = handlers[name] || []).push(fn); return fn; };
  G.off = function (name, fn) { handlers[name] = (handlers[name] || []).filter(f => f !== fn); };
  G.emit = function (name, payload) {
    (handlers[name] || []).slice().forEach(fn => {
      try { fn(payload); } catch (e) { G.errors.push(String(e && e.stack || e)); console.error(e); }
    });
  };

  /* ---------- Регистрация данных ---------- */
  G.defineRoom = function (def) { G.data.rooms[def.id] = def; return def; };
  // Название комнаты для HUD, плашки и тостов: name + note, если сегодня один из noteDays
  G.roomName = function (def) {
    if (!def) return '';
    const day = G.state && G.state.day;
    return def.note && (def.noteDays || []).indexOf(day) >= 0 ? def.name + ' ' + def.note : def.name;
  };
  G.defineNPC = function (def) { G.data.npcs[def.id] = def; return def; };
  G.defineDialogue = function (id, def) { G.data.dialogues[id] = def; return def; };
  // Действие объекта: fn(obj, state). Позднее объявление заменяет раннее,
  // так этап 2 переопределяет заглушки (ноутбук, кровать, полки).
  G.defineAction = function (id, fn) { G.data.actions[id] = fn; return fn; };

  /* ---------- Константы игры ---------- */
  G.STATS = [
    { id: 'ST', name: 'Выносливость', short: 'ВЫН', color: '#e8604c' },
    { id: 'DX', name: 'Тайм-менеджмент', short: 'ТМ', color: '#f2b13c' },
    { id: 'IQ', name: 'Знания', short: 'ЗН', color: '#2f5bd3' },
    { id: 'HT', name: 'Нервы', short: 'НЕР', color: '#3fb68b' }
  ];
  G.STAT_MAX = 15;               // потолок как в GURPS для студента: выше 15 броски теряют смысл
  G.CHAPTERS = ['сентябрь', 'октябрь', 'ноябрь', 'декабрь', 'январь, сессия'];
  G.DAY_START = 9 * 60;
  G.DAY_END = 23 * 60 + 59;

  /* ---------- Состояние ---------- */
  G.newState = function (heroName) {
    return {
      version: 2,
      hero: { name: heroName || 'Первокурсник' },
      day: 1,
      time: G.DAY_START,                 // минуты от полуночи, МСК
      stats: { ST: 10, DX: 10, IQ: 10, HT: 10 },
      room: 'dorm',
      pos: { x: 0, y: 0 },               // пиксели мира, точка у ног героя
      dir: 'down',
      flags: {},                         // любые отметки сюжета: flags['coffee:1'] = true
      cards: [],                         // id проверенных карточек базы знаний
      cardDay: {},                       // карточка → день, когда добавлена
      rumors: {},                        // слух → 'heard' | 'checked'
      shelved: {},                       // карточки, сданные коту в фонд библиотеки
      quests: {},                        // поручение → { status, steps, day }
      unlocked: {},                      // заселенные персонажи
      seen: {},                          // 'chat:ann-1', 'node:manager.sep#ask', 'app:isu'
      visited: {},                       // комнаты, где герой уже был
      morning: null,                     // снимок характеристик на начало дня (итоги)
      nextEvent: null,                   // событие кубика на завтра
      log: [],                           // { day, kind, text } для итогов дня
      finale: null                       // итог сессии
    };
  };
  G.state = G.newState();

  G.setStat = function (id, value) {
    const v = Math.max(0, Math.min(G.STAT_MAX, Math.round(value)));
    const old = G.state.stats[id];
    G.state.stats[id] = v;
    if (v !== old) G.emit('stats:change', { id, from: old, to: v });
  };
  G.addStat = function (id, delta) { G.setStat(id, G.state.stats[id] + delta); };

  /* ---------- Утилиты ---------- */
  G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.pad2 = n => (n < 10 ? '0' : '') + n;
  G.fmtTime = function (min) {
    const m = Math.max(0, Math.min(G.DAY_END, Math.floor(min)));
    return G.pad2(Math.floor(m / 60)) + ':' + G.pad2(m % 60);
  };
  // Подстановки в тексты: {hero} → имя героя
  G.text = function (s) {
    if (typeof s === 'function') s = s(G.state, G);
    // функция-замена: символы $ в имени героя не раскрываются как шаблоны
    const name = G.state.hero.name, isu = G.isuNumber();
    return String(s == null ? '' : s).replace(/\{hero\}/g, () => name).replace(/\{isu\}/g, () => isu);
  };
  // Номер ИСУ героя: шесть цифр, зависят от имени, одинаковы при каждом запуске
  G.isuNumber = function () {
    const name = G.state.hero.name || '';
    let h = 7;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 99991;
    return String(400000 + (h * 7 % 99999));
  };
  // Детерминированный псевдослучайный генератор: одинаковые полки при каждом запуске
  G.rand = function (seed) {
    let a = (seed | 0) || 1;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };
  G.escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Главы ----------
     Глава = один день. Все ее данные (поручения, карточки, слухи, реплики,
     ноутбук, события, заселение, вопросы сессии) лежат в одном файле
     js/data/chapters/0N-xxx.js. Формат: js/data/README.md. */
  G.registerChapter = function (def) {
    if (!def || !def.id || !def.day) throw new Error('registerChapter: нужны id и day');
    G.data.chapters[def.id] = def;
    Object.keys(def.cards || {}).forEach(id => { G.data.cards[id] = Object.assign({ id, chapter: def.id }, def.cards[id]); });
    Object.keys(def.rumors || {}).forEach(id => { G.data.rumors[id] = Object.assign({ id, chapter: def.id }, def.rumors[id]); });
    Object.keys(def.dialogues || {}).forEach(id => G.defineDialogue(id, def.dialogues[id]));
    G.emit('chapter:register', def);
    return def;
  };
  // Главы по порядку дней
  G.chapterList = () => Object.values(G.data.chapters).sort((a, b) => a.day - b.day);
  // Глава текущего (или заданного) дня
  G.chapter = function (day) {
    const d = day == null ? G.state.day : day;
    return G.chapterList().find(c => c.day === d) || null;
  };
  // Главы, которые уже наступили: их содержимое видно в ноутбуке
  G.chaptersSoFar = () => G.chapterList().filter(c => c.day <= G.state.day);

  /* ---------- Условия ----------
     Строка-сокращение, массив (все условия сразу) или функция (state, G) → bool.
       flag:имя      отметка поставлена            !условие  отрицание
       card:id       карточка есть в базе          rumor:id  слух услышан (любой статус)
       checked:id    слух проверен по источнику    unchecked:id  слух услышан, но не проверен
       quest:id      поручение выполнено           failed:id поручение просрочено
       step:id#шаг   шаг поручения выполнен        active:id поручение идет
       seen:app:id   открыт элемент ноутбука        app:имя   приложение открывали
       node:диалог#узел  реплика была показана      room:id   герой был в комнате
       day:N         сегодня день N или позже      time:ЧЧ:ММ  уже столько или позже
       cards:N       в базе не меньше N карточек   shelved:N в фонде не меньше N */
  G.parseTime = function (t) {
    if (typeof t === 'number') return t;
    const m = String(t).match(/^(\d{1,2}):(\d{2})$/);
    return m ? (+m[1]) * 60 + (+m[2]) : NaN;
  };
  G.cond = function (c, s) {
    s = s || G.state;
    if (c == null || c === true) return true;
    if (c === false) return false;
    if (typeof c === 'function') return !!c(s, G);
    if (Array.isArray(c)) return c.every(x => G.cond(x, s));
    let str = String(c).trim();
    if (str[0] === '!') return !G.cond(str.slice(1), s);
    const i = str.indexOf(':');
    const kind = i < 0 ? str : str.slice(0, i), arg = i < 0 ? '' : str.slice(i + 1);
    switch (kind) {
      case 'flag': return !!s.flags[arg];
      case 'card': return s.cards.indexOf(arg) >= 0;
      case 'rumor': return !!s.rumors[arg];
      case 'checked': return s.rumors[arg] === 'checked';
      case 'unchecked': return s.rumors[arg] === 'heard';
      case 'quest': return !!(s.quests[arg] && s.quests[arg].status === 'done');
      case 'failed': return !!(s.quests[arg] && s.quests[arg].status === 'failed');
      case 'active': return !!(s.quests[arg] && s.quests[arg].status === 'active');
      case 'step': { const [q, st] = arg.split('#'); return !!(s.quests[q] && s.quests[q].steps[st]); }
      case 'seen': return !!s.seen[arg];
      case 'app': return !!s.seen['app:' + arg];
      case 'node': return !!s.seen['node:' + arg];
      case 'room': return !!s.visited[arg];
      case 'day': return s.day >= +arg;
      case 'time': return s.time >= G.parseTime(arg);
      case 'cards': return s.cards.length >= +arg;
      case 'shelved': return Object.keys(s.shelved).length >= +arg;
      default:
        console.warn('условие не распознано: ' + str);
        return false;
    }
  };

  /* ---------- Эффекты ----------
     Один формат наград и штрафов для всех систем:
     { stats: { HT: 1 }, flag: 'имя' | ['a','b'], card: 'id', rumor: 'id',
       time: 15, quest: 'id' (начать), unlock: 'npcId', toast: 'текст' } */
  G.apply = function (fx, ctx) {
    if (!fx) return;
    if (typeof fx === 'function') { fx(G.state, G, ctx); return; }
    if (Array.isArray(fx)) { fx.forEach(f => G.apply(f, ctx)); return; }
    const s = G.state;
    [].concat(fx.flag || [], fx.flags || []).forEach(f => G.setFlag(f));
    if (fx.stats) Object.keys(fx.stats).forEach(k => G.addStat(k, fx.stats[k]));
    if (fx.time && G.time) G.time.spend(fx.time, fx.why || '');
    if (fx.rumor && G.kb) G.kb.hear(fx.rumor);
    if (fx.card && G.kb) [].concat(fx.card).forEach(c => G.kb.add(c, fx.source));
    if (fx.quest && G.quests) G.quests.start(fx.quest);
    if (fx.unlock && G.unlocks) G.unlocks.unlock(fx.unlock);
    if (fx.toast && G.ui && G.ui.toast) G.ui.toast(G.text(fx.toast));
    if (fx.log) G.log(fx.log);
    if (fx.do) fx.do(s, G, ctx);
  };
  G.setFlag = function (name, value) {
    const v = value === undefined ? true : value;
    if (G.state.flags[name] === v) return;
    G.state.flags[name] = v;
    G.emit('flag', { name, value: v });
  };
  G.markSeen = function (key) {
    if (G.state.seen[key]) return false;
    G.state.seen[key] = true;
    G.emit('seen', { key });
    return true;
  };
  G.log = function (text, kind) { G.state.log.push({ day: G.state.day, kind: kind || 'note', text: G.text(text) }); };

  /* ---------- Ввод ---------- */
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyE: 'act', Space: 'act', Enter: 'act',
    KeyJ: 'journal', KeyK: 'kb', Escape: 'menu',
    Digit1: 'n1', Digit2: 'n2', Digit3: 'n3', Digit4: 'n4', Digit5: 'n5', Digit6: 'n6',
    Digit7: 'n7', Digit8: 'n8', Digit9: 'n9'
  };
  const down = {}, pressed = {};
  G.input = {
    down: a => !!down[a],
    pressed: a => !!pressed[a],
    consume: a => { const p = !!pressed[a]; pressed[a] = false; return p; },
    clear: () => { for (const k in down) down[k] = false; for (const k in pressed) pressed[k] = false; },
    clearPressed: () => { for (const k in pressed) pressed[k] = false; },
    // направление движения: последняя нажатая ось важнее
    axis: () => ({
      x: (down.right ? 1 : 0) - (down.left ? 1 : 0),
      y: (down.down ? 1 : 0) - (down.up ? 1 : 0)
    })
  };
  function typing(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }
  window.addEventListener('keydown', e => {
    if (typing(e) && e.code !== 'Escape') return;
    const a = KEYMAP[e.code];
    if (!a) return;
    // стрелки и пробел не должны прокручивать страницу; в панели кнопки работают как обычно
    if (G.mode !== 'title' && !(G.mode === 'panel' && e.target.tagName === 'BUTTON')) e.preventDefault();
    // автоповтор зажатой клавиши не считается новым нажатием для действий (ходьба идет по down)
    if (e.repeat && !/^(up|down|left|right)$/.test(a)) { down[a] = true; return; }
    if (!down[a]) pressed[a] = true;
    down[a] = true;
    G.emit('key', { action: a, code: e.code });
  });
  window.addEventListener('keyup', e => {
    const a = KEYMAP[e.code];
    if (a) down[a] = false;
  });
  window.addEventListener('blur', () => G.input.clear());

  /* ---------- Режимы ---------- */
  G.setMode = function (m) {
    const old = G.mode;
    if (old === m) return;
    G.mode = m;
    // зажатые клавиши ходьбы остаются зажатыми, одиночные нажатия сбрасываются
    G.input.clearPressed();
    G.emit('mode', { from: old, to: m });
  };

  /* ---------- Главный цикл ---------- */
  let last = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    G.t += dt;
    try {
      G.emit('update', dt);
      G.emit('draw', dt);
    } catch (e) {
      G.errors.push(String(e && e.stack || e));
      console.error(e);
    }
    for (const k in pressed) pressed[k] = false;
    requestAnimationFrame(frame);
  }

  G.boot = function () {
    G.emit('boot');           // render.js собирает спрайты, ui.js находит элементы
    G.emit('ready');          // данные загружены, мир можно строить
    G.setMode('title');
    requestAnimationFrame(t => { last = t; frame(t); });
  };

  // Начать новую игру с заданным именем героя
  G.startNewGame = function (name, hero) {
    G.state = G.newState((name || '').trim() || 'Первокурсник');
    Object.assign(G.state.hero, hero || {});   // { bg, look } с титульного экрана
    G.emit('game:new', G.state);
    const start = G.data.rooms[G.START_ROOM || 'dorm'];
    G.world.enter(start.id, start.spawn[0], start.spawn[1], 'down', { silent: true });
    G.setMode('play');
    G.emit('game:start', G.state);
  };

  window.addEventListener('error', e => { G.errors.push(String(e.message)); });
})();
