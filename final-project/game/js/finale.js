/* finale.js: сессия, зачетка, шпаргалка.

   В январе (день 5) комиссия в аудитории 4208 задает вопросы-ситуации.
   Ответ на каждый: карточка из базы знаний. Вопросы собираются из поля
   session всех глав по порядку дней (сейчас все восемь живут в 05-jan.js),
   в сессию идут до восьми. Состав комиссии и вступление: поля commission
   и sessionIntro главы января.
     session: [{ id, text, accept: ['card-id'], partial: ['card-id'], right, half, wrong }]
   Итог по шкале ИТМО: меньше 60 FX, 60–67 E, 68–74 D, 75–83 C, 84–90 B, 91+ A.
   FX дает одну пересдачу: только вопросы, где ответ не засчитан.
   После сессии экран шпаргалки: собранные карточки с настоящими адресами
   сервисов и скачивание файлом (HTML или Markdown) через Blob. */
(function () {
  'use strict';
  const G = window.G;
  const F = G.finale = { MAX: 8, view: 'intro', root: null };

  G.grade = function (score) {
    if (score >= 91) return { letter: 'A', word: 'отлично' };
    if (score >= 84) return { letter: 'B', word: 'хорошо' };
    if (score >= 75) return { letter: 'C', word: 'хорошо' };
    if (score >= 68) return { letter: 'D', word: 'удовлетворительно' };
    if (score >= 60) return { letter: 'E', word: 'удовлетворительно' };
    return { letter: 'FX', word: 'не сдано' };
  };

  F.questions = function () {
    const list = [];
    G.chapterList().forEach(ch => (ch.session || []).forEach(q => list.push(Object.assign({ chapter: ch.id }, q))));
    return list.slice(0, F.MAX);
  };
  const qById = id => F.questions().find(q => q.id === id);

  /* ---------- Ход сессии ---------- */
  F.start = function () {
    const s = G.state;
    const qs = F.questions();
    if (!s.finale || s.finale.done) s.finale = { active: true, attempt: 1, i: 0, order: qs.map(q => q.id), answers: {}, done: false, score: 0, grade: null };
    s.finale.active = true;
    G.dialogue.close();
    const f = s.finale;
    // вернулись к комиссии: после FX сразу к зачетке с пересдачей, посреди билетов к текущему
    F.view = !f.order.length ? 'empty' : f.i >= f.order.length ? 'grade' : f.i > 0 ? 'q' : 'intro';
    F.open();
    G.emit('finale:start', { questions: s.finale.order.length });
  };
  F.open = function () {
    if (!F.root) {
      F.root = document.createElement('div');
      F.root.className = 'finale';
      F.root.addEventListener('click', onClick);
    }
    G.ui.openPanel('Сессия · январь', F.root, { kind: 'finale', onClose: () => {
      if (G.state.finale) G.state.finale.active = false;
    } });
    F.render();
  };

  function points(q, cardId) {
    if (!cardId) return { pts: 0, verdict: 'skip' };
    if (G.data.rumors[cardId]) return { pts: 0, verdict: 'rumor' };
    if ([].concat(q.accept || []).indexOf(cardId) >= 0) return { pts: 1, verdict: 'right' };
    if ([].concat(q.partial || []).indexOf(cardId) >= 0) return { pts: 0.5, verdict: 'half' };
    return { pts: 0, verdict: 'wrong' };
  }

  F.answer = function (cardId) {
    const f = G.state.finale;
    if (!f || !f.active || F.view !== 'q') return null;
    const q = qById(f.order[f.i]);
    const r = points(q, cardId);
    const prev = f.answers[q.id];
    if (!prev || r.pts >= prev.pts) f.answers[q.id] = { card: cardId || null, pts: r.pts, verdict: r.verdict, attempt: f.attempt };
    if (r.verdict === 'rumor' && G.state.stats.HT > 1) G.addStat('HT', -1);
    F.last = { q, verdict: r.verdict, card: cardId };
    G.emit('finale:answer', { id: q.id, card: cardId, verdict: r.verdict });
    F.view = 'feedback';
    F.render();
    return r.verdict;
  };
  F.next = function () {
    const f = G.state.finale;
    f.i++;
    if (f.i >= f.order.length) F.finish(); else { F.view = 'q'; F.render(); }
  };
  F.score = function () {
    const qs = F.questions(), f = G.state.finale;
    if (!qs.length) return 0;
    const sum = qs.reduce((a, q) => a + ((f.answers[q.id] && f.answers[q.id].pts) || 0), 0);
    return Math.round(100 * sum / qs.length);
  };
  F.finish = function () {
    const f = G.state.finale;
    f.score = F.score();
    f.grade = G.grade(f.score).letter;
    F.view = 'grade';
    if (f.grade !== 'FX' || f.attempt >= 2) { f.done = true; f.active = false; if (G.save) G.save.write(); }
    G.emit('finale:grade', { score: f.score, grade: f.grade, attempt: f.attempt });
    F.render();
  };
  F.retake = function () {
    const f = G.state.finale;
    f.attempt = 2;
    f.order = F.questions().filter(q => !(f.answers[q.id] && f.answers[q.id].verdict === 'right')).map(q => q.id);
    f.i = 0;
    F.view = f.order.length ? 'q' : 'grade';
    F.render();
  };

  /* ---------- Отрисовка ---------- */
  // 12,5 балла за вопрос из восьми: дробь пишем с запятой, без округления
  const ptsLabel = x => Math.abs(x - Math.round(x)) < 0.01 ? String(Math.round(x)) : (Math.round(x * 100) / 100).toString().replace('.', ',');
  const faceUrl = {};
  function portrait(id) {
    const c = G.portraits && G.portraits[id];
    if (c && !faceUrl[id]) faceUrl[id] = c.toDataURL();
    return c ? '<img class="fin-face" alt="" src="' + faceUrl[id] + '" style="--pbg:' + (c.bg || '#eae3d2') + '">' : '';
  }
  const examChapter = () => G.chapter(5) || {};
  function commission() {
    const ids = examChapter().commission || ['keeper', 'canon', 'jam'];
    return '<div class="fin-board">' + ids.map(id =>
      '<figure>' + portrait(id) + '<figcaption>' + G.escape((G.data.npcs[id] || {}).name || '') + '</figcaption></figure>').join('') + '</div>';
  }
  // Карточки сгруппированы по полкам, верхняя полоса в цвет полки; «не знаю» первым
  function answersList() {
    const s = G.state;
    const cards = s.cards.map(id => G.data.cards[id]).filter(Boolean);
    const rumors = Object.keys(s.rumors).filter(id => s.rumors[id] === 'heard').map(id => G.data.rumors[id]).filter(Boolean);
    const by = {};
    cards.forEach(c => { (by[c.shelf || 'Разное'] = by[c.shelf || 'Разное'] || []).push(c); });
    const color = id => (G.dialogue.shelfColor ? G.dialogue.shelfColor(id) : 'var(--blue)');
    return '<div class="fin-answers">' +
      '<button type="button" class="fin-card skip" data-act="answer" data-id=""><b>Честно сказать «не знаю»</b><span>0 баллов, зато без вранья</span></button>' +
      Object.keys(by).map(sh => '<div class="fin-shelf">' + G.escape(sh) + '</div>' +
        by[sh].map(c => '<button type="button" class="fin-card" style="--sc:' + color(c.id) + '" data-act="answer" data-id="' + c.id + '"><b>' + G.escape(c.title) + '</b><span>' + G.escape(c.shelf || '') + '</span></button>').join('')).join('') +
      (rumors.length ? '<div class="fin-shelf">Слухи</div>' : '') +
      rumors.map(r => '<button type="button" class="fin-card rumor" data-act="answer" data-id="' + r.id + '"><b>' + G.escape(r.title) + '</b><span>слух, не проверен</span></button>').join('') +
      '</div>';
  }
  const VERDICT = {
    right: 'Комиссия кивает. Засчитано.',
    half: 'Близко. Комиссия засчитывает половину.',
    wrong: 'Карточка хорошая, но вопрос был о другом. Не засчитано.',
    rumor: 'Это слух. Слухи комиссия не засчитывает. Нервы −1.',
    skip: 'Честно. Ноль баллов, комиссия ценит честность молча.'
  };

  F.render = function () {
    const root = F.root, f = G.state.finale;
    if (!root) return;
    let h = '';
    if (F.view === 'empty') {
      h = commission() + '<p>Вопросов для сессии пока нет: главы их еще не принесли. Комиссия расходится пить чай.</p>' +
        '<div class="fin-foot"><button type="button" class="btn" data-act="close">Закрыть</button></div>';
    } else if (F.view === 'intro') {
      const intro = examChapter().sessionIntro || 'Январь. Аудитория 4208. За столом комиссия.';
      h = commission() + '<div class="fin-text"><p>' + G.escape(G.text(intro)) + '</p>' +
        '<p>Вопросов: ' + f.order.length + '. На каждый отвечаешь карточкой из базы знаний. Слух можно предъявить, но его не засчитают.</p></div>' +
        '<div class="fin-foot"><button type="button" class="btn primary" data-act="begin">Тянуть первый билет</button></div>';
    } else if (F.view === 'q') {
      const q = qById(f.order[f.i]);
      h = '<div class="fin-progress">' + (f.attempt > 1 ? 'Пересдача · ' : '') + 'Вопрос ' + (f.i + 1) + ' из ' + f.order.length + '</div>' +
        '<div class="fin-q sticky">' + portrait(q.speaker || 'canon') + '<p>' + G.escape(G.text(q.text)) + '</p></div>' + answersList();
    } else if (F.view === 'feedback') {
      const l = F.last;
      const custom = l.verdict === 'right' ? l.q.right : l.verdict === 'half' ? l.q.half : l.verdict === 'wrong' ? l.q.wrong : null;
      h = '<div class="fin-progress">Вопрос ' + (f.i + 1) + ' из ' + f.order.length + '</div>' +
        '<div class="fin-q">' + portrait(l.q.speaker || 'canon') + '<p>' + G.escape(G.text(l.q.text)) + '</p></div>' +
        '<div class="fin-verdict ' + l.verdict + '"><b>' + G.escape(VERDICT[l.verdict]) + '</b>' + (custom ? '<p>' + G.escape(G.text(custom)) + '</p>' : '') + '</div>' +
        '<div class="fin-foot"><button type="button" class="btn primary" data-act="next">' + (f.i + 1 >= f.order.length ? 'К зачетке' : 'Следующий вопрос') + '</button></div>';
    } else if (F.view === 'grade') {
      const qs = F.questions(), g = G.grade(f.score);
      h = '<div class="record"><div class="record-head"><span>Зачетная книжка</span><b>' + G.escape(G.state.hero.name) + '</b><span>ИСУ ' + G.isuNumber() + '</span>' +
        (G.HERO && G.HERO.bg() ? '<span>' + G.escape(G.HERO.bg().title.toLowerCase()) + '</span>' : '') + '</div>' +
        '<table><thead><tr><th>Вопрос</th><th>Ответ</th><th>Балл</th></tr></thead><tbody>' +
        qs.map(q => {
          const a = f.answers[q.id] || { pts: 0, verdict: 'skip' };
          const c = a.card && (G.data.cards[a.card] || G.data.rumors[a.card]);
          return '<tr class="' + a.verdict + '"><td>' + G.escape(q.short || q.id) + '</td><td>' + G.escape(c ? c.title : 'нет ответа') + '</td><td>' + ptsLabel(100 * a.pts / qs.length) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="record-total"><span>Итог: ' + f.score + ' из 100</span><b class="grade g-' + g.letter + '">' + g.letter + '</b><span>' + g.word + '</span></div>' +
        '<div class="scale">' + [['FX', '<60'], ['E', '60–67'], ['D', '68–74'], ['C', '75–83'], ['B', '84–90'], ['A', '91+']].map(x =>
          '<span class="' + (x[0] === g.letter ? 'on g-' + g.letter : '') + '"><b>' + x[0] + '</b>' + x[1] + '</span>').join('') + '</div></div>' +
        '<div class="fin-foot">' +
        (g.letter === 'FX' && f.attempt < 2 ? '<p class="muted small">FX дает право на пересдачу. Ответы с первой попытки сохранятся, пересдавать только то, что не засчитано.</p>' +
          '<button type="button" class="btn" data-act="later">Сначала проверить факты</button><button type="button" class="btn primary" data-act="retake">Пересдавать сейчас</button>'
          : '<button type="button" class="btn primary" data-act="sheet">Шпаргалка первокурсника</button>') + '</div>';
    }
    root.innerHTML = h;
    root.dataset.view = F.view;
  };

  function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'begin') { F.view = 'q'; F.render(); }
    if (a === 'answer') F.answer(b.dataset.id || null);
    if (a === 'next') F.next();
    if (a === 'retake') F.retake();
    if (a === 'later') {
      // пересдача ждет: комиссия остается в 4208, в журнале шаг-напоминание
      G.setFlag('finale.retake-later');
      G.state.finale.attempt = 2;
      G.state.finale.order = F.questions().filter(q => !(G.state.finale.answers[q.id] && G.state.finale.answers[q.id].verdict === 'right')).map(q => q.id);
      G.state.finale.i = 0;
      F.view = 'intro';
      G.ui.closePanel();
      G.ui.toast('Комиссия ждет в аудитории 4208. Пересдача у Строгого Канона.', 'quest');
    }
    if (a === 'sheet') F.showCheatsheet();
    if (a === 'close') G.ui.closePanel();
  }

  /* ---------- Шпаргалка ---------- */
  function groups() {
    const by = {};
    G.state.cards.map(id => G.data.cards[id]).filter(Boolean).forEach(c => { (by[c.shelf || 'Разное'] = by[c.shelf || 'Разное'] || []).push(c); });
    return by;
  }
  const CS = () => G.CHEATSHEET || { title: 'Шпаргалка первокурсника', services: [] };
  // группы адресов; если групп нет, один общий список
  const addrGroups = cs => cs.groups && cs.groups.length ? cs.groups : [{ title: '', items: cs.services || [] }];

  // «Твой маршрут в DH»: сильная сторона, что добрать и совет по бэкграунду (js/data/heroes.js)
  function route() {
    const H = G.HERO, b = H && H.bg();
    if (!b) return null;
    return { head: b.title + ' (' + b.sub + ')', rows: [['Сильная сторона', b.strong], ['Что добрать', H.cap(b.gap)], ['Совет', b.tip]], mixed: H.MIXED };
  }

  F.markdown = function () {
    const cs = CS(), by = groups(), s = G.state;
    let md = '# ' + cs.title + '\n\n' + (cs.intro ? G.text(cs.intro) + '\n\n' : '');
    if (s.finale && s.finale.grade) md += 'Сессия: ' + s.finale.score + ' из 100, ' + s.finale.grade + '.\n\n';
    const r = route();
    if (r) md += '## Твой маршрут в DH\n\n**Бэкграунд:** ' + r.head + '.\n\n' + r.rows.map(x => '- **' + x[0] + '.** ' + x[1]).join('\n') + '\n\n' + r.mixed + '\n\n';
    Object.keys(by).forEach(sh => {
      md += '## ' + sh + '\n\n';
      by[sh].forEach(c => { md += '- **' + c.title + '.** ' + G.text(c.sheet || c.text) + (c.url ? ' ' + c.url : '') + ' _(источник: ' + (c.source || 'не указан') + ')_\n'; });
      md += '\n';
    });
    if (!Object.keys(by).length) md += 'Карточек не собрано. Начать можно с адресов ниже.\n\n';
    md += '## Адреса\n\n' + addrGroups(cs).map(g => (g.title ? '### ' + g.title + '\n\n' : '') +
      g.items.map(x => '- ' + x.name + ': ' + x.url + (x.what ? ' (' + x.what + ')' : '')).join('\n') + '\n').join('\n');
    if (cs.footer) md += '\n' + G.text(cs.footer) + '\n';
    return md;
  };
  F.html = function () {
    const cs = CS(), by = groups(), s = G.state, esc = G.escape;
    const link = u => '<a href="' + esc(u) + '">' + esc(u.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>';
    const mono = "'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace";
    return '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(cs.title) + ': ' + esc(s.hero.name) + '</title>' +
      "<style>body{font:16px/1.5 'Golos Text',system-ui,sans-serif;max-width:760px;margin:0 auto 40px;padding:0 20px;color:#1f1a33;background:#f6f0e1}" +
      '.bar{height:8px;margin:0 -20px 28px;background:linear-gradient(90deg,#2f5bd3 0 20%,#e8604c 20% 40%,#f2b13c 40% 60%,#3fb68b 60% 80%,#8b6fd6 80%)}' +
      'h1{font-size:26px;line-height:1.2;margin:0 0 6px}h2{font-size:17px;text-transform:uppercase;letter-spacing:.04em;border-bottom:3px solid #1f1a33;padding-bottom:4px;margin-top:30px}' +
      '.c{background:#fffdf7;border:2px solid #1f1a33;box-shadow:3px 3px 0 #1f1a33;padding:10px 14px;margin:12px 0}.c b{display:block;margin-bottom:2px}' +
      '.src{font:13px ' + mono + ';color:#4a4560;margin-top:4px}a{color:#2f5bd3;font-family:' + mono + ';font-weight:600}' +
      '.grade{display:inline-block;font:700 15px ' + mono + ';background:#3fb68b;border:2px solid #1f1a33;box-shadow:3px 3px 0 #1f1a33;padding:4px 12px;margin:8px 0 4px}' +
      '.sub{color:#4a4560}li{margin:4px 0}</style></head><body><div class="bar"></div>' +
      '<h1>' + esc(cs.title) + ': ' + esc(s.hero.name) + '</h1><div class="sub">первый семестр DH</div>' +
      (s.finale && s.finale.grade ? '<div class="grade">Сессия: ' + s.finale.score + ' из 100, ' + esc(s.finale.grade) + '</div>' : '') +
      (cs.intro ? '<p>' + esc(G.text(cs.intro)) + '</p>' : '') +
      (route() ? (r => '<h2>Твой маршрут в DH</h2><div class="c"><b>Бэкграунд: ' + esc(r.head) + '</b>' +
        r.rows.map(x => '<div><b style="display:inline">' + esc(x[0]) + '.</b> ' + esc(x[1]) + '</div>').join('') + '<div class="src">' + esc(r.mixed) + '</div></div>')(route()) : '') +
      Object.keys(by).map(sh => '<h2>' + esc(sh) + '</h2>' + by[sh].map(c => '<div class="c"><b>' + esc(c.title) + '</b>' + esc(G.text(c.sheet || c.text)) +
        (c.url ? ' ' + link(c.url) : '') + '<div class="src">Источник: ' + esc(c.source || 'не указан') + '</div></div>').join('')).join('') +
      '<h2>Адреса</h2>' + addrGroups(cs).map(g => (g.title ? '<h3>' + esc(g.title) + '</h3>' : '') + '<ul>' +
        g.items.map(x => '<li>' + esc(x.name) + ': ' + link(x.url) + (x.what ? ', ' + esc(x.what) : '') + '</li>').join('') + '</ul>').join('') +
      (cs.footer ? '<p class="src">' + esc(G.text(cs.footer)) + '</p>' : '') + '</body></html>';
  };
  F.download = function (kind) {
    const isMd = kind === 'md';
    const text = isMd ? F.markdown() : F.html();
    const blob = new Blob([text], { type: (isMd ? 'text/markdown' : 'text/html') + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shpargalka-pervokursnika.' + (isMd ? 'md' : 'html');
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    G.emit('cheatsheet:download', { kind: isMd ? 'md' : 'html' });
    return a.download;
  };

  F.showCheatsheet = function () {
    const cs = CS(), by = groups();
    const wrap = document.createElement('div');
    wrap.className = 'sheet-final';
    wrap.innerHTML =
      '<p class="muted">' + G.escape(G.text(cs.intro || '')) + '</p>' +
      (route() ? (r => '<h3>Твой маршрут в DH</h3><article class="kcard route"><h4>Бэкграунд: ' + G.escape(r.head) + '</h4>' +
        r.rows.map(x => '<p><b>' + G.escape(x[0]) + '.</b> ' + G.escape(x[1]) + '</p>').join('') + '<div class="kcard-src">' + G.escape(r.mixed) + '</div></article>')(route()) : '') +
      (Object.keys(by).length ? Object.keys(by).map(sh => '<h3>' + G.escape(sh) + '</h3><div class="kgrid">' + by[sh].map(c =>
        '<article class="kcard"><h4>' + G.escape(c.title) + '</h4><p>' + G.escape(G.text(c.sheet || c.text)) + '</p>' +
        (c.url ? '<div class="kcard-url">' + G.escape(c.url) + '</div>' : '') + '<div class="kcard-src">Источник: ' + G.escape(c.source || '') + '</div></article>').join('') + '</div>').join('')
        : '<p>Карточек не собрано. Адреса ниже все равно пригодятся.</p>') +
      '<h3>Адреса</h3>' + addrGroups(cs).map(g => (g.title ? '<h4 class="addr-group">' + G.escape(g.title) + '</h4>' : '') + '<ul class="addr">' +
        g.items.map(x => '<li><b>' + G.escape(x.name) + '</b><span>' + G.escape(x.url) + '</span><small>' + G.escape(x.what || '') + '</small></li>').join('') + '</ul>').join('') +
      (cs.about ? '<h3>Что это было</h3><div class="about">' + [].concat(cs.about).map(p => '<p>' + G.escape(G.text(p)) + '</p>').join('') + '</div>' : '') +
      '<div class="fin-foot sticky-foot"><button type="button" class="btn primary" data-act="html">Скачать HTML</button>' +
      '<button type="button" class="btn" data-act="md">Скачать Markdown</button>' +
      '<button type="button" class="btn ghost" data-act="again">Начать заново</button></div>';
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'html') F.download('html');
      if (b.dataset.act === 'md') F.download('md');
      if (b.dataset.act === 'again') { G.ui.closePanel(); G.emit('game:restart'); G.ui.showTitle(); }
    });
    G.ui.openPanel(cs.title, wrap, { kind: 'cheatsheet' });
  };

  /* ---------- Вход в сессию: Строгий Канон в январе ---------- */
  G.defineDialogue('finale.canon', {
    speaker: 'canon',
    start: s => (s.finale && s.finale.done) ? 'after' : 'a',
    nodes: {
      a: { text: 'Сессия. Комиссия в сборе. Билеты перемешаны, баллы посчитаны заранее, осталось их заработать.',
        choices: [{ text: 'Начать сессию', do: () => setTimeout(() => F.start(), 0), end: true }, { text: 'Еще минуту', end: true }] },
      after: { text: s => 'Ваш итог: ' + s.finale.score + ' из 100, ' + s.finale.grade + '. Я пересчитал дважды. Сходится.',
        choices: [{ text: 'Открыть шпаргалку', do: () => setTimeout(() => F.showCheatsheet(), 0), end: true }, { text: 'Спасибо', end: true }] }
    }
  });
  G.dialogue.resolvers.unshift((npc, s) => (npc.id === 'canon' && s.day >= 5) ? 'finale.canon' : null);
})();
