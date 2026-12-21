/* world.js: комнаты, столкновения, двери, NPC в комнатах, герой, поиск цели для «E». */
(function () {
  'use strict';
  const G = window.G, T = 16;

  const W = G.world = {
    rt: null,          // текущая комната (runtime)
    npcs: [],          // NPC текущей комнаты
    target: null,      // то, с чем сейчас можно взаимодействовать
    player: { x: 0, y: 0, dir: 'down', frame: 0, animT: 0, moving: false, sprite: 'hero' },
    speed: 70,         // пикселей в секунду
    transition: null
  };

  /* ---------- Сборка комнаты из данных ---------- */
  function boxMap(w, h) {
    const rows = [];
    for (let y = 0; y < h; y++) {
      if (y === 0 || y === h - 1) rows.push('#'.repeat(w));
      else if (y === 1) rows.push('#' + '='.repeat(w - 2) + '#');
      else rows.push('#' + '.'.repeat(w - 2) + '#');
    }
    return rows;
  }

  W.build = function (roomId) {
    const def = G.data.rooms[roomId];
    if (!def) throw new Error('нет комнаты ' + roomId);
    const size = def.size || [20, 11];
    const rows = (def.map ? def.map.slice() : boxMap(size[0], size[1])).map(r => r.split(''));
    const doors = (def.doors || []).map(d => Object.assign({}, d));
    doors.forEach(d => {
      // дверь в верхней стене остается частью стены, в боковой и нижней это проем
      d.top = rows[d.y][d.x] === '=';
      if (!d.top) rows[d.y][d.x] = '_';
    });
    const rt = {
      id: def.id, def,
      w: rows[0].length, h: rows.length,
      rows: rows.map(r => r.join('')),
      doors,
      objects: (def.objects || []).map(o => Object.assign({ w: 1, h: 1 }, o)),
      tile(tx, ty) {
        if (ty < 0 || ty >= this.h || tx < 0 || tx >= this.w) return '#';
        return this.rows[ty][tx];
      },
      doorAt(tx, ty) { return this.doors.find(d => d.x === tx && d.y === ty) || null; }
    };
    // этап 2: обустройство и заселение добавляют объекты по состоянию
    G.emit('room:build', rt);
    rt.objects.forEach(o => {
      if (o.w == null) o.w = 1;               // объекты из room:build приходят без размеров
      if (o.h == null) o.h = 1;
      if (o.solid === undefined) o.solid = !o.layer;
    });
    return rt;
  };

  function spawnNPCs(rt) {
    const list = [];
    Object.values(G.data.npcs).forEach(def => {
      if (def.room !== rt.id) return;
      list.push({
        id: def.id, def,
        x: def.x * T + 8, y: def.y * T + 14,
        home: { x: def.x * T + 8, y: def.y * T + 14 },
        dir: def.dir || 'down', frame: 0, animT: 0,
        sprite: def.sprite || def.id,
        shadow: def.shadow,
        present: true, wanderT: 1 + Math.random() * 2, goal: null
      });
    });
    return list;
  }
  W.refreshPresence = function () {
    W.npcs.forEach(n => {
      n.present = typeof n.def.present === 'function' ? !!n.def.present(G.state, G) : n.def.present !== false;
    });
  };

  /* ---------- Вход в комнату ---------- */
  W.enter = function (roomId, tx, ty, dir, opts) {
    opts = opts || {};
    const from = W.rt && W.rt.id;
    W.rt = W.build(roomId);
    W.npcs = spawnNPCs(W.rt);
    W.refreshPresence();
    const p = W.player;
    p.x = tx * T + 8; p.y = ty * T + 14; p.dir = dir || p.dir; p.frame = 0; p.moving = false;
    G.state.room = roomId;
    G.state.pos = { x: p.x, y: p.y };
    G.state.dir = p.dir;
    G.render.invalidate();
    const first = !G.state.visited[roomId];
    G.state.visited[roomId] = true;
    W.updateTarget();
    G.emit('room:enter', { from, to: roomId, first, silent: !!opts.silent });
  };
  W.rebuild = function () {
    if (!W.rt) return;
    const p = W.player;
    const keep = W.npcs.map(n => ({ id: n.id, x: n.x, y: n.y, dir: n.dir }));
    W.rt = W.build(W.rt.id);
    W.npcs = spawnNPCs(W.rt);
    keep.forEach(k => { const n = W.npcs.find(m => m.id === k.id); if (n) Object.assign(n, { x: k.x, y: k.y, dir: k.dir }); });
    W.refreshPresence();
    G.render.invalidate();
    p.frame = p.frame || 0;
  };

  // Переход через дверь с затемнением
  W.go = function (door) {
    if (W.transition) return;
    W.transition = { door, t: 0, swapped: false };
    G.setMode('transition');
    G.emit('door', door);
  };

  /* ---------- Столкновения ---------- */
  function tileSolid(tx, ty) {
    const t = W.rt.tile(tx, ty);
    if (t === '#') return true;
    if (t === '=') return !W.rt.doorAt(tx, ty);
    return false;
  }
  function objBox(o) {
    if (o.box) return { x: o.x * T + o.box[0], y: o.y * T + o.box[1], w: o.box[2], h: o.box[3] };
    return { x: o.x * T, y: o.y * T, w: o.w * T, h: o.h * T };
  }
  W.objBox = objBox;
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function feetBox(x, y) { return { x: x - 5, y: y - 5, w: 10, h: 5 }; }

  W.blocked = function (x, y, self) {
    const fb = feetBox(x, y);
    const x0 = Math.floor(fb.x / T), x1 = Math.floor((fb.x + fb.w - 0.01) / T);
    const y0 = Math.floor(fb.y / T), y1 = Math.floor((fb.y + fb.h - 0.01) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileSolid(tx, ty)) return true;
    for (const o of W.rt.objects) if (o.solid && !o.hidden && overlap(fb, objBox(o))) return true;
    for (const n of W.npcs) {
      if (n === self || !n.present) continue;
      if (overlap(fb, { x: n.x - 6, y: n.y - 6, w: 12, h: 6 })) return true;
    }
    if (self && self !== W.player && overlap(fb, feetBox(W.player.x, W.player.y))) return true;
    return false;
  };

  function moveActor(a, dx, dy) {
    let moved = false;
    if (dx) {
      const nx = a.x + dx;
      if (!W.blocked(nx, a.y, a)) { a.x = nx; moved = true; }
    }
    if (dy) {
      const ny = a.y + dy;
      if (!W.blocked(a.x, ny, a)) { a.y = ny; moved = true; }
    }
    return moved;
  }

  /* ---------- Цель для «E» ---------- */
  const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  W.updateTarget = function () {
    const p = W.player, rt = W.rt;
    if (!rt) { W.target = null; return; }
    const v = DIRV[p.dir];
    const probe = { x: p.x + v[0] * 10, y: p.y - 3 + v[1] * 10 };
    let best = null, bestD = 1e9;
    W.npcs.forEach(n => {
      if (!n.present) return;
      const d = Math.hypot(n.x - probe.x, (n.y - 4) - probe.y);
      if (d < (n.def.reach || 13) && d < bestD) { bestD = d; best = { type: 'npc', npc: n, px: n.x, py: n.y - 16, label: n.def.name }; }
    });
    rt.objects.forEach(o => {
      if (!o.interact || o.hidden) return;
      const b = objBox(o);
      // настенные объекты доступны снизу, их «тело» продлеваем до пола
      const box = o.layer === 'wall' ? { x: b.x, y: b.y, w: b.w, h: b.h + 8 } : b;
      const m = 5;
      if (probe.x >= box.x - m && probe.x <= box.x + box.w + m && probe.y >= box.y - m && probe.y <= box.y + box.h + m) {
        const cx = Math.max(box.x, Math.min(probe.x, box.x + box.w)), cy = Math.max(box.y, Math.min(probe.y, box.y + box.h));
        const d = Math.hypot(cx - probe.x, cy - probe.y) + 0.5;
        if (d < bestD) {
          bestD = d;
          const top = o.promptAt ? o.promptAt : [b.x + b.w / 2, b.y];
          best = { type: 'object', obj: o, px: top[0], py: top[1] + 2, label: o.label || o.kind };
        }
      }
    });
    // дверь перед героем: подсказка, куда она ведет (двери в холле без табличек иначе одинаковые)
    if (!best) {
      const near = rt.doors.find(d => Math.hypot(d.x * T + 8 - probe.x, d.y * T + 8 - probe.y) < 24);
      const to = near && G.data.rooms[near.to];
      if (to) best = { type: 'door', door: near, px: near.x * T + 8, py: near.y * T + (near.top ? 4 : -2), label: 'Дверь: ' + to.name };
    }
    const changed = (W.target && W.target.label) !== (best && best.label);
    W.target = best;
    if (changed) G.emit('target', best);
  };

  /* ---------- Взаимодействие ---------- */
  // «Трогал сегодня»: маячок над объектом или жителем гаснет до следующего дня
  function touchKey(kind, id) { return 'touch:' + G.state.day + ':' + (kind === 'npc' ? 'npc' : W.rt.id) + ':' + id; }
  W.touched = (kind, id) => !!G.state.seen[touchKey(kind, id)];

  W.interact = function () {
    const t = W.target;
    if (!t) return false;
    if (t.type === 'npc') G.state.seen[touchKey('npc', t.npc.id)] = true;
    else if (t.type === 'object') G.state.seen[touchKey('obj', t.obj.id)] = true;
    if (t.type === 'npc') {
      const n = t.npc, p = W.player;
      const dx = p.x - n.x, dy = p.y - n.y;
      n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      n.frame = 0;
      G.emit('interact', { type: 'npc', id: n.id });
      G.dialogue.talk(n.def);
      return true;
    }
    if (t.type === 'door') { W.go(t.door); return true; }
    const o = t.obj;
    G.emit('interact', { type: 'object', id: o.id, kind: o.kind });
    const act = o.interact;
    if (typeof act === 'function') act(o, G.state, G);
    else if (G.data.actions[act]) G.data.actions[act](o, G.state, G);
    else if (G.data.dialogues[act]) G.dialogue.open(act, { object: o });
    else console.warn('нет действия', act);
    return true;
  };

  /* ---------- Обновление ---------- */
  function updatePlayer(dt) {
    const p = W.player;
    const ax = G.input.axis();
    let dx = ax.x, dy = ax.y;
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    p.moving = !!(dx || dy);
    if (p.moving) {
      if (Math.abs(ax.x) && !ax.y) p.dir = ax.x > 0 ? 'right' : 'left';
      else if (ax.y && !ax.x) p.dir = ax.y > 0 ? 'down' : 'up';
      else if (ax.x && ax.y && p.dir !== (ax.x > 0 ? 'right' : 'left') && p.dir !== (ax.y > 0 ? 'down' : 'up')) p.dir = ax.y > 0 ? 'down' : 'up';
      const sp = W.speed * dt;
      const moved = moveActor(p, dx * sp, dy * sp);
      p.animT += dt;
      p.frame = moved ? [1, 0, 2, 0][Math.floor(p.animT * 8) % 4] : 0;
    } else { p.frame = 0; p.animT = 0; }
    G.state.pos.x = p.x; G.state.pos.y = p.y; G.state.dir = p.dir;

    // дверь под ногами
    const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
    const d = W.rt.doorAt(tx, ty);
    if (d && p.moving) { W.go(d); return; }

    W.updateTarget();
    if (G.input.consume('act')) W.interact();
  }

  function updateNPCs(dt) {
    const p = W.player;
    W.npcs.forEach(n => {
      if (!n.present) return;
      const near = Math.hypot(p.x - n.x, p.y - n.y) < 30;
      const r = n.def.wander || 0;
      if (n.goal && G.mode === 'play' && !near) {
        const gx = n.goal.x - n.x, gy = n.goal.y - n.y;
        const dist = Math.hypot(gx, gy);
        if (dist < 1) { n.goal = null; n.frame = 0; }
        else {
          const sp = Math.min(dist, (n.def.speed || 28) * dt);
          const mx = gx / dist * sp, my = gy / dist * sp;
          n.dir = Math.abs(gx) > Math.abs(gy) ? (gx > 0 ? 'right' : 'left') : (gy > 0 ? 'down' : 'up');
          if (!moveActor(n, mx, my)) { n.goal = null; n.frame = 0; }
          else { n.animT += dt; n.frame = [1, 0, 2, 0][Math.floor(n.animT * 6) % 4]; }
        }
      } else {
        n.frame = 0;
        if (near && G.mode === 'play' && n.def.lookAtPlayer !== false) {
          const dx = p.x - n.x, dy = p.y - n.y;
          n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        }
        if (r && G.mode === 'play' && !near) {
          n.wanderT -= dt;
          if (n.wanderT <= 0) {
            n.wanderT = 2 + Math.random() * 3;
            const gx = n.home.x + Math.round((Math.random() * 2 - 1) * r) * T;
            const gy = n.home.y + Math.round((Math.random() * 2 - 1) * r) * T;
            if (!W.blocked(gx, gy, n)) n.goal = { x: gx, y: gy };
          }
        }
      }
      // кадр покоя может анимироваться (кот моргает хвостом)
      if (!n.goal && n.def.idleAnim) n.frame = Math.floor(G.t * n.def.idleAnim) % 2 ? 3 : 0;
    });
  }

  function updateTransition(dt) {
    const tr = W.transition, fade = document.getElementById('fade');
    tr.t += dt;
    if (!tr.swapped && tr.t >= 0.18) {
      tr.swapped = true;
      const d = tr.door;
      W.enter(d.to, d.tx, d.ty, d.dir || W.player.dir);
    }
    const a = tr.t < 0.18 ? tr.t / 0.18 : Math.max(0, 1 - (tr.t - 0.18) / 0.18);
    fade.style.opacity = a.toFixed(2);
    if (tr.t >= 0.36) {
      fade.style.opacity = '0';
      W.transition = null;
      G.setMode('play');
    }
  }

  G.on('update', dt => {
    if (!W.rt) return;
    if (G.mode === 'transition' && W.transition) updateTransition(dt);
    else if (G.mode === 'play') updatePlayer(dt);
    updateNPCs(dt);
  });

  // Телепорт для отладки и тестов: координаты в тайлах
  W.teleport = function (roomId, tx, ty, dir) {
    W.transition = null;
    document.getElementById('fade').style.opacity = '0';
    W.enter(roomId || W.rt.id, tx, ty, dir);
    if (G.mode === 'transition') G.setMode('play');
  };

  G.on('ready', () => {
    // титульный экран показывает холл с жителями
    const t = G.data.rooms[G.TITLE_ROOM || 'hall'];
    if (t) { W.rt = W.build(t.id); W.npcs = spawnNPCs(W.rt); W.refreshPresence(); W.player.x = -100; W.player.y = -100; }
  });
})();
