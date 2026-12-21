/* laptop.js: ноутбук героя. Оболочка в духе старой ОС и шесть приложений:
   ИСУ, my.itmo, LMS, Почта, Чат-форум, Таблица расписания.

   Содержимое приходит из глав: поле laptop главы, см. js/data/README.md.
   Ноутбук показывает все, что накопилось к текущему дню: письма сентября
   лежат в почте и в декабре. Элемент (страница, письмо, сообщение, таблица)
   может дать карточку (card), слух (rumor), проверить слухи (verifies),
   поставить отметку (flag) при первом открытии.

   Письма и заявки собираются из готовых блоков (compose), печатать не нужно.
   Здесь же документы в мире (доска объявлений, силлабусы): поле sources главы. */
(function () {
  'use strict';
  const G = window.G;

  const APPS = [
    { id: 'isu', name: 'ИСУ', title: 'ИСУ ИТМО · личный кабинет', icon: [
      '................', '.......kk.......', '.....kkbbkk.....', '...kkbbbbbbkk...', '.kkbbbbbbbbbbkk.', '.kkkkkkkkkkkkkk.',
      '..kPkkPkkPkkPk..', '..kPkkPkkPkkPk..', '..kPkkPkkPkkPk..', '..kPkkPkkPkkPk..', '..kPkkPkkPkkPk..', '.kkkkkkkkkkkkkk.',
      '.kbbbbbbbbbbbbk.', 'kkkkkkkkkkkkkkkk', '................', '................'] },
    { id: 'myitmo', name: 'my.itmo', title: 'my.itmo', icon: [
      '................', '................', '.kkkkkkkkkkkkkk.', '.kLLLLLLLLLLLLk.', '.kLkkkkLLLLLLLk.', '.kLkyykLkkkkLLk.',
      '.kLkyykLLLLLLLk.', '.kLkkkkLkkkLLLk.', '.kLkllkLLLLLLLk.', '.kLLLLLLLLLLLLk.', '.kiiiiiiiiiiiik.', '.kkkkkkkkkkkkkk.',
      '................', '................', '................', '................'] },
    { id: 'lms', name: 'LMS', title: 'LMS · электронные курсы', icon: [
      '................', '................', '.......kk.......', '.....kkggkk.....', '...kkggggggkk...', '.kkggggggggggkk.',
      '...kkggggggkkk..', '....kkkggkkk.k..', '....kGGkkGGk.k..', '....kGGGGGGk.k..', '....kkGGGGkk.yy.', '......kkkk...yy.',
      '................', '................', '................', '................'] },
    { id: 'mail', name: 'Почта', title: 'Почта', icon: [
      '................', '................', '................', '.kkkkkkkkkkkkkk.', '.kPkPPPPPPPPkPk.', '.kPPkPPPPPPkPPk.',
      '.kPPPkPPPPkPPPk.', '.kPPPPkkkkPPPPk.', '.kPPPkPPPPkPPPk.', '.kPPkPPPPPPkrrk.', '.kPkPPPPPPPPkrk.', '.kkkkkkkkkkkkkk.',
      '................', '................', '................', '................'] },
    { id: 'chat', name: 'Чат-форум', title: 'Чат программы · форум', icon: [
      '................', '................', '..kkkkkkkkkkkk..', '.kyyyyyyyyyyyyk.', '.kyykkkykkkyyyk.', '.kyyyyyyyyyyyyk.',
      '.kyykkkkkykkyyk.', '.kyyyyyyyyyyyyk.', '..kkkkyykkkkkk..', '......kyyk......', '.......kyk......', '........kk......',
      '................', '................', '................', '................'] },
    { id: 'table', name: 'Таблица', title: 'Таблица расписания', icon: [
      '................', '................', '.kkkkkkkkkkkkkk.', '.kGGGGkGGGGkGGk.', '.kkkkkkkkkkkkkk.', '.kPPPPkPPPPkPPk.',
      '.kkkkkkkkkkkkkk.', '.kPPPPkPPPPkrrk.', '.kkkkkkkkkkkkkk.', '.kPPPPkPPPPkPPk.', '.kkkkkkkkkkkkkk.', '................',
      '................', '................', '................', '................'] }
  ];
  const APP = {};
  APPS.forEach(a => { APP[a.id] = a; });

  const L = G.laptop = { APPS, app: null, sel: {}, topic: null, compose: null, note: '', root: null, icons: {} };

  /* ---------- Данные из глав ---------- */
  const visible = it => !it.when || G.cond(it.when);
  L.data = function (app, opts) {
    opts = opts || {};
    const d = { items: [], search: [], compose: [], topics: [], pinned: null, status: 'ok', login: null, table: null, home: null, downPage: null };
    G.chaptersSoFar().forEach(ch => {
      const src = ch.laptop && ch.laptop[app];
      if (!src) return;
      (src.items || []).forEach(it => d.items.push(Object.assign({ chapter: ch.id }, it)));
      (src.search || []).forEach(q => d.search.push(q));
      (src.compose || []).forEach(c => d.compose.push(c));
      if (src.pinned) d.pinned = src.pinned;
      if (src.status) d.status = src.status;
      if (src.login !== undefined) d.login = src.login;
      if (src.home) d.home = src.home;
      if (src.downPage) d.downPage = src.downPage;
      if ((src.table || src.cols) && visible(src.table || src)) d.table = src.table || src;
      (src.topics || []).forEach(t => {
        let topic = d.topics.find(x => x.id === t.id);
        if (!topic) { topic = { id: t.id, name: t.name, about: t.about, items: [] }; d.topics.push(topic); }
        if (t.name) topic.name = t.name;
        (t.items || []).forEach(m => topic.items.push(m.day ? m : Object.assign({ day: ch.day }, m)));
      });
    });
    const ch = G.chapter();
    const cur = ch && ch.laptop && ch.laptop[app];
    if (app === 'lms') d.status = cur && cur.status ? cur.status : 'ok';
    d.items = d.items.filter(visible);
    d.topics.forEach(t => { t.items = t.items.filter(visible); });
    // отправленное письмо пропадает из списка (once: false оставляет), но открытое окно дописывается
    d.compose = d.compose.filter(c => (opts.allCompose && L.compose && L.compose.id === c.id) ||
      (visible(c) && !(c.once !== false && G.state.flags['compose:' + c.id])));
    if (app === 'mail') d.items.reverse();       // новые письма сверху
    return d;
  };
  L.findItem = function (app, id) {
    const d = L.data(app);
    if (d.pinned && d.pinned.id === id) return d.pinned;
    if (d.table && d.table.id === id) return d.table;
    if (d.home && d.home.id === id) return d.home;
    if (d.downPage && d.downPage.id === id) return d.downPage;
    let it = d.items.find(x => x.id === id);
    if (!it) d.topics.forEach(t => { const m = t.items.find(x => x.id === id); if (m) it = m; });
    return it || null;
  };

  /* ---------- Элементы ---------- */
  // Открыть элемент: отметить просмотр, первый раз выполнить flag/give
  L.touch = function (app, it) {
    if (!it || !it.id) return;
    const first = G.markSeen(app + ':' + it.id);
    if (first) {
      if (it.flag) [].concat(it.flag).forEach(f => G.setFlag(f));
      if (it.give) G.apply(it.give);
      if (it.rumorAuto) G.kb.hear(it.rumorAuto);
    }
    G.emit('laptop:item', { app, id: it.id, first });
  };

  function fmt(text) {
    const raw = typeof text === 'function' ? text(G.state, G) : text;
    const paras = [].concat(raw == null ? [] : raw);
    return paras.map(p => '<p>' + G.escape(G.text(p)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>') + '</p>').join('');
  }
  // Кнопки под элементом: в базу знаний, запомнить слух, сверить слух
  function actions(app, it) {
    const s = G.state;
    let h = '';
    [].concat(it.card || []).forEach(cid => {
      const c = G.data.cards[cid];
      if (!c) return;
      h += G.kb.has(cid)
        ? '<span class="itm-have">В базе: «' + G.escape(c.title) + '»</span>'
        : '<button type="button" class="itm-btn card" data-act="card" data-id="' + cid + '" data-src="' + G.escape(it.id) + '">В базу знаний: «' + G.escape(c.title) + '»</button>';
    });
    [].concat(it.rumor || []).forEach(rid => {
      const r = G.data.rumors[rid];
      if (!r || s.rumors[rid]) return;
      h += '<button type="button" class="itm-btn rumor" data-act="rumor" data-id="' + rid + '">Запомнить слух: «' + G.escape(r.title) + '»</button>';
    });
    [].concat(it.verifies || []).forEach(rid => {
      const r = G.data.rumors[rid];
      if (!r || s.rumors[rid] !== 'heard') return;
      h += '<button type="button" class="itm-btn verify" data-act="verify" data-id="' + rid + '" data-src="' + G.escape(it.id) + '">Сверить со слухом: «' + G.escape(r.title) + '»</button>';
    });
    return h ? '<div class="itm-acts">' + h + '</div>' : '';
  }
  L.itemHtml = function (app, it, opts) {
    opts = opts || {};
    return '<div class="itm' + (it.official ? ' official' : '') + '">' +
      (opts.head !== false && (it.title || it.from) ? '<div class="itm-head">' +
        (it.title ? '<b>' + G.escape(G.text(it.title)) + '</b>' : '') +
        (it.from ? '<span class="itm-from">' + G.escape(G.text(it.from)) + '</span>' : '') +
        (it.date ? '<span class="itm-date">' + G.escape(it.date) + '</span>' : '') + '</div>' : '') +
      '<div class="itm-body">' + fmt(it.body) + '</div>' + actions(app, it) + '</div>';
  };

  /* ---------- Приложения ---------- */
  function noteHtml() {
    if (!L.note) return '';
    const n = L.note; L.note = '';
    return '<div class="os-note">' + G.escape(G.text(n)) + '</div>';
  }
  function composeButtons(d) {
    if (!d.compose.length) return '';
    return '<div class="cmp-list">' + d.compose.map(c => '<button type="button" class="itm-btn compose" data-act="compose" data-id="' + c.id + '">' +
      G.escape(c.button || c.title) + '</button>').join('') + '</div>';
  }
  function searchHtml(app, d) {
    if (!d.search.length) return '';
    return '<div class="search"><span class="search-box">Найти в ' + G.escape(APP[app].name) + '…</span>' +
      d.search.map((q, i) => '<button type="button" class="chip" data-act="search" data-i="' + i + '">' + G.escape(q.q) + '</button>').join('') + '</div>';
  }

  // Двухпанельное приложение: навигация слева, содержимое справа (ИСУ, my.itmo, LMS)
  function paneApp(app, d) {
    const list = d.items;
    const selId = L.sel[app];
    const cur = list.find(x => x.id === selId) || null;
    const home = d.home || { id: 'home', title: APP[app].name, body: 'Выберите раздел слева.' };
    return '<div class="pane ' + app + '">' +
      '<nav class="pane-nav">' + list.map(it => '<button type="button" class="nav' + (cur && cur.id === it.id ? ' on' : '') +
        (G.state.seen[app + ':' + it.id] ? '' : ' new') + '" data-act="item" data-id="' + it.id + '">' + G.escape(G.text(it.nav || it.title)) + '</button>').join('') + '</nav>' +
      '<div class="pane-main">' + searchHtml(app, d) + composeButtons(d) + noteHtml() +
      L.itemHtml(app, cur || home) + '</div></div>';
  }

  const R = {};
  R.isu = function (d) {
    if (d.login && !G.cond(d.login.need)) {
      return '<div class="login"><div class="login-card"><div class="login-logo">ITMO ID</div>' +
        '<div class="login-field"><span>Логин</span><i>из письма</i></div><div class="login-field"><span>Пароль</span><i>из письма</i></div>' +
        '<p class="login-tip">' + G.escape(G.text(d.login.hint || 'Логин и пароль приходят письмом.')) + '</p>' +
        '<button type="button" class="itm-btn primary" data-act="open-app" data-app="mail">Открыть почту</button></div></div>';
    }
    return paneApp('isu', d);
  };
  R.myitmo = d => paneApp('myitmo', d);
  R.lms = function (d) {
    if (d.status === 'down') {
      const page = d.downPage || { id: 'lms-down', title: '502 Bad Gateway', body: 'Сервер временно не может обработать запрос. Попробуйте позже.' };
      L.touch('lms', page);
      return '<div class="lms-down"><div class="err-code">502</div>' + composeButtons(d) + noteHtml() + L.itemHtml('lms', page) +
        '<button type="button" class="itm-btn" data-act="lms-refresh">Обновить страницу</button></div>';
    }
    return paneApp('lms', d);
  };
  R.mail = function (d) {
    const selId = L.sel.mail;
    const cur = d.items.find(x => x.id === selId);
    return '<div class="mail">' +
      '<div class="mail-tools">' + composeButtons(d) + '</div>' + noteHtml() +
      '<div class="mail-split"><ul class="mail-list">' + (d.items.length ? d.items.map(it => '<li><button type="button" class="mrow' +
        (cur && cur.id === it.id ? ' on' : '') + (G.state.seen['mail:' + it.id] ? '' : ' unread') + '" data-act="item" data-id="' + it.id + '">' +
        '<span class="m-from">' + G.escape(G.text(it.from || '')) + '</span><span class="m-subj">' + G.escape(G.text(it.title || '')) + '</span>' +
        '<span class="m-date">' + G.escape(it.date || '') + '</span></button></li>').join('') : '<li class="muted">Писем нет.</li>') + '</ul>' +
      '<div class="mail-read">' + (cur ? L.itemHtml('mail', cur) : '<p class="muted">Выберите письмо.</p>') + '</div></div></div>';
  };
  R.chat = function (d) {
    const topics = d.topics;
    if (!L.topic) L.topic = (topics.find(t => t.id === 'flood') || topics[topics.length - 1] || { id: 'pinned' }).id;
    let main = '';
    if (L.topic === 'pinned' && d.pinned) {
      L.touch('chat', d.pinned);
      main = '<div class="topic-head">Закреп</div>' + L.itemHtml('chat', Object.assign({ official: true }, d.pinned));
    } else {
      const t = topics.find(x => x.id === L.topic);
      if (t) {
        G.markSeen('chat:topic:' + t.id);
        // первое непрочитанное сообщение: к нему прокрутится лента при открытии темы
        const firstNew = t.items.find(m => !G.state.seen['chat:' + m.id]);
        const opening = L._topicJump === t.id || L._topicJump === '*';
        if (opening) L._jumpTo = firstNew ? firstNew.id : (t.items.length ? t.items[t.items.length - 1].id : null);
        L._topicJump = null;
        // сообщения отмечаются прочитанными один раз, при открытии темы, а не при каждой перерисовке
        if (opening || L._touchTopic !== t.id) { t.items.forEach(m => L.touch('chat', m)); L._touchTopic = t.id; }
        // сообщения прошлых месяцев свернуты: читать заново весь сентябрь в декабре не нужно
        const old = t.items.filter(m => m.day < G.state.day), fresh = t.items.filter(m => !(m.day < G.state.day));
        const showOld = !!(L.showOld && L.showOld[t.id]) || !fresh.length;
        const msgHtml = m => '<div class="msg' + (m.official ? ' official' : '') + (m.day < G.state.day ? ' old' : '') + '" data-msg="' + G.escape(m.id || '') + '">' +
            '<div class="msg-head"><b>' + G.escape(G.text(m.from || 'Однокурсник')) + '</b><span>' + G.escape(m.date || m.time || '') + '</span></div>' +
            '<div class="msg-body">' + fmt(m.body) + '</div>' + actions('chat', m) + '</div>';
        main = '<div class="topic-head">' + G.escape(t.name) + (t.about ? '<span>' + G.escape(t.about) + '</span>' : '') + '</div>' +
          (old.length && !showOld ? '<button type="button" class="itm-btn ghost msg-older" data-act="older" data-id="' + t.id + '">Ранее: ' + old.length + ' сообщ. за прошлые месяцы, показать</button>' : '') +
          '<div class="msgs">' + (showOld ? old.map(msgHtml).join('') : '') + fresh.map(msgHtml).join('') + '</div>';
      }
    }
    return '<div class="chat"><nav class="topics">' +
      (d.pinned ? '<button type="button" class="topic pin' + (L.topic === 'pinned' ? ' on' : '') + '" data-act="topic" data-id="pinned">Закреп</button>' : '') +
      topics.map(t => '<button type="button" class="topic' + (L.topic === t.id ? ' on' : '') + (G.state.seen['chat:topic:' + t.id] ? '' : ' new') +
        '" data-act="topic" data-id="' + t.id + '"># ' + G.escape(t.name) + '<i>' + (t.items.filter(m => !(m.day < G.state.day)).length || t.items.length) + '</i></button>').join('') +
      '</nav><div class="chat-main">' + composeButtons(d) + noteHtml() + main + '</div></div>';
  };
  R.table = function (d) {
    const t = d.table;
    if (!t) return '<p class="muted">Таблица пока пустая.</p>';
    L.touch('table', t);
    return '<div class="sheet"><div class="sheet-bar"><b>' + G.escape(t.title || 'Расписание') + '</b><span>' + G.escape(t.updated || '') + '</span></div>' +
      composeButtons(d) + noteHtml() +
      '<div class="sheet-scroll"><table><thead><tr><th></th>' + (t.cols || []).map((c, i) => '<th>' + String.fromCharCode(65 + i) + '<small>' + G.escape(c) + '</small></th>').join('') + '</tr></thead><tbody>' +
      (t.rows || []).map((r, ri) => {
        const cells = Array.isArray(r) ? r : r.cells;
        const changed = Array.isArray(r) ? [] : [].concat(r.changed || []);
        return '<tr><th>' + (ri + 1) + '</th>' + cells.map((c, ci) => '<td class="' + (changed.indexOf(ci) >= 0 ? 'chg' : '') + '"' +
          (changed.indexOf(ci) >= 0 && r.note ? ' title="' + G.escape(r.note) + '"' : '') + '>' + G.escape(G.text(c)) +
          (changed.indexOf(ci) >= 0 && r.note ? '<em>' + G.escape(r.note) + '</em>' : '') + '</td>').join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      (t.body ? '<div class="sheet-note">' + fmt(t.body) + '</div>' : '') + actions('table', t) + '</div>';
  };

  /* ---------- Письма из блоков ---------- */
  function needLabel(need) {
    const m = typeof need === 'string' && need.match(/^card:(.+)$/);
    if (m && G.data.cards[m[1]]) return 'нужна карточка «' + G.data.cards[m[1]].title + '»';
    return 'пока недоступно';
  }
  function composeTpl() {
    if (!L.compose) return null;
    const app = L.compose.app;
    return (L.data(app, { allCompose: true }).compose.find(c => c.id === L.compose.id)) || null;
  }
  function composeHtml() {
    const tpl = composeTpl(), c = L.compose;
    if (!tpl) { L.compose = null; return ''; }
    const picks = c.picks;
    const allPicked = tpl.blocks.every((b, i) => picks[i] != null);
    // заглушка помечается флагом, текст письма всегда экранируется
    const preview = tpl.blocks.map((b, i) => picks[i] != null ? G.text(b.options[picks[i]].preview || b.options[picks[i]].text) : { ph: true, html: '<span class="ph">' + G.escape(b.label) + '</span>' });
    return '<div class="compose">' +
      '<div class="cmp-head"><b>' + G.escape(tpl.title) + '</b>' + (tpl.to ? '<span>Кому: ' + G.escape(G.text(tpl.to)) + '</span>' : '') + '</div>' +
      tpl.blocks.map((b, bi) => '<div class="cmp-block"><div class="cmp-label">' + G.escape(b.label) + '</div><div class="cmp-opts">' +
        b.options.map((o, oi) => {
          const locked = o.need && !G.cond(o.need);
          return '<button type="button" class="opt' + (picks[bi] === oi ? ' on' : '') + (locked ? ' locked' : '') + '"' + (locked ? ' disabled' : '') +
            ' data-act="pick" data-b="' + bi + '" data-o="' + oi + '">' + G.escape(G.text(o.text)) +
            (locked ? '<small>' + G.escape(o.lockText || needLabel(o.need)) + '</small>' : '') + '</button>';
        }).join('') + '</div></div>').join('') +
      '<div class="cmp-preview">' + preview.map(p => p.ph ? p.html : G.escape(p)).join('<br>') + '</div>' +
      (c.result ? '<div class="cmp-result ' + (c.result.ok ? 'ok' : 'bad') + '">' + G.escape(G.text(c.result.text)) + '</div>' : '') +
      '<div class="cmp-foot"><button type="button" class="itm-btn ghost" data-act="compose-back">' + (c.result && c.result.ok ? 'Готово' : 'Отмена') + '</button>' +
      (c.result && c.result.ok ? '' : '<button type="button" class="itm-btn primary" data-act="send"' + (allPicked ? '' : ' disabled') + '>Отправить</button>') +
      '</div></div>';
  }
  L.startCompose = function (id, app) {
    L.compose = { id, app: app || L.app, picks: {}, result: null };
    L.render();
  };
  L.pick = function (b, o) {
    const tpl = composeTpl();
    if (!tpl) return false;
    const opt = tpl.blocks[b] && tpl.blocks[b].options[o];
    if (!opt || (opt.need && !G.cond(opt.need))) return false;
    L.compose.picks[b] = o;
    L.compose.result = null;
    L.render();
    return true;
  };
  L.send = function () {
    const tpl = composeTpl(), c = L.compose;
    if (!tpl || !tpl.blocks.every((b, i) => c.picks[i] != null)) return null;
    const chosen = tpl.blocks.map((b, i) => b.options[c.picks[i]]);
    // Письмо уходит 15 минут. Сроки поручений проверяются после того, как письмо
    // засчитано: отправленное в 13:50 при сроке 14:00 успевает (success-функция
    // все равно видит время доставки и может решить иначе, как письмо в декабре).
    G.quests.hold = true;
    let bad;
    try {
      G.time.spend(G.time.COST.send, 'письмо');
      chosen.forEach(o => { if (o.give) G.apply(o.give); });
      bad = chosen.find(o => o.ok === false);
      if (!bad) {
        G.setFlag('compose:' + tpl.id);
        G.apply(tpl.success);
        c.result = { ok: true, text: G.text(tpl.successText || 'Отправлено.') };
      } else {
        G.apply(tpl.failure);
        c.result = { ok: false, text: G.text(bad.why || tpl.failText || 'Что-то в письме не так. Попробуй собрать иначе.') };
      }
      G.emit('compose:send', { id: tpl.id, app: c.app, ok: !bad });
    } finally {
      G.quests.hold = false;
    }
    G.quests.checkDeadlines();
    L.render();
    return !bad;
  };

  /* ---------- Оболочка ---------- */
  function iconUrl(app) {
    if (!L.icons[app.id] && G.render.mapToCanvas) L.icons[app.id] = G.render.mapToCanvas(app.icon).toDataURL();
    return L.icons[app.id] || '';
  }
  L.render = function () {
    const root = L.root;
    if (!root) return;
    const scroll = root.querySelector('.win-body') ? root.querySelector('.win-body').scrollTop : 0;
    const a = L.app && APP[L.app];
    let body = '';
    if (a) {
      // письмо из блоков открывается в том приложении, где лежит его кнопка
      body = L.compose ? composeHtml() : '';
      if (!body) body = R[a.id](L.data(a.id));
    }
    root.innerHTML =
      '<div class="os-screen">' +
      '<div class="os-desk">' + APPS.map(x => '<button type="button" class="os-icon' + (L.app === x.id ? ' on' : '') + '" data-act="open-app" data-app="' + x.id + '">' +
        '<img alt="" src="' + iconUrl(x) + '"><span>' + G.escape(x.name) + '</span></button>').join('') + '</div>' +
      (a ? '<div class="os-win app-' + a.id + '"><div class="win-bar"><img alt="" src="' + iconUrl(a) + '"><b>' + G.escape(a.title) + '</b>' +
        '<span class="win-btns"><i>_</i><i>□</i><button type="button" data-act="close-app" aria-label="Закрыть приложение">×</button></span></div>' +
        '<div class="win-body">' + body + '</div></div>'
        : '<div class="os-wall"><div class="os-wall-logo">УЧЕБА 95</div><p>Все сервисы университета в одном ноутбуке. Каждое приложение отнимает немного времени.</p></div>') +
      '</div>' +
      '<div class="os-bar"><span class="os-start">Учеба</span><span class="os-tasks">' + (a ? '<span class="task">' + G.escape(a.name) + '</span>' : '') + '</span>' +
      '<span class="os-clock">' + G.fmtTime(G.state.time) + ' МСК</span></div>';
    const wb = root.querySelector('.win-body');
    if (wb && L._keepScroll) wb.scrollTop = scroll;
    L._keepScroll = false;
    if (wb && L._jumpTo) {
      const m = root.querySelector('.msg[data-msg="' + L._jumpTo + '"]');
      if (m) {
        const prev = m.previousElementSibling;   // одно прочитанное сообщение сверху для контекста
        wb.scrollTop = Math.max(0, wb.scrollTop + (prev || m).getBoundingClientRect().top - wb.getBoundingClientRect().top - 8);
        m.classList.add('first-new');
      }
    }
    L._jumpTo = null;
  };

  L.open = function (app) {
    if (!L.root) {
      L.root = document.createElement('div');
      L.root.className = 'os';
      L.root.addEventListener('click', onClick);
    }
    L.app = null; L.compose = null; L.note = '';
    G.ui.openPanel('Ноутбук · ' + G.state.hero.name, L.root, { kind: 'laptop', onClose: () => { L.app = null; L.compose = null; } });
    if (app) L.openApp(app); else L.render();
    G.emit('laptop:open', { app: app || null });
  };

  L.openApp = function (app) {
    if (!APP[app]) throw new Error('нет приложения ' + app);
    if (document.getElementById('panel').dataset.kind !== 'laptop' || G.mode !== 'panel') return L.open(app);
    // повторный клик по открытому приложению: без траты времени и без сброса черновика
    if (L.app === app) {
      if (L.compose && L.compose.result && L.compose.result.ok) L.compose = null;   // отправленное письмо закрывается
      L.render();
      return;
    }
    L.app = app; L.compose = null; L.topic = null; L._topicJump = '*'; L._touchTopic = null;
    G.time.spend(G.time.COST.app, 'ноутбук');
    G.markSeen('app:' + app);
    G.emit('laptop:open', { app });
    L.render();
  };

  L.selectItem = function (id) {
    const app = L.app;
    const it = L.findItem(app, id);
    if (!it) return false;
    L.sel[app] = id;
    L.touch(app, it);
    L.render();
    return true;
  };

  function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act, id = b.dataset.id;
    const srcLabel = () => (APP[L.app] ? APP[L.app].name : 'ноутбук');
    switch (act) {
      case 'open-app': L.openApp(b.dataset.app); break;
      case 'close-app': L.app = null; L.compose = null; L.render(); break;
      case 'item': L.selectItem(id); break;
      case 'topic': L.topic = id; L._topicJump = id; L.render(); break;
      case 'older': L.showOld = L.showOld || {}; L.showOld[id] = true; L._keepScroll = true; L.render(); break;
      case 'card': L._keepScroll = true; G.kb.add(id, srcLabel()); L.render(); break;
      case 'rumor': L._keepScroll = true; G.kb.hear(id); L.render(); break;
      case 'verify': L._keepScroll = true; G.kb.verify(id, srcLabel()); L.render(); break;
      case 'search': {
        const d = L.data(L.app), q = d.search[+b.dataset.i];
        G.time.spend(G.time.COST.search, 'поиск');
        G.emit('laptop:search', { app: L.app, q: q.q });
        if (q.item && L.findItem(L.app, q.item)) { L.note = 'Найдено: ' + q.q; L.selectItem(q.item); }
        else { L.note = q.none || 'По запросу «' + q.q + '» ничего не найдено.'; L.render(); }
        break;
      }
      case 'isu-login': {
        const d = L.data('isu');
        L.note = (d.login && d.login.text) || 'Неверный логин или пароль.';
        L.render();
        break;
      }
      case 'lms-refresh': {
        G.time.spend(G.time.COST.search, 'LMS');
        const n = (G.state.flags['lms:refresh'] || 0) + 1;
        G.setFlag('lms:refresh', n);
        const jokes = ['Страница обновлена. Ошибка тоже обновлена.', 'Сервер думает. Сервер передумал.', 'Обновлений: ' + n + '. LMS ценит ваше упорство.'];
        L.note = jokes[(n - 1) % jokes.length];
        L.render();
        break;
      }
      case 'compose': L.startCompose(id); break;
      case 'compose-back': L.compose = null; L.render(); break;
      case 'pick': L._keepScroll = true; L.pick(+b.dataset.b, +b.dataset.o); break;
      case 'send': L._keepScroll = true; L.send(); break;
    }
  }

  G.on('time:change', () => {
    if (L.root && document.getElementById('panel').dataset.kind === 'laptop') {
      const c = L.root.querySelector('.os-clock');
      if (c) c.textContent = G.fmtTime(G.state.time) + ' МСК';
    }
  });

  G.defineAction('laptop', () => L.open());
  // выделение и открытая тема не переживают академ, загрузку и новую игру
  ['game:new', 'game:load'].forEach(ev => G.on(ev, () => { L.sel = {}; L.topic = null; L.app = null; L.compose = null; L._touchTopic = null; L.showOld = {}; }));

  /* ---------- Документы в мире ----------
     В главе: sources: { board: элемент, syllabi: элемент, ... }. Ключ: id действия
     объекта из rooms.js. Документ открывается окном и работает как элемент ноутбука
     (карточка, слух, проверка слуха). Если у текущей главы документа нет, берется
     последний из прошлых глав, иначе остается заглушка комнаты. */
  L.source = function (actionId) {
    let found = null;
    G.chaptersSoFar().forEach(ch => { const it = ch.sources && ch.sources[actionId]; if (it && visible(it)) found = it; });
    return found;
  };
  L.openDoc = function (it) {
    const wrap = document.createElement('div');
    wrap.className = 'doc';
    const draw = () => { wrap.innerHTML = L.itemHtml('doc', it, { head: false }); };
    L.touch('doc', it);
    draw();
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'card') G.kb.add(b.dataset.id, it.title);
      if (b.dataset.act === 'rumor') G.kb.hear(b.dataset.id);
      if (b.dataset.act === 'verify') G.kb.verify(b.dataset.id, it.title);
      draw();
    });
    G.ui.openPanel(G.text(it.title || 'Документ'), wrap, { kind: 'doc' });
  };
  const wrapped = {};
  function wrapSource(k) {
    if (wrapped[k]) return;
    wrapped[k] = true;
    const stub = G.data.actions[k];
    G.defineAction(k, (o, s, g) => {
      const it = L.source(k);
      if (it) L.openDoc(it); else if (stub) stub(o, s, g);
    });
  }
  G.on('chapter:register', ch => Object.keys(ch.sources || {}).forEach(wrapSource));
})();
