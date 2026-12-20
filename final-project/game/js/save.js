/* save.js: сохранение в localStorage. Автосейв в начале каждого дня
   (time.js вызывает G.save.write) и после сессии. «Начать заново» в меню
   стирает сохранение. Если localStorage недоступен, игра идет без сохранений. */
(function () {
  'use strict';
  const G = window.G;
  const KEY = 'itmo-dh-game-v2';

  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  G.save = {
    KEY,
    has() {
      const ls = store();
      if (!ls) return false;
      try {
        const raw = ls.getItem(KEY);
        if (!raw) return false;
        const st = JSON.parse(raw);
        return !!(st && st.version === G.newState().version);
      } catch (e) { return false; }
    },
    raw() { const ls = store(); try { return ls ? ls.getItem(KEY) : null; } catch (e) { return null; } },
    write() {
      const ls = store();
      if (!ls) return false;
      try {
        ls.setItem(KEY, JSON.stringify(G.state));
        G.emit('save:write', { day: G.state.day });
        return true;
      } catch (e) { return false; }
    },
    clear() { const ls = store(); try { if (ls) ls.removeItem(KEY); } catch (e) { /* нет доступа */ } },
    // Загрузить сохранение: состояние на начало сохраненного дня
    load() {
      const raw = G.save.raw();
      if (!raw) return false;
      let st;
      try { st = JSON.parse(raw); } catch (e) { return false; }
      if (!st || st.version !== G.newState().version) return false;
      G.loading = true;
      G.state = Object.assign(G.newState(st.hero && st.hero.name), st);
      // старое сохранение с нулевыми Нервами: день начинается после академа
      if (G.state.stats.HT <= 0) G.state.stats.HT = 3;
      G.loading = false;
      G.day.snapshot = raw;
      const room = G.data.rooms[st.room] ? st.room : 'dorm';
      const tx = Math.floor((st.pos && st.pos.x || 0) / G.TILE), ty = Math.floor(((st.pos && st.pos.y || 0) - 3) / G.TILE);
      G.world.enter(room, tx || G.data.rooms[room].spawn[0], ty || G.data.rooms[room].spawn[1], st.dir || 'down', { silent: true });
      G.setMode('play');
      G.emit('game:load', G.state);
      G.emit('time:change', G.state.time);
      G.ui.renderHUD();
      G.ui.toast('Продолжаем с утра: день ' + G.state.day + ', ' + (G.CHAPTERS[G.state.day - 1] || '') + '. Сохранение делается утром каждого дня.');
      return true;
    }
  };

  G.on('game:restart', () => G.save.clear());
})();
