/* kb.js: база знаний. Карточки, слухи, проверка по источнику, полки.

   Карточка: проверенный факт со ссылкой на источник (силлабус, объявление,
   ведомость, сервис). Попадает в базу только из источника: из элемента
   ноутбука, документа на доске или реплики с give: { card }.
   Слух: то, что сказали без источника. Записывается в базу с пометкой
   «не проверено». Проверяется элементом-источником с verifies: ['id слуха'].
   После проверки слух получает штамп «подтвержден» или «опровергнут»,
   а в базу приходит карточка из поля card слуха.

   Полки: каждая карточка добавляет книгу на свою полку в общежитии
   (рисует unlocks.js). Кот Корпус принимает карточки в фонд библиотеки,
   слухи не принимает. Пороги фонда 3, 6, 10, 15, 20 карточек: Знания +1,
   на 10 и 20 еще Нервы +1. */
(function () {
  'use strict';
  const G = window.G;
  const K = G.kb = { tab: 'cards' };

  const card = id => G.data.cards[id];
  const rumor = id => G.data.rumors[id];

  K.has = id => G.state.cards.indexOf(id) >= 0;

  K.add = function (id, source) {
    const def = card(id), s = G.state;
    if (!def) { console.warn('нет карточки ' + id); return false; }
    if (K.has(id)) return false;
    s.cards.push(id);
    s.cardDay[id] = s.day;
    G.log('Карточка «' + def.title + '»', 'card');
    G.emit('card:add', { id, source: source || null });
    if (G.ui.toast) G.ui.toast('В базе знаний: «' + def.title + '»', 'card');
    return true;
  };

  K.hear = function (id) {
    const def = rumor(id), s = G.state;
    if (!def) { console.warn('нет слуха ' + id); return false; }
    if (s.rumors[id]) return false;
    s.rumors[id] = 'heard';
    G.emit('rumor:hear', { id });
    if (G.ui.toast) G.ui.toast('Слух записан, не проверен: «' + def.title + '»', 'rumor');
    return true;
  };

  // Сверить слух с источником. Возвращает true, если слух подтвердился
  K.verify = function (id, sourceLabel) {
    const def = rumor(id), s = G.state;
    if (!def || s.rumors[id] !== 'heard') return null;
    s.rumors[id] = 'checked';
    s.flags['checkedDay:' + id] = s.day;
    G.log('Слух «' + def.title + '» ' + (def.truth ? 'подтвердился' : 'не подтвердился'), 'rumor');
    G.emit('rumor:check', { id, truth: !!def.truth, source: sourceLabel || '' });
    if (G.ui.toast) G.ui.toast((def.truth ? 'Слух подтвердился: ' : 'Слух не подтвердился: ') + '«' + def.title + '»', def.truth ? 'card' : 'rumor');
    if (def.card) K.add(def.card, sourceLabel);
    if (def.give) G.apply(def.give);
    return !!def.truth;
  };

  // Сдать карточку коту в фонд: 'ok' | 'rumor' | 'already' | 'none'
  K.shelve = function (id) {
    const s = G.state;
    if (rumor(id)) return 'rumor';
    if (!K.has(id)) return 'none';
    if (s.shelved[id]) return 'already';
    s.shelved[id] = s.day;
    const n = Object.keys(s.shelved).length;
    G.emit('card:shelve', { id, count: n });
    if (K.FUND.indexOf(n) >= 0) {
      G.addStat('IQ', 1);
      if (n === 10 || n === 20) G.addStat('HT', 1);
      G.log('Фонд библиотеки: ' + n + ' карточек', 'build');
      if (G.ui.toast) G.ui.toast('Фонд библиотеки: ' + n + ' карточек. Корпус доволен.', 'build');
    }
    return 'ok';
  };
  K.FUND = [3, 6, 10, 15, 20];
  K.unshelved = () => G.state.cards.filter(id => !G.state.shelved[id]);
  // Сдать все проверенное разом: кот принимает пачкой, шифры ставит сам
  K.shelveAll = function () {
    const list = K.unshelved();
    list.forEach(id => K.shelve(id));
    return list;
  };

  // Разговор с котом о фонде: одна кнопка сдает все новое, кот называет, что принял,
  // сколько до следующей награды и почему не берет слухи. Узел: { do: G.kb.fundDo, text: G.kb.fundText }
  K.fundLabel = function () {
    const n = K.unshelved().length;
    return n ? 'Сдать новые карточки в фонд (' + n + ')' : 'Сдать карточки в фонд';
  };
  K.fundDo = function () { K.lastBatch = K.shelveAll(); };
  K.fundText = function (s) {
    const batch = K.lastBatch || [], total = Object.keys(s.shelved).length;
    const next = K.FUND.find(x => x > total);
    const reward = n => (n === 10 || n === 20) ? 'Знания +1 и Нервы +1' : 'Знания +1';
    const goal = next ? 'До следующей награды еще ' + (next - total) + ': на ' + next + ' карточках ' + reward(next) + '.' : 'Все награды фонда взяты.';
    const heard = Object.keys(s.rumors).filter(id => s.rumors[id] === 'heard').length;
    const out = [];
    if (batch.length) {
      const titles = batch.map(id => { const t = (card(id) || {}).title || id; return t.indexOf('«') >= 0 ? t : '«' + t + '»'; });
      const list = titles.length > 4 ? titles.slice(0, 4).join(', ') + ' и еще ' + (titles.length - 4) : titles.join(', ');
      out.push('Принято в фонд: ' + batch.length + '. ' + list + '. Шифры ставлю сам, лапой.');
      out.push('Всего в фонде: ' + total + '. ' + goal);
    } else if (total) {
      out.push('Новых проверенных карточек нет. Все собранное уже на полках: ' + total + '. ' + goal);
    } else {
      out.push('Принимать пока нечего. Карточка появляется, когда факт сверен с источником: силлабусом, объявлением, ведомостью или сервисом.');
    }
    if (heard) out.push('Непроверенных слухов: ' + heard + '. В фонд они не принимаются. Сначала источник, потом полка: подтвержденный слух сам станет карточкой.');
    return out;
  };

  // Что можно предъявить в слоте диалога: карточки и непроверенные слухи
  K.pickList = function () {
    const s = G.state;
    const list = s.cards.map(id => card(id)).filter(Boolean).map(c => ({ id: c.id, title: c.title, rumor: false }));
    Object.keys(s.rumors).filter(id => s.rumors[id] === 'heard').forEach(id => {
      const r = rumor(id);
      if (r) list.push({ id, title: r.title, rumor: true });
    });
    return list;
  };

  /* ---------- Окно базы знаний (K) ---------- */
  function cardHtml(c) {
    const s = G.state;
    return '<article class="kcard">' +
      '<div class="kcard-shelf">' + G.escape(c.shelf || 'Разное') + '</div>' +
      '<h4>' + G.escape(c.title) + '</h4>' +
      '<p>' + G.escape(G.text(c.text)) + '</p>' +
      '<div class="kcard-src">Источник: ' + G.escape(c.source || 'не указан') + '</div>' +
      (s.shelved[c.id] ? '<span class="stamp ok">в фонде</span>' : '') +
      '</article>';
  }
  function rumorHtml(r) {
    const st = G.state.rumors[r.id];
    const checked = st === 'checked';
    const stamp = !checked ? '<span class="stamp warn">не проверено</span>' : r.truth ? '<span class="stamp ok">подтвержден</span>' : '<span class="stamp bad">опровергнут</span>';
    const by = r.from && G.data.npcs[r.from] ? G.data.npcs[r.from].name : (r.from || 'кто-то');
    return '<article class="kcard rumor' + (checked ? ' done' : '') + '">' +
      '<div class="kcard-shelf">слух · ' + G.escape(by) + '</div>' +
      '<h4>' + G.escape(r.title) + '</h4>' +
      '<p>' + G.escape(G.text(checked && r.verdict ? r.verdict : r.text)) + '</p>' +
      (!checked && r.check ? '<div class="kcard-src">Где проверить: ' + G.escape(r.check) + '</div>' : '') +
      stamp + '</article>';
  }

  K.open = function (tab, intro) {
    const s = G.state;
    K.tab = tab || K.tab || 'cards';
    const cards = s.cards.map(card).filter(Boolean);
    const rumors = Object.keys(s.rumors).map(rumor).filter(Boolean);
    const shelvedN = Object.keys(s.shelved).length;
    const wrap = document.createElement('div');
    wrap.className = 'kb';
    const tabs = [['cards', 'Карточки', cards.length], ['rumors', 'Слухи', rumors.length], ['fund', 'Фонд', shelvedN]];
    let body = '';
    if (K.tab === 'cards') {
      body = cards.length ? '<div class="kgrid">' + cards.map(cardHtml).join('') + '</div>'
        : '<p class="muted">Карточек пока нет. Факт становится карточкой после проверки по источнику: силлабус, объявление, ведомость или сервис в ноутбуке.</p>';
    } else if (K.tab === 'rumors') {
      body = rumors.length ? '<div class="kgrid">' + rumors.map(rumorHtml).join('') + '</div>'
        : '<p class="muted">Слухов нет. Во флудилке это ненадолго.</p>';
    } else {
      const sh = cards.filter(c => s.shelved[c.id]);
      const next = K.FUND.find(x => x > shelvedN);
      body = '<p class="muted small">Фонд библиотеки ведет кот Корпус. Он принимает только проверенные карточки. На 3, 6, 10, 15 и 20 карточках в фонде Знания +1, на 10 и 20 еще Нервы +1. ' +
        (next ? 'До следующего порога: ' + (next - shelvedN) + '. ' : '') + 'Отнести карточки: поговорить с Корпусом в библиотеке.</p>' +
        (sh.length ? '<div class="kgrid">' + sh.map(cardHtml).join('') + '</div>' : '<p class="muted">В фонде пока пусто.</p>');
    }
    wrap.innerHTML =
      (intro ? '<p class="kb-intro">' + G.escape(G.text(intro)) + '</p>' : '') +
      '<div class="tabs">' + tabs.map(t => '<button type="button" class="tab' + (K.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' <b>' + t[2] + '</b></button>').join('') + '</div>' +
      '<div class="kb-body">' + body + '</div>';
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) K.open(b.dataset.tab, intro);
    });
    if (document.getElementById('panel').dataset.kind === 'kb' && G.mode === 'panel') {
      const pb = document.getElementById('panel-body');
      pb.innerHTML = ''; pb.appendChild(wrap);
    } else G.ui.openPanel('База знаний', wrap, { kind: 'kb' });
  };
  G.ui.kb = () => K.open();

  // Своя полка в общежитии и полки фонда в библиотеке
  G.defineAction('hero-shelf', () => {
    const n = G.state.cards.length;
    K.open('cards', n ? 'Своя полка: ' + (n + 2) + ' книг. Пара учебников, остальное твои проверенные карточки.' : 'Своя полка: пара учебников и зарядка. Каждая проверенная карточка добавит сюда книгу.');
  });
  G.defineAction('kb-shelf', () => {
    const n = Object.keys(G.state.shelved).length;
    K.open('fund', n ? 'Полки базы знаний. Шифры подписаны лапой. Карточек в фонде: ' + n + '.' : 'Полки базы знаний пустые. Корпус ждет проверенных фактов.');
  });
})();
