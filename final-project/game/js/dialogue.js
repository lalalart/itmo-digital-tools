/* dialogue.js: диалоги визуальной новеллы. Портрет, имя, печатающийся текст,
   варианты ответа, слот для предъявления карточки.

   Формат диалога (см. js/data/README.md):
   G.defineDialogue('cat.hello', {
     start: 'a',                       // необязательно, по умолчанию первый узел
     speaker: 'cat',                   // говорящий по умолчанию: id NPC, 'hero' или 'narrator'
     nodes: {
       a: { text: 'Принято в фонд.', next: 'b' },
       b: { text: ['Страница 1', 'Страница 2'],          // массив: несколько страниц подряд
            choices: [
              { text: 'Погладить', next: 'pet', do: (s, G) => G.addStat('HT', 1) },
              { text: 'Уйти', end: true, if: s => true }  // if: показать вариант по условию
            ],
            card: { prompt: 'Предъявить карточку',          // слот карточки (этап 2)
                    accept: (cardId, s, G) => 'ok' }        // вернуть id узла или null
          },
       pet: { speaker: 'narrator', text: 'Кот мурчит. Нервы +1.', end: true }
     }
   });
*/
(function () {
  'use strict';
  const G = window.G;
  const CPS = 48; // знаков в секунду

  const D = G.dialogue = {
    resolvers: [],      // этап 2: fn(npcDef, state) → id диалога или null, первый непустой выигрывает
    current: null,
    el: {}
  };

  function speakerInfo(sp, ctx) {
    if (sp === 'hero') return { name: G.state.hero.name, portrait: 'hero' };
    if (sp === 'narrator' || !sp) return { name: ctx && ctx.object ? (ctx.object.label || '') : '', portrait: ctx && ctx.object && ctx.object.icon ? 'i-' + ctx.object.icon : null };
    const npc = G.data.npcs[sp];
    if (npc) return { name: npc.name, portrait: npc.portrait || npc.id };
    return { name: sp, portrait: null };
  }

  D.talk = function (npcDef) {
    let id = null;
    for (const r of D.resolvers) { id = r(npcDef, G.state, G); if (id) break; }
    if (!id) id = typeof npcDef.talk === 'function' ? npcDef.talk(G.state, G) : npcDef.talk;
    if (!id || !G.data.dialogues[id]) {
      return D.open({ speaker: npcDef.id, nodes: { a: { text: npcDef.idle || '…', end: true } } }, { npc: npcDef });
    }
    D.open(id, { npc: npcDef });
  };

  // Быстрая реплика без отдельного описания: G.dialogue.say('narrator', 'Текст', {object})
  D.say = function (speaker, text, ctx) {
    return D.open({ speaker, nodes: { a: { text, end: true } } }, ctx);
  };

  D.open = function (idOrDef, ctx) {
    const def = typeof idOrDef === 'string' ? G.data.dialogues[idOrDef] : idOrDef;
    if (!def) { console.warn('нет диалога', idOrDef); return; }
    // новый диалог поверх открытого: старый честно заканчивается (время разговора, подписки)
    const prev = D.current;
    if (prev) { D.current = null; G.emit('dialogue:end', { id: prev.id, node: prev.nodeId, ctx: prev.ctx, replaced: true }); }
    D.current = {
      id: typeof idOrDef === 'string' ? idOrDef : (def.id || 'inline'),
      def, ctx: ctx || {}, node: null, nodeId: null, page: 0,
      full: '', shown: 0, typing: false, choices: [], sel: 0
    };
    D.el.root.classList.remove('hidden');
    G.setMode('dialogue');
    G.emit('dialogue:open', { id: D.current.id, ctx: D.current.ctx });
    const st = typeof def.start === 'function' ? def.start(G.state, G, D.current.ctx) : def.start;
    D.goto(st || Object.keys(def.nodes)[0]);
  };

  D.goto = function (nodeId) {
    const c = D.current;
    if (!c) return;
    const node = c.def.nodes[nodeId];
    if (!node) { console.warn('нет узла', nodeId); D.close(); return; }
    c.node = node; c.nodeId = nodeId; c.page = 0; c.picking = false;
    G.markSeen('node:' + c.id + '#' + nodeId);
    if (node.give) G.apply(node.give, c.ctx);
    if (node.do) node.do(G.state, G, c.ctx);
    G.emit('dialogue:node', { id: c.id, node: nodeId });
    if (D.current !== c) return; // do() мог закрыть диалог или открыть другой
    showPage();
  };

  function pages(node) {
    const t = node.text;
    const raw = typeof t === 'function' ? t(G.state, G) : t;
    return Array.isArray(raw) ? raw : [raw];
  }

  function showPage() {
    const c = D.current, node = c.node;
    const sp = node.speaker || c.def.speaker || (c.ctx.npc && c.ctx.npc.id) || 'narrator';
    const info = speakerInfo(sp, c.ctx);
    c.speaker = sp;
    D.el.name.textContent = info.name;
    D.el.name.classList.toggle('hidden', !info.name);
    drawPortrait(info.portrait);
    const pg = pages(node);
    c.full = G.text(pg[c.page] || '');
    c.shown = 0; c.typing = true;
    c.choices = [];
    D.el.text.textContent = '';
    D.el.choices.innerHTML = '';
    D.el.choices.classList.remove('picking');
    D.el.more.classList.add('hidden');
    G.emit('dialogue:page', { id: c.id, speaker: sp });
  }

  function drawPortrait(key) {
    const box = D.el.portraitBox, cv = D.el.portrait;
    const src = key && G.portraits && (G.portraits[key] || null);
    box.classList.toggle('hidden', !src);
    if (!src) return;
    cv.width = src.width; cv.height = src.height;
    const x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(src, 0, 0);
    box.style.setProperty('--pbg', src.bg || '#eae3d2');
  }

  function lastPage() { const c = D.current; return c.page >= pages(c.node).length - 1; }

  function finishTyping() {
    const c = D.current;
    c.shown = c.full.length; c.typing = false;
    D.el.text.textContent = c.full;
    if (lastPage()) buildChoices(); else D.el.more.classList.remove('hidden');
  }

  function buildChoices() {
    const c = D.current, node = c.node;
    const list = (node.choices || []).filter(ch => !ch.if || G.cond(ch.if));
    c.choices = list; c.sel = 0; c.picking = false;
    const box = D.el.choices;
    box.innerHTML = '';
    box.classList.remove('picking');
    list.forEach((ch, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice' + (ch.locked ? ' locked' : '');
      b.innerHTML = '<span class="num">' + (i + 1) + '</span>' + G.escape(G.text(ch.text)) +
        (ch.roll && G.stats ? '<span class="roll-tag">' + G.escape(G.stats.describe(ch.roll)) + '</span>' : '');
      b.addEventListener('click', () => D.choose(i));
      b.addEventListener('mouseenter', () => { c.sel = i; markSel(); });
      box.appendChild(b);
    });
    if (node.card) {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = 'card-slot';
      // слот доступен и с клавиатуры: следующая цифра после вариантов или K
      s.innerHTML = '<span class="slot-ico"></span>' + G.escape(G.text(node.card.prompt || 'Предъявить карточку')) +
        '<span class="roll-tag">' + (list.length + 1 <= 9 ? (list.length + 1) + ' или K' : 'K') + '</span>';
      s.addEventListener('click', () => D.requestCard());
      box.appendChild(s);
    }
    markSel();
    D.el.more.classList.toggle('hidden', list.length > 0 || !!node.card);
  }
  function markSel() {
    const c = D.current;
    [...D.el.choices.querySelectorAll('.choice')].forEach((b, i) => {
      b.classList.toggle('sel', i === c.sel);
      if (i === c.sel && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' });
    });
  }

  // Продолжить: дописать текст, следующая страница, следующий узел или выход
  D.advance = function () {
    const c = D.current;
    if (!c) return;
    if (c.typing) { finishTyping(); return; }
    if (!lastPage()) { c.page++; showPage(); return; }
    if (c.choices.length) { D.choose(c.sel); return; }
    if (c.node.card) return;
    if (c.node.next) D.goto(c.node.next); else D.close();
  };

  D.choose = function (i) {
    const c = D.current;
    if (!c) return false;
    if (c.typing) finishTyping();
    const ch = c.choices[i];
    if (!ch) return false;
    // выбор карточки в слоте
    if (ch._cancel) { buildChoices(); return true; }
    if (ch._card) { D.presentCard(ch._card); return true; }
    G.emit('dialogue:choice', { id: c.id, node: c.nodeId, index: i, text: ch.text });
    if (ch.give) G.apply(ch.give, c.ctx);
    if (ch.do) ch.do(G.state, G, c.ctx);
    if (D.current !== c) return true;
    // проверка 3d6: после анимации переход в ok или fail
    if (ch.roll && G.stats) {
      D.el.choices.innerHTML = '';
      c.choices = [];
      G.stats.check(ch.roll, res => {
        if (D.current !== c) return;
        const next = res.success ? ch.roll.ok : ch.roll.fail;
        if (next) D.goto(next); else D.close();
      });
      return true;
    }
    if (ch.end || !ch.next) D.close(); else D.goto(ch.next);
    return true;
  };

  /* ---------- Слот карточки ----------
     По умолчанию список карточек и слухов из базы знаний показывается прямо
     в окне диалога вместо вариантов ответа. Свой выбор можно подставить:
     G.dialogue.pickCard = function (opts, done) { ... done(cardId или null) }. */
  D.pickCard = null;
  D.requestCard = function () {
    const c = D.current;
    if (!c || !c.node.card) return;
    if (c.typing) finishTyping();
    G.emit('dialogue:card-request', { id: c.id, node: c.nodeId });
    if (typeof D.pickCard === 'function') { D.pickCard(c.node.card, id => D.presentCard(id)); return; }
    const list = G.kb ? G.kb.pickList() : [];
    if (!list.length) {
      D.el.text.textContent = G.text(c.node.card.empty || 'В базе знаний пока пусто. Сначала проверь какой-нибудь факт по источнику.');
      return;
    }
    showPicker(list);
  };
  // Цвет полки карточки (тот же, что в шпаргалке и на сессии)
  D.shelfColor = function (id) {
    const card = G.data.cards[id];
    if (!card) return 'var(--coral)';
    const sh = (card.shelf || '').toLowerCase();
    if (/сервис|ноутбук|почт|чат/.test(sh)) return 'var(--blue)';
    if (/правил|оцен|экзам|сесс|учеб/.test(sh)) return 'var(--coral)';
    if (/люд|групп/.test(sh)) return 'var(--lilac)';
    if (/срок|распис|время/.test(sh)) return 'var(--mustard)';
    return 'var(--mint)';
  };
  // Список: «Не предъявлять» первым, дальше новые карточки сверху, слухи в конце.
  // Цифра на кнопке совпадает с клавишей (1–9), стрелки прокручивают список.
  function showPicker(list) {
    const c = D.current;
    c.picking = true;
    const cards = list.filter(it => !it.rumor).reverse(), rumors = list.filter(it => it.rumor);
    c.choices = [{ _cancel: true, text: 'Не предъявлять' }].concat(cards.concat(rumors).map(it => ({ _card: it.id, text: it.title, rumor: it.rumor })));
    c.sel = 1;
    const box = D.el.choices;
    box.classList.add('picking');
    box.innerHTML = '<div class="pick-head">Что предъявить? Новые карточки сверху, Esc: назад</div>';
    c.choices.forEach((ch, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice' + (ch._card ? ' pick' + (ch.rumor ? ' rumor' : '') : ' pick-cancel');
      b.dataset.card = ch._card || '';
      b.innerHTML = '<span class="num">' + (i === 0 ? 'Esc' : i <= 9 ? i : '·') + '</span>' +
        (ch._card ? '<span class="shelf-dot" style="--sc:' + (ch.rumor ? 'var(--coral)' : D.shelfColor(ch._card)) + '"></span>' : '') +
        G.escape(G.text(ch.text)) + (ch.rumor ? '<span class="roll-tag">слух</span>' : '');
      b.addEventListener('click', () => D.choose(i));
      b.addEventListener('mouseenter', () => { c.sel = i; markSel(); });
      box.appendChild(b);
    });
    box.scrollTop = 0;
    markSel();
    D.el.more.classList.add('hidden');
  }
  // Карточка предъявлена. Слот описывается так:
  //   card: { want: 'id' | ['a','b'], ok: 'узел', wrong: 'узел', rumor: 'узел' }
  // или функцией accept(cardId, state, G) → id узла (тогда fail: узел при null).
  D.presentCard = function (cardId) {
    const c = D.current;
    if (!c || !c.node.card || cardId == null) return;
    const card = c.node.card;
    const isRumor = !!(G.data.rumors[cardId]);
    G.emit('dialogue:card', { id: c.id, node: c.nodeId, card: cardId, rumor: isRumor });
    let next = null;
    if (card.accept) next = card.accept(cardId, G.state, G);
    else if (card.want) {
      const want = [].concat(card.want);
      if (want.indexOf(cardId) >= 0) next = card.ok;
      else if (isRumor) next = card.rumor || card.wrong;
      else next = card.wrong;
    }
    if (D.current !== c) return;
    if (next) { D.goto(next); return; }
    if (card.fail) { D.goto(card.fail); return; }
    // узла на ошибку нет: короткая реплика и снова варианты
    buildChoices();
    D.el.text.textContent = G.text(isRumor ? 'Это слух. Без источника не принимается.' : 'Кажется, это не то, что нужно.');
  };

  D.close = function () {
    const c = D.current;
    if (!c) return;
    D.current = null;
    D.el.root.classList.add('hidden');
    if (G.mode === 'dialogue') G.setMode('play');
    G.emit('dialogue:end', { id: c.id, node: c.nodeId, ctx: c.ctx });
  };

  D.snapshot = function () {
    const c = D.current;
    if (!c) return null;
    return {
      id: c.id, node: c.nodeId, speaker: c.speaker, page: c.page,
      text: c.full, typing: c.typing,
      choices: c.choices.map(ch => G.text(ch.text) + (ch.roll && G.stats ? ' [' + G.stats.describe(ch.roll) + ']' : '')),
      picking: !!c.picking,
      cardSlot: !!c.node.card
    };
  };

  /* ---------- Цикл ---------- */
  G.on('update', dt => {
    const c = D.current;
    if (!c || G.mode !== 'dialogue') return;
    if (c.typing) {
      c.shown = Math.min(c.full.length, c.shown + dt * CPS);
      D.el.text.textContent = c.full.slice(0, Math.floor(c.shown));
      if (c.shown >= c.full.length) finishTyping();
    }
    if (G.input.consume('act')) { D.advance(); return; }
    if (G.input.consume('menu')) {
      // Esc: из выбора карточки назад; закрыть можно только реплику без обязательного выбора
      if (c.picking) { buildChoices(); return; }
      const must = (c.node.choices || []).some(ch => !ch.if || G.cond(ch.if));
      if (!must) D.close(); else if (c.typing) finishTyping();
      return;
    }
    if (!c.typing && !c.picking && c.node.card && lastPage() && G.input.consume('kb')) { D.requestCard(); return; }
    if (c.choices.length) {
      const cols = c.picking ? 3 : 1;
      if (G.input.consume('up')) { c.sel = Math.max(0, c.sel - cols); if (!c.picking) c.sel = (c.sel + c.choices.length) % c.choices.length; markSel(); }
      if (G.input.consume('down')) { c.sel = c.picking ? Math.min(c.choices.length - 1, c.sel + cols) : (c.sel + 1) % c.choices.length; markSel(); }
      if (c.picking && G.input.consume('left')) { c.sel = Math.max(0, c.sel - 1); markSel(); }
      if (c.picking && G.input.consume('right')) { c.sel = Math.min(c.choices.length - 1, c.sel + 1); markSel(); }
      for (let i = 1; i <= 9; i++) if (G.input.consume('n' + i)) {
        if (!c.picking && c.node.card && i === c.choices.length + 1) D.requestCard();
        else D.choose(c.picking ? i : i - 1);
        return;
      }
    } else if (!c.typing && c.node.card && lastPage()) {
      if (G.input.consume('n1')) { D.requestCard(); return; }
    }

  });

  G.on('boot', () => {
    const $ = id => document.getElementById(id);
    D.el = {
      root: $('dialogue'), name: $('dlg-name'), text: $('dlg-text'),
      choices: $('dlg-choices'), more: $('dlg-more'),
      portrait: $('dlg-portrait'), portraitBox: $('dlg-portrait').parentNode
    };
    D.el.root.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      D.advance();
    });
  });
})();
