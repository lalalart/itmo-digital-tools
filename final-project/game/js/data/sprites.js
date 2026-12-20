/* data/sprites.js: весь пиксель-арт мира. Тайлы и мебель рисуются функциями
   (прямоугольники палитры диздока), мелкие предметы и персонажи заданы
   символьными картами 16×16. Внешних картинок нет: игра собирает все на лету.
   Символы палитры: см. G.PAL в render.js. */
(function () {
  'use strict';
  const G = window.G, R = G.render, P = G.PAL, T = 16;

  const fill = (ctx, x, y, w, h, c) => { ctx.fillStyle = P[c] || c; ctx.fillRect(x, y, w, h); };
  const outline = (ctx, x, y, w, h, c) => {
    ctx.fillStyle = P[c || 'k'] || c;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  };
  const box = (ctx, x, y, w, h, c, o) => { fill(ctx, x, y, w, h, c); outline(ctx, x, y, w, h, o || 'k'); };
  const shade = (ctx, x, y, w, h, a) => { ctx.fillStyle = 'rgba(31,26,51,' + (a || 0.18) + ')'; ctx.fillRect(x, y, w, h); };
  const light = (ctx, x, y, w, h, a) => { ctx.fillStyle = 'rgba(255,253,247,' + (a || 0.35) + ')'; ctx.fillRect(x, y, w, h); };
  G.art = { fill, outline, box, shade, light };

  /* =====================================================================
     Тайлы: пол, стены, проемы. Цвета комнаты: f/F пол, a/A стена, t верх стены
     ===================================================================== */
  G.definePainter('tile', function (ctx, rt, tx, ty, pal) {
    const t = rt.tile(tx, ty), x = tx * T, y = ty * T, room = rt.def;
    if (t === '#') {
      fill(ctx, x, y, T, T, pal.t || '#4a4560');
      // легкий блик по верхнему краю стены, чтобы она читалась как объем
      if (rt.tile(tx, ty - 1) !== '#' || ty === 0) light(ctx, x, y, T, 1, 0.12);
      return;
    }
    if (t === '=') { paintWall(ctx, x, y, pal, room.wall || 'plain', tx); return; }
    paintFloor(ctx, x, y, pal, room.floor || 'wood', tx, ty);
    // тень от стены сверху и сбоку
    const up = rt.tile(tx, ty - 1);
    if (up === '=') shade(ctx, x, y, T, 3, 0.16);
    if (rt.tile(tx - 1, ty) === '#') shade(ctx, x + 1, y, 2, T, 0.12);
  });

  function paintWall(ctx, x, y, pal, style, tx) {
    fill(ctx, x, y, T, T, pal.a);
    fill(ctx, x, y, T, 2, pal.A);                       // карниз
    if (style === 'stripes') {
      for (let i = 1; i < T; i += 4) fill(ctx, x + i, y + 2, 1, 9, pal.A);
    } else if (style === 'panel') {
      fill(ctx, x, y + 7, T, 1, pal.A);
      fill(ctx, x, y + 8, T, 4, pal.A2 || pal.A);
      if (tx % 2 === 0) fill(ctx, x, y + 8, 1, 4, pal.a);
    } else if (style === 'brick') {
      for (let r = 0; r < 3; r++) {
        fill(ctx, x, y + 4 + r * 3, T, 1, pal.A);
        const off = (r % 2) ? 4 : 0;
        fill(ctx, x + off, y + 2 + r * 3, 1, 2, pal.A); fill(ctx, x + off + 8, y + 2 + r * 3, 1, 2, pal.A);
      }
    }
    fill(ctx, x, y + 12, T, 1, pal.A);                  // плинтус
    fill(ctx, x, y + 13, T, 2, pal.base || 'd');
    fill(ctx, x, y + 15, T, 1, 'k');
  }

  function paintFloor(ctx, x, y, pal, style, tx, ty) {
    const f = pal.f, F = pal.F;
    if (style === 'wood') {
      fill(ctx, x, y, T, T, f);
      const seams = [7, 13, 3, 10];
      for (let r = 0; r < 4; r++) {
        const yy = y + r * 4;
        fill(ctx, x, yy + 3, T, 1, F);
        const s = (seams[r] + (ty % 2) * 5 + tx * 3) % T;
        fill(ctx, x + s, yy, 1, 3, F);
      }
      // редкие сучки
      if ((tx * 7 + ty * 3) % 5 === 0) fill(ctx, x + 4, y + 5, 2, 1, F);
    } else if (style === 'tile') {
      const alt = (tx + ty) % 2 === 0;
      fill(ctx, x, y, T, T, alt ? f : (pal.f2 || f));
      fill(ctx, x, y + 15, T, 1, F); fill(ctx, x + 15, y, 1, T, F);
      light(ctx, x + 1, y + 1, 3, 1, 0.5);
    } else if (style === 'carpet') {
      fill(ctx, x, y, T, T, f);
      for (let j = 0; j < T; j += 4) for (let i = (j / 4) % 2 * 2; i < T; i += 4) fill(ctx, x + i + 1, y + j + 1, 1, 1, F);
    } else if (style === 'parquet') {
      fill(ctx, x, y, T, T, f);
      const flip = (tx + ty) % 2;
      for (let k = 0; k < 4; k++) {
        if (flip) fill(ctx, x + k * 4 + 3, y, 1, T, F); else fill(ctx, x, y + k * 4 + 3, T, 1, F);
      }
      fill(ctx, x + 15, y, 1, T, F); fill(ctx, x, y + 15, T, 1, F);
    } else fill(ctx, x, y, T, T, f);
  }

  /* Двери. В верхней стене: проем с косяками; сбоку и снизу: коврик со стрелкой */
  G.definePainter('door', function (ctx, rt, d, pal) {
    const x = d.x * T, y = d.y * T;
    if (d.top) {
      fill(ctx, x + 1, y, 14, T, 'k');
      fill(ctx, x + 3, y + 2, 10, 14, 'K');
      fill(ctx, x + 3, y + 2, 10, 4, 'k');
      fill(ctx, x + 3, y + 12, 10, 4, pal.f || 'w');    // свет пола за дверью
      shade(ctx, x + 3, y + 12, 10, 2, 0.35);
      fill(ctx, x + 1, y, 2, T, 'd'); fill(ctx, x + 13, y, 2, T, 'd');
      fill(ctx, x + 1, y, 14, 2, 'd');
      fill(ctx, x, y, 1, T, 'k'); fill(ctx, x + 15, y, 1, T, 'k');
      light(ctx, x + 1, y, 1, T, 0.25);
      return;
    }
    // проем: косяки на стыке со стеной, коврик
    const side = d.x === 0 ? 'left' : d.x === rt.w - 1 ? 'right' : 'bottom';
    if (side === 'bottom') {
      fill(ctx, x, y, 2, T, 'd'); fill(ctx, x + 14, y, 2, T, 'd');
      fill(ctx, x, y, 1, T, 'k'); fill(ctx, x + 15, y, 1, T, 'k');
      box(ctx, x + 3, y + 3, 10, 9, pal.mat || 'R');
      chevron(ctx, x + 8, y + 7, 'down');
    } else {
      fill(ctx, x, y, T, 2, 'd'); fill(ctx, x, y + 14, T, 2, 'd');
      fill(ctx, x, y, T, 1, 'k'); fill(ctx, x, y + 15, T, 1, 'k');
      box(ctx, x + 3, y + 3, 10, 10, pal.mat || 'R');
      chevron(ctx, x + 8, y + 8, side);
    }
  });
  function chevron(ctx, cx, cy, dir) {
    ctx.fillStyle = 'rgba(255,253,247,.7)';
    for (let i = 0; i < 3; i++) {
      if (dir === 'down') { ctx.fillRect(cx - 3 + i, cy - 1 + i, 1, 1); ctx.fillRect(cx + 2 - i, cy - 1 + i, 1, 1); }
      if (dir === 'left') { ctx.fillRect(cx + 1 - i, cy - 3 + i, 1, 1); ctx.fillRect(cx + 1 - i, cy + 2 - i, 1, 1); }
      if (dir === 'right') { ctx.fillRect(cx - 2 + i, cy - 3 + i, 1, 1); ctx.fillRect(cx - 2 + i, cy + 2 - i, 1, 1); }
    }
  }

  /* =====================================================================
     Мебель (функции). obj: x, y, w, h в тайлах; x, y здесь уже в пикселях
     ===================================================================== */
  // Стол: столешница, торец, ножки. o.items: [{s:'laptop', dx, dy}]
  G.definePainter('desk', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T;
    const top = o.color || 'w', edge = o.edge || 'W', face = o.face || 'd';
    box(ctx, x, y + 1, W, H - 3, top);
    light(ctx, x + 1, y + 2, W - 2, 1, 0.35);
    fill(ctx, x + 1, y + H - 7, W - 2, 1, edge);
    fill(ctx, x + 1, y + H - 6, W - 2, 3, face);
    fill(ctx, x + 1, y + H - 2, 2, 2, 'D'); fill(ctx, x + W - 3, y + H - 2, 2, 2, 'D');
    if (!o.noGrain) for (let i = 0; i < o.w; i++) fill(ctx, x + 4 + i * T, y + 4 + (i % 2) * 3, 6, 1, edge);
    (o.items || []).forEach(it => R.blit(ctx, it.s, x + (it.dx || 0), y + (it.dy || 0), it.flip));
  });

  // Кровать вертикальная 1×2: изголовье у стены
  G.definePainter('bed', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T, c = o.color || 'b';
    box(ctx, x, y, W, 6, 'd');
    light(ctx, x + 1, y + 1, W - 2, 1, 0.3);
    box(ctx, x + 1, y + 5, W - 2, H - 7, 'P');
    box(ctx, x + 3, y + 7, W - 6, 6, 'P');
    fill(ctx, x + 4, y + 12, W - 8, 1, 's');
    box(ctx, x + 1, y + 15, W - 2, H - 17, c);
    fill(ctx, x + 2, y + 16, W - 4, 2, P.B === P[c] ? 'P' : 'B');
    for (let j = y + 21; j < y + H - 4; j += 4) fill(ctx, x + 2, j, W - 4, 1, 'v');
    shade(ctx, x + W - 3, y + 15, 2, H - 17, 0.2);
    box(ctx, x, y + H - 3, W, 3, 'd');
  });

  // Книжный шкаф у стены: w×2 тайла. o.books: сколько книг (по умолчанию полный)
  G.definePainter('shelf', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T;
    box(ctx, x, y, W, H, 'd');
    fill(ctx, x + 2, y + 2, W - 4, H - 4, 'D');
    const rows = Math.floor((H - 4) / 9);
    const rnd = G.rand((o.seed || 1) * 97 + o.x * 13 + o.y * 7);
    const cols = ['b', 'r', 'y', 'g', 'l', 'P', 'R', 'G', 'i', 'u', 'v', 'z'];
    let left = o.books == null ? 999 : o.books;
    for (let r = 0; r < rows; r++) {
      const by = y + 2 + r * 9;
      fill(ctx, x + 1, by + 8, W - 2, 1, 'W');
      let bx = x + 2;
      while (bx < x + W - 3 && left > 0) {
        const bw = 2 + Math.floor(rnd() * 2), bh = 5 + Math.floor(rnd() * 3);
        if (bx + bw > x + W - 2) break;
        const col = o.palette ? o.palette[Math.floor(rnd() * o.palette.length)] : cols[Math.floor(rnd() * cols.length)];
        fill(ctx, bx, by + 8 - bh, bw, bh, col);
        fill(ctx, bx, by + 8 - bh, bw, 1, 'k');
        if (rnd() < 0.3) light(ctx, bx, by + 9 - bh, 1, bh - 2, 0.35);
        bx += bw + (rnd() < 0.15 ? 1 : 0);
        left--;
      }
    }
    fill(ctx, x, y + H - 1, W, 1, 'k');
    if (o.plate) { box(ctx, x + W / 2 - 6, y - 1, 12, 5, o.plate); light(ctx, x + W / 2 - 4, y + 1, 8, 1, 0.6); }
  });

  // Доска объявлений на стене. Пробковая, с листками и красными кнопками
  G.definePainter('board', function (ctx, o, x, y) {
    const W = o.w * T;
    box(ctx, x + 1, y + 1, W - 2, 12, 'd');
    fill(ctx, x + 2, y + 2, W - 4, 10, '#d4a373');
    const rnd = G.rand(o.x * 31 + 5);
    const papers = ['P', 'B', 'Y', 'L', 'm', 'P', 'z'];
    let px = x + 3;
    let i = 0;
    while (px < x + W - 7) {
      const w = 4 + Math.floor(rnd() * 3), h = 5 + Math.floor(rnd() * 3), py = y + 3 + Math.floor(rnd() * (9 - h));
      const c = i === 0 ? 'P' : papers[Math.floor(rnd() * papers.length)];
      fill(ctx, px, py, w, h, c);
      if (i === 0) fill(ctx, px, py, w, 2, 'r');      // закреп
      fill(ctx, px + 1, py + (i === 0 ? 3 : 2), w - 2, 1, 'q');
      fill(ctx, px + Math.floor(w / 2), py - 1, 1, 1, 'r');
      px += w + 1 + Math.floor(rnd() * 2);
      i++;
    }
  });

  // Белая доска на стене: рамка, каракули маркером
  G.definePainter('whiteboard', function (ctx, o, x, y) {
    const W = o.w * T;
    box(ctx, x + 1, y + 1, W - 2, 11, 'n');
    fill(ctx, x + 2, y + 2, W - 4, 9, 'P');
    const rnd = G.rand(o.x * 17 + 3);
    const ink = ['b', 'r', 'g', 'k'];
    for (let r = 0; r < 3; r++) {
      let lx = x + 4;
      while (lx < x + W - 8) {
        const len = 3 + Math.floor(rnd() * 7);
        fill(ctx, lx, y + 4 + r * 2, Math.min(len, x + W - 4 - lx), 1, ink[(r + Math.floor(lx / 9)) % ink.length]);
        lx += len + 2;
      }
    }
    if (o.text === 'graph') { fill(ctx, x + W - 14, y + 4, 1, 6, 'k'); fill(ctx, x + W - 14, y + 9, 9, 1, 'k'); fill(ctx, x + W - 12, y + 6, 2, 3, 'r'); fill(ctx, x + W - 9, y + 5, 2, 4, 'b'); }
    fill(ctx, x + 3, y + 12, W - 6, 2, 'N');
    fill(ctx, x + 6, y + 12, 3, 1, 'r'); fill(ctx, x + 10, y + 12, 3, 1, 'b');
  });

  // Окно на стене
  G.definePainter('window', function (ctx, o, x, y) {
    const W = o.w * T;
    box(ctx, x + 1, y + 1, W - 2, 11, 'P');
    fill(ctx, x + 2, y + 2, W - 4, 9, o.sky || 'B');
    fill(ctx, x + 2, y + 8, W - 4, 3, o.sky2 || 'v');
    fill(ctx, x + W / 2, y + 2, 1, 9, 'P');
    fill(ctx, x + 2, y + 6, W - 4, 1, 'P');
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillRect(x + 3, y + 3, 1, 2); ctx.fillRect(x + 4, y + 3, 1, 1);
    fill(ctx, x, y + 12, W, 2, 'S'); fill(ctx, x, y + 13, W, 1, 'q');
  });

  // Плакат: цветной прямоугольник с «текстом»
  G.definePainter('poster', function (ctx, o, x, y) {
    const W = o.w * T, c = o.color || 'l';
    box(ctx, x + 3, y + 1, W - 6, 11, c);
    fill(ctx, x + 5, y + 3, W - 10, 3, 'P');
    fill(ctx, x + 5, y + 7, W - 12, 1, 'P'); fill(ctx, x + 5, y + 9, W - 14, 1, 'P');
  });

  // Часы на стене
  G.defineSprite('clock', [
    '................',
    '.....kkkkkk.....',
    '....kPPPPPPk....',
    '...kPPPkPPPPk...',
    '...kPPPkPPPPk...',
    '...kPPPkkkPPk...',
    '...kPPPPPPPPk...',
    '....kPPPPPPk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ]);

  // Кофемашина 1×2, стоит у стены
  G.defineSprite('coffee', [
    '................',
    '..kkkkkkkkkkkk..',
    '..kcccccccccck..',
    '..kNNNNNNNNNNk..',
    '..kNnnnnnnnnNk..',
    '..kNnggggggnNk..',
    '..kNnghhhhgnNk..',
    '..kNnggggggnNk..',
    '..kNnnnnnnnnNk..',
    '..kNnrnynbnnNk..',
    '..kNnnnnnnnnNk..',
    '..kNNNNNNNNNNk..',
    '..kNNNNkkNNNNk..',
    '..kNNNNkkNNNNk..',
    '..kNkkkkkkkkNk..',
    '..kNk......kNk..',
    '..kNk......kNk..',
    '..kNk..kk..kNk..',
    '..kNk.kPPk.kNk..',
    '..kNk.kPPkkkNk..',
    '..kNk.kPPk.kNk..',
    '..kNk..kk..kNk..',
    '..kNkkkkkkkkNk..',
    '..kNNNNNNNNNNk..',
    '..kNnnnnnnnnNk..',
    '..kNNNNNNNNNNk..',
    '..kNNNNNNNNNNk..',
    '..kNNNNNNNNNNk..',
    '..kNNNNNNNNNNk..',
    '..kNNNNNNNNNNk..',
    '..kkkkkkkkkkkk..',
    '................'
  ]);

  // Кулер с водой 1×2
  G.defineSprite('cooler', [
    '................',
    '................',
    '.....kkkkkk.....',
    '....kBBBBBBk....',
    '....kBhBBBBk....',
    '....kBhBBBBk....',
    '....kvBBBBBk....',
    '....kvvvvvvk....',
    '.....kkkkkk.....',
    '......kBBk......',
    '...kkkkkkkkkk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPrPPPPbPk...',
    '...kPkPPPPkPk...',
    '...kPPPPPPPPk...',
    '...kssssssssk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kssssssssk...',
    '...kssssssssk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kPPPPPPPPk...',
    '...kssssssssk...',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ]);

  // Растение в горшке
  G.defineSprite('plant', [
    '................',
    '.......kk.......',
    '......kgGk..k...',
    '..kk..kggk.kgk..',
    '.kggk.kgGkkggk..',
    '.kgGgkkgGkgGk...',
    '..kgGgkgGgGk....',
    '...kkgggGgk.kk..',
    '..kgggkgGgkkggk.',
    '.kgGGgkgggGgGk..',
    '..kkkkrrrrkkk...',
    '....kRrrrrRk....',
    '....kRrrrrRk....',
    '....kRrrrrRk....',
    '.....kRRRRk.....',
    '......kkkk......'
  ]);
  G.defineSprite('plant-big', [
    '................',
    '......kk..kk....',
    '.....kgGkkgGk...',
    '..kk.kggkgggk...',
    '.kgGkkgGggGk.kk.',
    '.kggGkkgGgk.kgGk',
    '..kggGkgGgkkgGk.',
    '...kkggGgGggGk..',
    '.kkkgGgGgGkkk...',
    'kgGgggkgGgggGk..',
    '.kkkgGkgGkgGggk.',
    '....kkkgGkkkkk..',
    '.....kkkkkk.....',
    '....kwwwwwwk....',
    '....kWwwwwWk....',
    '....kWwwwwWk....'
  ]);

  // Стул сверху: спинка сверху (o.flip: спинка снизу)
  G.definePainter('chair', function (ctx, o, x, y) {
    const c = o.color || 'W';
    if (o.back === 'down') {
      box(ctx, x + 3, y + 3, 10, 8, c);
      box(ctx, x + 2, y + 10, 12, 4, 'd');
    } else {
      box(ctx, x + 2, y + 2, 12, 4, 'd');
      box(ctx, x + 3, y + 5, 10, 8, c);
      light(ctx, x + 4, y + 6, 8, 1, 0.3);
    }
    fill(ctx, x + 4, y + 13, 1, 2, 'D'); fill(ctx, x + 11, y + 13, 1, 2, 'D');
  });

  // Диван w×1: спинка, подушки, подлокотники
  G.definePainter('sofa', function (ctx, o, x, y) {
    const W = o.w * T, c = o.color || 'r', c2 = o.color2 || 'R';
    box(ctx, x + 1, y, W - 2, 7, c2);
    box(ctx, x + 1, y + 5, W - 2, 9, c);
    const n = o.w;
    for (let i = 1; i < n; i++) fill(ctx, x + i * T, y + 6, 1, 6, c2);
    light(ctx, x + 3, y + 6, W - 6, 1, 0.3);
    box(ctx, x, y + 2, 4, 12, c2); box(ctx, x + W - 4, y + 2, 4, 12, c2);
    fill(ctx, x + 2, y + 14, 2, 1, 'D'); fill(ctx, x + W - 4, y + 14, 2, 1, 'D');
  });

  // Скамья w×1
  G.definePainter('bench', function (ctx, o, x, y) {
    const W = o.w * T;
    box(ctx, x, y + 5, W, 6, 'w');
    fill(ctx, x + 1, y + 7, W - 2, 1, 'W');
    fill(ctx, x + 1, y + 10, W - 2, 1, 'd');
    fill(ctx, x + 2, y + 11, 2, 3, 'D'); fill(ctx, x + W - 4, y + 11, 2, 3, 'D');
  });

  // Пуф-мешок
  G.defineSprite('beanbag', [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkyyyyyykk...',
    '..kyyYYyyyyyyk..',
    '..kyYYyyyyyyyk..',
    '.kyyyyyyyyyyyyk.',
    '.kyyyyuuuuyyyyk.',
    '.kyyyuuuuuuyyyk.',
    '.kyyyyuuuuyyyyk.',
    '.kuyyyyyyyyyyuk.',
    '..kuuyyyyyyuuk..',
    '...kkuuuuuukk...',
    '.....kkkkkk.....',
    '................'
  ]);

  // Шкаф с папками 1×2
  G.definePainter('cabinet', function (ctx, o, x, y) {
    const H = o.h * T;
    box(ctx, x + 1, y + 2, 14, H - 3, 'n');
    fill(ctx, x + 2, y + 3, 12, 2, 'c');
    const n = Math.floor((H - 8) / 7);
    for (let i = 0; i < n; i++) {
      const yy = y + 6 + i * 7;
      outline(ctx, x + 3, yy, 10, 6, 'N');
      fill(ctx, x + 6, yy + 2, 4, 1, 'k');
      fill(ctx, x + 6, yy + 4, 4, 1, o.label ? o.label[i % o.label.length] : 'P');
    }
  });

  // Круглый стол 2×2 (вид сверху), с предметами
  G.definePainter('roundtable', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T;
    const rows = [6, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 6];
    const cx = x + W / 2, top = y + 3, rad = 13;
    for (let j = 0; j < 24; j++) {
      const r = rows[Math.min(15, Math.floor(j * 16 / 24))];
      const w = (rad - r * 0.9) * 2;
      fill(ctx, Math.round(cx - w / 2), top + j, Math.round(w), 1, j < 21 ? (o.color || 'w') : 'd');
    }
    // контур
    for (let j = 0; j < 24; j++) {
      const r = rows[Math.min(15, Math.floor(j * 16 / 24))];
      const w = Math.round((rad - r * 0.9) * 2);
      fill(ctx, Math.round(cx - w / 2), top + j, 1, 1, 'k'); fill(ctx, Math.round(cx - w / 2) + w - 1, top + j, 1, 1, 'k');
    }
    fill(ctx, cx - 7, top, 14, 1, 'k'); fill(ctx, cx - 7, top + 23, 14, 1, 'k');
    light(ctx, cx - 6, top + 2, 12, 1, 0.3);
    fill(ctx, cx - 1, top + 24, 2, H - 28, 'D');
    (o.items || []).forEach(it => R.blit(ctx, it.s, x + (it.dx || 0), y + (it.dy || 0), it.flip));
  });

  // Ковер (слой пола)
  G.definePainter('rug', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T, c = o.color || 'r', c2 = o.color2 || 'R';
    const ix = x + 2, iy = y + 2, iw = W - 4, ih = H - 4;
    fill(ctx, ix, iy, iw, ih, c2);
    fill(ctx, ix + 2, iy + 2, iw - 4, ih - 4, c);
    outline(ctx, ix + 4, iy + 4, iw - 8, ih - 8, c2);
    if (o.pattern !== false) {
      for (let i = ix + 8; i < ix + iw - 8; i += 6) fill(ctx, i, iy + ih / 2 - 1, 2, 2, c2);
    }
    // бахрома
    ctx.fillStyle = P.P;
    for (let j = iy + 1; j < iy + ih - 1; j += 2) { ctx.fillRect(ix - 1, j, 1, 1); ctx.fillRect(ix + iw, j, 1, 1); }
  });

  // Лежанка для кота
  G.defineSprite('catbed', [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkrrrrrrrrkk..',
    '.krrRzzzzzzRrrk.',
    '.krRzzzzzzzzRrk.',
    '.krRzzzzzzzzRrk.',
    '.krrRzzzzzzRrrk.',
    '..kkrrrrrrrrkk..',
    '....kkkkkkkk....',
    '................',
    '................'
  ]);

  // Напольная лампа 1×2
  G.defineSprite('floorlamp', [
    '................',
    '................',
    '.....kkkkkk.....',
    '....kYYYYYYk....',
    '...kYYYYYYYYk...',
    '...kyyyyyyyyk...',
    '..kkkkkkkkkkkk..',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.....kkkkkk.....',
    '....kNNNNNNk....',
    '.....kkkkkk.....',
    '................',
    '................'
  ]);

  /* ---------- Мелкие предметы для столов ---------- */
  G.defineSprite('laptop', [
    '..kkkkkkkkkk....',
    '..kKKKKKKKKk....',
    '..kKbbbbbbKk....',
    '..kKbvvbbbKk....',
    '..kKbbbbbbKk....',
    '..kKKKKKKKKk....',
    '.kkkkkkkkkkkk...',
    '.kcncncncnnck...',
    '.kncncncncnck...',
    '.kcccccccccck...',
    '..kkkkkkkkkk....'
  ]);
  G.defineSprite('monitor', [
    '.kkkkkkkkkk.....',
    '.kKKKKKKKKk.....',
    '.kKmmmmmmKk.....',
    '.kKmgmmmmKk.....',
    '.kKmmmmmmKk.....',
    '.kKKKKKKKKk.....',
    '.kkkkkkkkkk.....',
    '.....kk.........',
    '...kkkkkk.......'
  ]);
  G.defineSprite('mug', [
    '.kkkk.',
    'kPPPPk',
    'krrrrkk',
    'krrrrk.k',
    'krrrrkk',
    '.kkkk.'
  ].map(r => (r + '........').slice(0, 8)));
  G.defineSprite('papers', [
    '.kkkkkkk..',
    '.kPPPPPkk.',
    'kkPqqqPPk.',
    'kPPPPPPPk.',
    'kPqqqqPPk.',
    'kPPPPPPkk.',
    'kkkkkkkk..'
  ]);
  G.defineSprite('books', [
    '..kkkkkkk...',
    '..kbbbbbk...',
    '.kkkkkkkkk..',
    '.krrrrrrrk..',
    '.kkkkkkkkk..',
    'kyyyyyyyk...',
    'kkkkkkkkk...'
  ]);
  G.defineSprite('desklamp', [
    '...kkkk.....',
    '..kYYYYk....',
    '.kyyyyyyk...',
    '..kkkkkk....',
    '.....k......',
    '.....k......',
    '...kkkkk....'
  ]);
  G.defineSprite('sticky', [
    'kkkkkk',
    'kYYYYk',
    'kYuuYk',
    'kYYYYk',
    'kkkkkk'
  ]);
  G.defineSprite('controller', [
    '.kkkkkkkk.',
    'kKKKKKKKKk',
    'kKhKKKrKKk',
    'khhhKKKbKk',
    'kKhKKKKKKk',
    '.kkk..kkk.'
  ]);

  G.defineSprite('pizza', [
    '.kkkkkkkkk..',
    'kyyyyyyyyyk.',
    'kyryyyyryyk.',
    'kyyyrkyyyyk.',
    'kyryyyyyryk.',
    'kyyyyryyyyk.',
    'kwwwwwwwwwk.',
    '.kkkkkkkkk..'
  ]);
  G.defineSprite('kettle', [
    '....kkkk....',
    '...kNNNNk...',
    '..kkkkkkkk..',
    '.kcccccccck.',
    'kkcchcccccck',
    'k.cchccccck.',
    '..ccccccck..',
    '..kkkkkkkk..',
    '..kNNNNNNk..'
  ]);

  // Шкаф для одежды w×h: две створки, ручки
  G.definePainter('wardrobe', function (ctx, o, x, y) {
    const W = o.w * T, H = o.h * T;
    const top = y + 6;
    box(ctx, x, top, W, H - 6, 'W');
    fill(ctx, x + 1, top + 1, W - 2, 3, 'w');
    light(ctx, x + 1, top + 1, W - 2, 1, 0.35);
    outline(ctx, x + 2, top + 5, W / 2 - 2, H - 14, 'd');
    outline(ctx, x + W / 2, top + 5, W / 2 - 2, H - 14, 'd');
    fill(ctx, x + W / 2 - 3, top + 16, 1, 5, 'y'); fill(ctx, x + W / 2 + 2, top + 16, 1, 5, 'y');
    fill(ctx, x + 2, y + H - 3, 3, 3, 'D'); fill(ctx, x + W - 5, y + H - 3, 3, 3, 'D');
  });

  /* ---------- Служебное ---------- */
  G.defineSprite('key-e', [
    '.kkkkkkk.',
    'kYYYYYYYk',
    'kYYkkkYYk',
    'kYYkYYYYk',
    'kYYkkYYYk',
    'kYYkYYYYk',
    'kYYkkkYYk',
    'kYYYYYYYk',
    '.kkkkkkk.',
    '...kkk...',
    '....k....'
  ]);
  G.defineSpriteFn('shadow', () => {
    const c = document.createElement('canvas'); c.width = 12; c.height = 4;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(31,26,51,.22)';
    x.fillRect(2, 0, 8, 1); x.fillRect(0, 1, 12, 2); x.fillRect(2, 3, 8, 1);
    return c;
  });

  /* =====================================================================
     Персонажи 16×16. Шаблон: h волосы, s кожа, c одежда, C тень одежды,
     j брюки, k контур, e глаза. Кадры: [покой, шаг 1, шаг 2]
     ===================================================================== */
  const BODY = {
    down: [
      '................',
      '....kkkkkkkk....',
      '...khhhhhhhhk...',
      '...khhhhhhhhk...',
      '...khsssssshk...',
      '...kssessessk...',
      '...kssssssssk...',
      '....kssssssk....',
      '...kCcccccCk....',
      '..kCccccccccCk..',
      '..kCccccccccCk..',
      '..ksccccccccsk..',
      '...kjjjjjjjjk...',
      '...kjjjkkjjjk...',
      '...kjjk..kjjk...',
      '...kkkk..kkkk...'
    ],
    up: [
      '................',
      '....kkkkkkkk....',
      '...khhhhhhhhk...',
      '...khhhhhhhhk...',
      '...khhhhhhhhk...',
      '...khhhhhhhhk...',
      '...khhhhhhhhk...',
      '....khhhhhhk....',
      '...kCcccccCk....',
      '..kCccccccccCk..',
      '..kCccccccccCk..',
      '..ksccccccccsk..',
      '...kjjjjjjjjk...',
      '...kjjjkkjjjk...',
      '...kjjk..kjjk...',
      '...kkkk..kkkk...'
    ],
    right: [
      '................',
      '.....kkkkkk.....',
      '....khhhhhhk....',
      '....khhhhhhhk...',
      '....khhhssssk...',
      '....khhsssesk...',
      '....khssssssk...',
      '.....kkssssk....',
      '.....kccccck....',
      '.....kcCccck....',
      '.....kcCccck....',
      '.....kcsccck....',
      '.....kjjjjjk....',
      '.....kjjjjjk....',
      '.....kjjkjjk....',
      '.....kkk.kkk....'
    ]
  };
  // исправление ширины 8-й строки фронтальных кадров (плечи по центру)
  BODY.down[8] = BODY.up[8] = '...kCccccccCk...';
  const STEPS = {
    down: [
      { 14: '...kjjk..kkkk...', 15: '...kkkk.........' },
      { 14: '...kkkk..kjjk...', 15: '.........kkkk...' }
    ],
    up: [
      { 14: '...kjjk..kkkk...', 15: '...kkkk.........' },
      { 14: '...kkkk..kjjk...', 15: '.........kkkk...' }
    ],
    right: [
      { 13: '.....kjjjjjk....', 14: '....kjjk.kjjk...', 15: '....kkk...kkk...' },
      { 13: '.....kjjjjjk....', 14: '.....kjjjjk.....', 15: '.....kkkkk......' }
    ]
  };

  // Прически: функции правки строк по направлению
  function setPx(rows, y, x, ch) { if (rows[y]) rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); }
  const HAIR = {
    short: () => {},
    long(rows, dir) {
      if (dir === 'right') {
        for (let y = 4; y <= 9; y++) { setPx(rows, y, 4, 'h'); setPx(rows, y, 3, 'k'); }
        setPx(rows, 10, 4, 'k');
        return;
      }
      for (let y = 4; y <= 9; y++) { setPx(rows, y, 3, 'h'); setPx(rows, y, 2, 'k'); setPx(rows, y, 12, 'h'); setPx(rows, y, 13, 'k'); }
      if (dir === 'up') for (let y = 7; y <= 9; y++) for (let x = 4; x <= 11; x++) setPx(rows, y, x, 'h');
    },
    bun(rows, dir) {
      if (dir === 'right') { setPx(rows, 0, 4, 'k'); setPx(rows, 0, 5, 'k'); setPx(rows, 1, 4, 'k'); setPx(rows, 1, 3, 'k'); setPx(rows, 2, 3, 'k'); setPx(rows, 1, 5, 'h'); setPx(rows, 2, 4, 'h'); return; }
      rows[0] = '......kkkk......';
      setPx(rows, 1, 6, 'h'); setPx(rows, 1, 7, 'h'); setPx(rows, 1, 8, 'h'); setPx(rows, 1, 9, 'h');
    },
    spiky(rows, dir) {
      if (dir === 'right') { rows[0] = '.....k.k.k......'; rows[1] = '....kkhkhkk.....'; return; }
      rows[0] = '....k..kk..k....';
      rows[1] = '...khkkhhkkhk...';
    },
    beard(rows, dir) {
      if (dir === 'down') { rows[6] = '...kshhhhhhsk...'; rows[7] = '....khhhhhhk....'; }
      if (dir === 'right') { rows[6] = '....khsshhhhk...'; rows[7] = '.....kkhhhhk....'; }
    },
    glasses(rows, dir) {
      if (dir === 'down') rows[5] = '...ksgegsgegk...'.replace(/g/g, 'k');
      if (dir === 'right') rows[5] = '....khhsskekk...';
    },
    cap(rows, dir) {
      if (dir === 'down') { rows[1] = '....kkkkkkkk....'; rows[2] = '...kCCCCCCCCk...'; rows[3] = '..kkkkkkkkkkkk..'; }
      if (dir === 'up') { rows[2] = '...kCCCCCCCCk...'; rows[3] = '...kCCCCCCCCk...'; }
      if (dir === 'right') { rows[2] = '....kCCCCCCk....'; rows[3] = '....kkkkkkkkkk..'; }
    }
  };

  // Собрать набор кадров персонажа
  G.defineCharacter = function (name, opt) {
    G.defineSpriteFn('char:' + name, () => {
      const pal = {
        h: opt.hair || '#3b2a20', s: opt.skin || '#f2c39b', c: opt.shirt || '#2f5bd3',
        C: opt.shirt2 || shadeHex(opt.shirt || '#2f5bd3', -0.22), j: opt.pants || '#4a4560', e: '#1f1a33'
      };
      const set = {};
      ['down', 'up', 'right'].forEach(dir => {
        const base = BODY[dir].slice();
        (opt.style || []).forEach(st => HAIR[st] && HAIR[st](base, dir));
        const frames = [base].concat(STEPS[dir].map(ed => R.variant(base, ed)));
        set[dir] = frames.map(f => R.mapToCanvas(f, pal));
      });
      set.left = set.right.map(R.flip);
      R.chars[name] = set;
      return set.down[0];
    });
  };

  // Набор кадров из готовых карт (кот, робот): { down:[...], up:[...], right:[...] }
  G.defineCharacterMaps = function (name, maps, pal) {
    G.defineSpriteFn('char:' + name, () => {
      const set = {};
      ['down', 'up', 'right'].forEach(dir => { set[dir] = (maps[dir] || maps.down).map(m => R.mapToCanvas(m, pal)); });
      set.left = set.right.map(R.flip);
      R.chars[name] = set;
      return set.down[0];
    });
  };

  function shadeHex(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
    return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(f).map(v => (v < 16 ? '0' : '') + v.toString(16)).join('');
  }
  G.shadeHex = shadeHex;

  /* ---------- Кот Корпус ---------- */
  const CAT_SIT = [
    '................',
    '................',
    '................',
    '................',
    '....k.....k.....',
    '...kok...kok....',
    '...kookkkook....',
    '...koooooook....',
    '...koeooooek....',
    '...kooaxaaok....',
    '....kooooook....',
    '...kooaaaaook...',
    '...kooaaaaook.k.',
    '...kooooooookok.',
    '...koOooooOokk..',
    '....kkkkkkkk....'
  ];
  const CAT_SIT_TAIL = R.variant(CAT_SIT, { 11: '...kooaaaaook.k.', 12: '...kooaaaaookok.', 13: '...kooooooookk..' });
  const CAT_BACK = [
    '................',
    '................',
    '................',
    '................',
    '....k.....k.....',
    '...kok...kok....',
    '...kookkkook....',
    '...koooooook....',
    '...kooOooOok....',
    '...koooooook....',
    '....kooooook....',
    '...kooooooook...',
    '...kooOoOoook...',
    '...kooooooook...',
    '...kooooooookk..',
    '....kkkkkkkkkok.'
  ];
  const CAT_SIDE = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..........k.k...',
    '.........kokok..',
    'kk.......koooek.',
    'kok......kooooak',
    '.kokkkkkkkooaak.',
    '..koooooooooook.',
    '..kooOoooOoook..',
    '..koooooooooook.',
    '..kookkkkkkook..',
    '..kok.......kok.',
    '..kk........kk..'
  ];
  const CAT_SIDE_A = R.variant(CAT_SIDE, { 13: '..kookkkkkkook..', 14: '.kok.........kok', 15: '.kk..........kk.' });
  const CAT_SIDE_B = R.variant(CAT_SIDE, { 14: '...kok.....kok..', 15: '...kk......kk...' });
  const CAT_SIDE_T = R.variant(CAT_SIDE, { 7: '.k.......koooek.', 8: 'kok......kooooak' });
  G.defineCharacterMaps('cat', {
    down: [CAT_SIT, CAT_SIT, CAT_SIT, CAT_SIT_TAIL],
    up: [CAT_BACK, CAT_BACK, CAT_BACK, CAT_BACK],
    right: [CAT_SIDE, CAT_SIDE_A, CAT_SIDE_B, CAT_SIDE_T]
  });

  /* ---------- Робот Хелпдеск ---------- */
  const BOT = [
    '.......r........',
    '.......k........',
    '...kkkkkkkkk....',
    '..knnnnnnnnnk...',
    '..knkkkkkkknk...',
    '..knkbbkbbknk...',
    '..knkbbkbbknk...',
    '..knkkkkkkknk...',
    '..knnnnnnnnnk...',
    '...kkkkkkkkk....',
    '..kNNcccccNNk...',
    '.kNkcgcrcckNk...',
    '.kNkcccccckNk...',
    '..kkNNNNNNkk....',
    '....kNNNNk......',
    '.....kkkk.......'
  ];
  const BOT_UP = R.variant(BOT, { 4: '..knnnnnnnnnk...', 5: '..knnnnnnnnnk...', 6: '..knnNNNnnnnk...', 7: '..knnnnnnnnnk...', 11: '.kNkcccccckNk...' });
  const BOT_SIDE = [
    '.......r........',
    '.......k........',
    '....kkkkkkk.....',
    '...knnnnnnnk....',
    '...knnnkkkkk....',
    '...knnnkbbbk....',
    '...knnnkbbbk....',
    '...knnnkkkkk....',
    '...knnnnnnnk....',
    '....kkkkkkk.....',
    '....kNccccNk....',
    '....kNcgccNk....',
    '....kNccccNk....',
    '.....kNNNNk.....',
    '.....kNNNk......',
    '......kkk.......'
  ];
  const lift = m => m.slice(1).concat(['................']);
  G.defineCharacterMaps('helpdesk', {
    down: [BOT, BOT, lift(BOT), lift(BOT)],
    up: [BOT_UP, BOT_UP, lift(BOT_UP), lift(BOT_UP)],
    right: [BOT_SIDE, BOT_SIDE, lift(BOT_SIDE), lift(BOT_SIDE)]
  });
})();
