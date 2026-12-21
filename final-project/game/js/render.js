/* render.js: холст 320×180, целочисленный масштаб, спрайты из символьных карт,
   фон комнаты, сортировка по глубине, камера, значок «E». */
(function () {
  'use strict';
  const G = window.G;

  // Палитра диздока плюс производные оттенки. Символ → цвет.
  const PAL = {
    k: '#1f1a33', K: '#4a4560', q: '#6e6a85',          // чернила
    p: '#f6f0e1', P: '#fffdf7', s: '#d9d3c4', S: '#eae3d2', // бумага
    b: '#2f5bd3', B: '#cfe0ff', v: '#7f9df0',          // синий
    r: '#e8604c', R: '#b8402f', z: '#ffd3cb',          // коралл
    y: '#f2b13c', Y: '#ffe2a8', u: '#c98a1f',          // горчица
    g: '#3fb68b', G: '#2a8a68', m: '#c9f0de',          // мята
    l: '#8b6fd6', L: '#e3d9ff', i: '#6a50b5',          // сирень
    w: '#c98f62', W: '#a86f45', d: '#7a5230', D: '#553722', // дерево
    n: '#9aa3b5', N: '#5e6678', c: '#d0d6e2',          // металл
    o: '#e8913c', O: '#b86a24', a: '#f9c98f',          // рыжий кот
    x: '#f49ab0', e: '#1f1a33', h: '#ffffff'           // румянец, глаз, белый
  };
  G.PAL = PAL;

  const R = G.render = {
    canvas: null, ctx: null, scale: 1,
    cam: { x: 0, y: 0 },
    sprites: {},     // имя → canvas
    chars: {},       // имя → { down:[...], up:[...], left:[...], right:[...] }
    painters: {},    // вид объекта → fn(ctx, obj, x, y)
    bg: null, bgRoom: null
  };

  /* ---------- Спрайты из символьных карт ---------- */
  // rows: массив строк одинаковой длины; '.' или пробел: прозрачно.
  R.mapToCanvas = function (rows, pal) {
    const w = rows[0].length, h = rows.length;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const P = Object.assign({}, PAL, pal || {});
    rows.forEach((row, j) => {
      if (row.length !== w) console.warn('спрайт: строка ' + j + ' длиной ' + row.length + ' вместо ' + w);
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ' || !P[ch]) continue;
        x.fillStyle = P[ch];
        x.fillRect(i, j, 1, 1);
      }
    });
    return c;
  };
  R.flip = function (src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.translate(src.width, 0); x.scale(-1, 1);
    x.drawImage(src, 0, 0);
    return c;
  };
  // Правка карты: пробел в правке оставляет пиксель как был (как в диздоке)
  R.variant = function (base, edits) {
    const rows = base.map(r => r.split(''));
    Object.keys(edits || {}).forEach(y => {
      edits[y].split('').forEach((ch, x) => { if (ch !== ' ' && rows[y]) rows[y][x] = ch; });
    });
    return rows.map(r => r.join(''));
  };
  // Отложенная регистрация: данные объявляют спрайты до загрузки, сборка на boot
  const pending = [];
  G.defineSprite = function (name, rows, pal) { pending.push(() => { R.sprites[name] = R.mapToCanvas(rows, pal); }); };
  G.defineSpriteFn = function (name, build) { pending.push(() => { R.sprites[name] = build(R); }); };
  G.definePainter = function (kind, fn) { R.painters[kind] = fn; };

  /* ---------- Холст и масштаб ---------- */
  function resize() {
    // От ×4 масштаб целый (пиксели ровные). На небольших окнах ноутбука шаг 0,5:
    // ×3,5 вместо ×3 дает на треть больше картинки и читаемый интерфейс.
    const fit = Math.min(window.innerWidth / G.W, window.innerHeight / G.H);
    const k = fit >= 4 ? Math.floor(fit) : Math.max(1, Math.floor(fit * 2) / 2);
    R.scale = k;
    const stage = document.getElementById('stage');
    stage.style.width = (G.W * k) + 'px';
    stage.style.height = (G.H * k) + 'px';
    stage.style.setProperty('--u', k + 'px');
    stage.style.setProperty('--k', k);
    R.canvas.style.width = (G.W * k) + 'px';
    R.canvas.style.height = (G.H * k) + 'px';
    G.emit('resize', k);
  }

  G.on('boot', () => {
    R.canvas = document.getElementById('screen');
    R.ctx = R.canvas.getContext('2d', { alpha: false });
    R.ctx.imageSmoothingEnabled = false;
    pending.forEach(f => f());
    pending.length = 0;
    resize();
    window.addEventListener('resize', resize);
  });

  /* ---------- Примитивы ---------- */
  R.rect = function (ctx, x, y, w, h, col) { ctx.fillStyle = PAL[col] || col; ctx.fillRect(x | 0, y | 0, w, h); };
  R.frame = function (ctx, x, y, w, h, col) {
    ctx.fillStyle = PAL[col] || col;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  };
  R.blit = function (ctx, name, x, y, flip) {
    const s = R.sprites[name];
    if (!s) return;
    if (flip) { ctx.save(); ctx.translate((x | 0) + s.width, y | 0); ctx.scale(-1, 1); ctx.drawImage(s, 0, 0); ctx.restore(); }
    else ctx.drawImage(s, x | 0, y | 0);
  };

  /* ---------- Фон комнаты (кешируется) ---------- */
  // Тайлы: '#' верх стены, '=' лицевая сторона стены, '.' пол, '_' проем двери в боковой или нижней стене
  R.buildBackground = function (rt) {
    const T = G.TILE, room = rt.def;
    const c = document.createElement('canvas');
    c.width = rt.w * T; c.height = rt.h * T;
    const ctx = c.getContext('2d');
    const pal = Object.assign({}, PAL, room.palette || {});
    const tileFn = R.painters['tile'];
    for (let ty = 0; ty < rt.h; ty++) {
      for (let tx = 0; tx < rt.w; tx++) {
        tileFn(ctx, rt, tx, ty, pal);
      }
    }
    // контуры там, где пол встречается со стеной
    const solidTop = (tx, ty) => { const t = rt.tile(tx, ty); return t === '#'; };
    ctx.fillStyle = PAL.k;
    for (let ty = 0; ty < rt.h; ty++) {
      for (let tx = 0; tx < rt.w; tx++) {
        const t = rt.tile(tx, ty);
        if (t === '#' || t === '=') continue;
        const x = tx * T, y = ty * T;
        if (solidTop(tx - 1, ty)) ctx.fillRect(x, y, 1, T);
        if (solidTop(tx + 1, ty)) ctx.fillRect(x + T - 1, y, 1, T);
        if (solidTop(tx, ty + 1)) ctx.fillRect(x, y + T - 1, T, 1);
      }
    }
    // объекты пола (ковры) и стен (доски, окна, двери) рисуются в фон
    rt.objects.filter(o => o.layer === 'floor').forEach(o => R.drawObject(ctx, o));
    rt.doors.forEach(d => R.drawDoor(ctx, rt, d, pal));
    rt.objects.filter(o => o.layer === 'wall').forEach(o => R.drawObject(ctx, o));
    return c;
  };

  R.drawDoor = function (ctx, rt, d, pal) {
    const fn = R.painters['door'];
    if (fn) fn(ctx, rt, d, pal);
  };

  R.drawObject = function (ctx, o, ox, oy) {
    const fn = R.painters[o.kind];
    const x = o.x * G.TILE + (o.dx || 0) + (ox || 0), y = o.y * G.TILE + (o.dy || 0) + (oy || 0);
    if (fn) fn(ctx, o, x, y, R);
    else if (R.sprites[o.kind]) R.blit(ctx, o.kind, x, y);
    else { R.rect(ctx, x, y, (o.w || 1) * G.TILE, (o.h || 1) * G.TILE, 'r'); }
  };

  R.invalidate = function () { R.bg = null; };

  /* ---------- Кадр ---------- */
  R.draw = function () {
    const ctx = R.ctx, w = G.world, rt = w && w.rt;
    ctx.fillStyle = PAL.k;
    ctx.fillRect(0, 0, G.W, G.H);
    if (!rt) return;
    if (!R.bg || R.bgRoom !== rt) { R.bg = R.buildBackground(rt); R.bgRoom = rt; }

    // камера: центр, если комната меньше экрана; иначе следует за героем
    const pw = rt.w * G.TILE, ph = rt.h * G.TILE, p = w.player;
    const cx = pw <= G.W ? Math.floor((pw - G.W) / 2) : G.clamp(Math.round(p.x - G.W / 2), 0, pw - G.W);
    const cy = ph <= G.H ? Math.floor((ph - G.H) / 2) : G.clamp(Math.round(p.y - G.H / 2), 0, ph - G.H);
    R.cam.x = cx; R.cam.y = cy;

    ctx.save();
    ctx.translate(-cx, -cy);
    ctx.drawImage(R.bg, 0, 0);

    // все, что стоит на полу, сортируем по нижнему краю
    const list = [];
    rt.objects.forEach(o => { if (!o.layer && !o.hidden) list.push({ y: (o.y + (o.h || 1)) * G.TILE + (o.sortBias || 0), draw: () => R.drawObject(ctx, o) }); });
    w.npcs.forEach(n => { if (n.present) list.push({ y: n.y, draw: () => R.drawActor(ctx, n) }); });
    if (G.mode !== 'title') list.push({ y: p.y + 0.5, draw: () => R.drawActor(ctx, p) });
    list.sort((a, b) => a.y - b.y);
    list.forEach(d => d.draw());

    // маячки: что в комнате можно потрогать. Ромбик, пока сегодня не подходил; потом тусклая точка
    const tgt = w.target;
    if (G.mode === 'play' || G.mode === 'transition') {
      const bob = Math.round(Math.sin(G.t * 3));
      const minY = cy + 22; // верхняя панель закрывает 13 px холста: маячок не уходит под нее
      rt.objects.forEach(o => {
        if (!o.interact || o.hidden || (tgt && tgt.obj === o)) return;
        const b = w.objBox(o), top = o.promptAt || [b.x + b.w / 2, b.y];
        R.marker(ctx, top[0], Math.max(top[1] - 2, minY), !w.touched('obj', o.id), bob);
      });
      w.npcs.forEach(n => {
        if (!n.present || (tgt && tgt.npc === n)) return;
        R.marker(ctx, n.x, Math.max(n.y - 18, minY), !w.touched('npc', n.id), bob);
      });
    }

    // значок «E» над тем, с чем можно взаимодействовать
    if (tgt && G.mode === 'play' && tgt.type !== 'door') {
      const bob = Math.round(Math.sin(G.t * 5) * 1);
      R.blit(ctx, 'key-e', Math.round(tgt.px - 4), Math.round(tgt.py - 11 + bob));
    }
    ctx.restore();
    G.emit('draw:overlay', ctx);
  };

  // Маячок над объектом: (x, y) это центр нижнего края. fresh: ромбик горчицей, иначе тусклая точка
  const DIAMOND = ['...k...', '..kyk..', '.kyyyk.', 'kyyPyyk', '.kyyyk.', '..kyk..', '...k...'];
  R.marker = function (ctx, x, y, fresh, bob) {
    if (fresh) {
      const x0 = Math.round(x - 3), y0 = Math.round(y - 7 + bob);
      DIAMOND.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          const c = row[i];
          if (c !== '.') { ctx.fillStyle = PAL[c]; ctx.fillRect(x0 + i, y0 + j, 1, 1); }
        }
      });
    } else {
      const x0 = Math.round(x - 1), y0 = Math.round(y - 3);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = PAL.k; ctx.fillRect(x0 - 1, y0 - 1, 4, 4);
      ctx.fillStyle = PAL.P; ctx.fillRect(x0, y0, 2, 2);
      ctx.globalAlpha = 1;
    }
  };

  // Актер: герой или NPC. Точка (x, y) у ног, спрайт 16×16 над ней.
  R.drawActor = function (ctx, a) {
    const set = R.chars[a.sprite];
    const x = Math.round(a.x - 8), y = Math.round(a.y - 15);
    R.blit(ctx, a.shadow || 'shadow', x + 2, Math.round(a.y) - 2);
    if (!set) { R.rect(ctx, x + 3, y + 2, 10, 13, 'r'); return; }
    const frames = set[a.dir] || set.down;
    const f = frames[a.frame % frames.length] || frames[0];
    ctx.drawImage(f, x, y);
  };

  G.on('draw', () => R.draw());
})();
