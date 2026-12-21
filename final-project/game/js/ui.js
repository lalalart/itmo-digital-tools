/* ui.js: титульный экран, HUD, подсказки, название комнаты, общая панель
   (меню, журнал, база знаний). Ноутбук и база знаний этапа 2 открываются
   через ту же панель: G.ui.openPanel(...). */
(function () {
  'use strict';
  const G = window.G;
  const U = G.ui = { el: {} };
  const $ = id => document.getElementById(id);

  /* ---------- HUD ---------- */
  U.renderHUD = function () {
    const s = G.state, el = U.el;
    el.day.innerHTML = 'День ' + s.day + ' <span>' + G.escape(G.CHAPTERS[s.day - 1] || '') + '</span>';
    el.time.textContent = G.fmtTime(s.time) + ' МСК';
    const room = G.world.rt && G.world.rt.def;
    el.room.textContent = room ? room.name : '';
    el.stats.innerHTML = G.STATS.map(st => {
      const v = s.stats[st.id];
      const pct = Math.round(100 * v / G.STAT_MAX);
      return '<div class="stat" title="' + st.name + ': ' + v + ' из ' + G.STAT_MAX + '" style="--c:' + st.color + '">' +
        '<span class="lbl">' + st.short + '</span><span class="bar"><i style="width:' + pct + '%"></i></span><span class="val">' + v + '</span></div>';
    }).join('');
  };
  ['stats:change', 'time:change', 'room:enter', 'day:change', 'game:start'].forEach(ev => G.on(ev, () => U.renderHUD()));
  // полоска характеристики вспыхивает при изменении: видно, что Нервы просели
  G.on('stats:change', e => {
    if (G.loading || e.to === e.from) return;
    const i = G.STATS.findIndex(st => st.id === e.id);
    const el = U.el.stats && U.el.stats.children[i];
    if (el) el.classList.add(e.to > e.from ? 'flash-up' : 'flash-down');
  });

  /* ---------- Подсказка «E» ---------- */
  U.renderHint = function () {
    const t = G.world.target, h = U.el.hint;
    if (!t || G.mode !== 'play') { h.classList.add('hidden'); return; }
    const verb = t.type === 'npc' ? 'Поговорить: ' : '';
    h.innerHTML = '<span class="cap">E</span>' + G.escape(verb + t.label);
    h.classList.remove('hidden');
  };
  G.on('target', () => U.renderHint());
  G.on('mode', () => {
    U.renderHint();
    const playing = ['play', 'dialogue', 'panel', 'transition', 'roll'].includes(G.mode);
    U.el.hud.classList.toggle('hidden', !playing);
    U.el.keys.classList.toggle('hidden', G.mode !== 'play');
  });

  /* ---------- Название комнаты ---------- */
  let bannerTimer = 0;
  G.on('dialogue:open', () => U.el.banner.classList.remove('show'));
  G.on('room:enter', e => {
    const def = G.data.rooms[e.to];
    const b = U.el.banner;
    b.innerHTML = '<b>' + G.escape(def.name) + '</b>' + (def.subtitle ? '<span>' + G.escape(def.subtitle) + '</span>' : '');
    b.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove('show'), 1800);
  });

  /* ---------- Всплывающие сообщения ----------
     G.ui.toast('В базе знаний: «Номер ИСУ»', 'card'). Виды: card, rumor, quest,
     step, npc, build, up, down. Одновременно видно не больше четырех. */
  U.toast = function (text, kind) {
    const box = U.el.toasts;
    if (!box || G.mode === 'title') return;
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' t-' + kind : '');
    t.textContent = text;
    box.appendChild(t);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  };

  /* ---------- Панель ---------- */
  let panelClose = null;
  U.openPanel = function (title, html, opts) {
    opts = opts || {};
    U.el.panelTitle.textContent = title;
    const body = U.el.panelBody;
    if (typeof html === 'string') body.innerHTML = html;
    else { body.innerHTML = ''; body.appendChild(html); }
    U.el.panel.classList.remove('hidden');
    U.el.panel.dataset.kind = opts.kind || '';
    panelClose = opts.onClose || null;
    G.setMode('panel');
    G.emit('panel:open', { kind: opts.kind || '', title });
    return body;
  };
  U.closePanel = function () {
    if (U.el.panel.classList.contains('hidden')) return;
    U.el.panel.classList.add('hidden');
    const kind = U.el.panel.dataset.kind;
    const cb = panelClose; panelClose = null;
    if (G.mode === 'panel') G.setMode('play');
    if (cb) cb();
    G.emit('panel:close', { kind });
  };

  // Заглушки, которые этап 2 заменит: G.ui.journal = function () {...}
  U.journal = function () {
    U.openPanel('Журнал', '<p class="muted">Поручений пока нет. Они появятся утром, когда семестр начнется всерьез.</p>', { kind: 'journal' });
  };
  U.kb = function () {
    U.openPanel('База знаний', '<p class="muted">Полки пустые. Факт попадает сюда только после проверки по источнику: силлабусу, объявлению, ведомости или сервису.</p>', { kind: 'kb' });
  };
  U.menu = function () {
    const wrap = document.createElement('div');
    wrap.className = 'menu';
    const sound = G.sfx && G.sfx.enabled();
    const months = [[2, 'октябрь'], [3, 'ноябрь'], [4, 'декабрь'], [5, 'январь']];
    wrap.innerHTML =
      '<button type="button" data-a="resume">Продолжить</button>' +
      '<button type="button" data-a="sound" class="ghost">' + (sound ? 'Звук: включен' : 'Звук: выключен') + '</button>' +
      '<button type="button" data-a="restart" class="ghost">Начать заново</button>' +
      '<h3>Управление</h3><div class="key-list">' +
        '<span><b class="cap">WASD</b> или <b class="cap">стрелки</b> ходить</span>' +
        '<span><b class="cap">E</b> или <b class="cap">пробел</b> действие</span>' +
        '<span><b class="cap">J</b> журнал</span>' +
        '<span><b class="cap">K</b> база знаний</span>' +
        '<span><b class="cap">Esc</b> меню</span>' +
        '<span>в диалоге: <b class="cap">1</b><b class="cap">2</b><b class="cap">3</b> ответ, <b class="cap">K</b> показать карточку</span>' +
      '</div>' +
      '<h3>Сразу к месяцу</h3><p class="muted small">Для тех, у кого мало времени: игра начнется с выбранного месяца, карточки прошлых месяцев сразу будут в базе знаний. Текущий прогресс пропадет.</p>' +
      '<div class="menu-months">' + months.map(m => '<button type="button" class="ghost" data-a="jump" data-day="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>';
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      const a = b && b.dataset.a;
      if (a === 'resume') U.closePanel();
      if (a === 'sound' && G.sfx) { const on = G.sfx.toggle(); b.textContent = on ? 'Звук: включен' : 'Звук: выключен'; }
      if (a === 'restart') {
        if (b.dataset.sure) { U.closePanel(); G.emit('game:restart'); U.showTitle(); }
        else { b.dataset.sure = '1'; b.textContent = 'Точно? Прогресс пропадет'; }
      }
      if (a === 'jump') {
        if (b.dataset.sure) { U.closePanel(); G.day.jump(+b.dataset.day); }
        else { [...wrap.querySelectorAll('[data-a=jump]')].forEach(x => { delete x.dataset.sure; x.textContent = months.find(m => m[0] === +x.dataset.day)[1]; });
          b.dataset.sure = '1'; b.textContent = 'Точно, ' + b.textContent + '?'; }
      }
    });
    U.openPanel('Меню', wrap, { kind: 'menu' });
  };

  /* ---------- Титульный экран ---------- */
  U.showTitle = function () {
    G.dialogue.close();
    U.el.title.classList.remove('hidden');
    const hasSave = !!(G.save && G.save.has && G.save.has());
    U.el.cont.classList.toggle('hidden', !hasSave);
    U.el.form.classList.toggle('has-save', hasSave);
    U.el.start.textContent = 'Начать семестр';
    delete U.el.start.dataset.sure;
    // портреты жителей над заголовком
    const faces = document.getElementById('title-faces');
    if (faces && !faces.children.length && G.portraits) {
      ['cat', 'keeper', 'manager', 'hero', 'canon', 'jam'].forEach(id => {
        const c = G.portraits[id];
        if (!c) return;
        const img = document.createElement('img');
        img.alt = ''; img.src = c.toDataURL(); img.style.background = c.bg;
        faces.appendChild(img);
      });
    }
    G.setMode('title');
    // есть сохранение: Enter продолжает, новая игра требует подтверждения
    setTimeout(() => (hasSave ? U.el.cont : U.el.name).focus(), 50);
  };
  U.hideTitle = function () { U.el.title.classList.add('hidden'); U.el.name.blur(); };

  /* ---------- Цикл: клавиши интерфейса ---------- */
  G.on('update', () => {
    if (G.mode === 'play') {
      if (G.input.consume('journal')) U.journal();
      else if (G.input.consume('kb')) U.kb();
      else if (G.input.consume('menu')) U.menu();
    } else if (G.mode === 'panel') {
      if (G.input.consume('menu')) U.closePanel();
      else if (U.el.panel.dataset.kind === 'journal' && G.input.consume('journal')) U.closePanel();
      else if (U.el.panel.dataset.kind === 'kb' && G.input.consume('kb')) U.closePanel();
    }
  });

  G.on('boot', () => {
    U.el = {
      hud: $('hud'), day: $('hud-day'), time: $('hud-time'), room: $('hud-room'), stats: $('hud-stats'),
      hint: $('hint'), keys: $('keys'), banner: $('banner'),
      panel: $('panel'), panelTitle: $('panel-title'), panelBody: $('panel-body'),
      title: $('title'), name: $('hero-name'), cont: $('title-continue'), toasts: $('toasts'),
      form: $('title-form'), start: $('title-start')
    };
    $('panel-close').addEventListener('click', () => U.closePanel());
    U.el.panel.addEventListener('mousedown', e => { if (e.target === U.el.panel) U.closePanel(); });
    $('title-form').addEventListener('submit', e => {
      e.preventDefault();
      if (G.save && G.save.has && G.save.has() && !U.el.start.dataset.sure) {
        U.el.start.dataset.sure = '1';
        U.el.start.textContent = 'Точно? Сохранение пропадет';
        return;
      }
      U.hideTitle();
      G.startNewGame(U.el.name.value);
    });
    U.el.cont.addEventListener('click', () => { U.hideTitle(); if (G.save && G.save.load) G.save.load(); });
    U.renderHUD();
  });
  G.on('ready', () => U.showTitle());
})();
