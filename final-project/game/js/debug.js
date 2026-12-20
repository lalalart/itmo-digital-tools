/* debug.js: window.__game, тестовый интерфейс для автоматического прохождения.
   Мир: state, teleport, teleportTo, interact, talk, advance, choose, presentCard, closeAll.
   Системы: openApp, openItem, topic, compose, addCard, hear, verify, shelve,
   startQuest, completeQuest, gotoDay, endDay, roll/rolls, fast, unlock, unlockAll,
   runFinale, answer, finaleNext, dump. */
(function () {
  'use strict';
  const G = window.G, T = 16;

  function snapshot() {
    const s = G.state, w = G.world, p = w.player;
    return {
      mode: G.mode,
      hero: s.hero.name,
      day: s.day, chapter: G.CHAPTERS[s.day - 1], time: G.fmtTime(s.time),
      stats: Object.assign({}, s.stats),
      room: w.rt ? w.rt.id : null,
      tile: { x: Math.floor(p.x / T), y: Math.floor((p.y - 3) / T) },
      px: { x: Math.round(p.x), y: Math.round(p.y) },
      dir: p.dir,
      target: w.target ? { type: w.target.type, label: w.target.label, id: w.target.type === 'npc' ? w.target.npc.id : w.target.type === 'door' ? 'door:' + w.target.door.to : w.target.obj.id } : null,
      npcs: w.npcs.filter(n => n.present).map(n => ({ id: n.id, x: Math.floor(n.x / T), y: Math.floor((n.y - 3) / T) })),
      dialogue: G.dialogue.snapshot(),
      panel: document.getElementById('panel').classList.contains('hidden') ? null : document.getElementById('panel').dataset.kind,
      flags: Object.assign({}, s.flags),
      cards: s.cards.slice(),
      rumors: Object.assign({}, s.rumors),
      shelved: Object.keys(s.shelved),
      quests: Object.keys(s.quests).reduce((o, id) => { const q = s.quests[id]; o[id] = { status: q.status, steps: Object.keys(q.steps).filter(k => q.steps[k]) }; return o; }, {}),
      unlocked: Object.keys(s.unlocked),
      laptop: G.laptop ? { app: G.laptop.app, compose: G.laptop.compose ? { id: G.laptop.compose.id, result: G.laptop.compose.result } : null } : null,
      roll: G.mode === 'roll',
      finale: s.finale ? { view: G.finale.view, i: s.finale.i, attempt: s.finale.attempt, score: s.finale.score, grade: s.finale.grade, done: s.finale.done } : null,
      visited: Object.keys(s.visited),
      errors: G.errors.slice()
    };
  }

  const api = {
    version: 1,
    state: snapshot,
    rooms: () => Object.keys(G.data.rooms),
    // начать игру, минуя титульный экран
    start(name) {
      if (G.mode === 'title') { G.ui.hideTitle(); G.startNewGame(name || 'Тест'); }
      return snapshot();
    },
    // координаты в тайлах; без координат: точка появления комнаты
    teleport(room, x, y, dir) {
      const def = G.data.rooms[room || G.state.room];
      if (!def) throw new Error('нет комнаты ' + room);
      if (G.mode === 'title') api.start();
      api.closeAll();
      G.world.teleport(def.id, x == null ? def.spawn[0] : x, y == null ? def.spawn[1] : y, dir || 'down');
      return snapshot();
    },
    // встать рядом с NPC лицом к нему (комната NPC загружается сама)
    teleportTo(npcId) {
      const def = G.data.npcs[npcId];
      if (!def) throw new Error('нет персонажа ' + npcId);
      api.teleport(def.room, def.x, def.y + 1, 'up');
      const n = G.world.npcs.find(m => m.id === npcId);
      const tries = [[0, 1, 'up'], [0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left'], [0, 2, 'up']];
      for (const [dx, dy, dir] of tries) {
        const nx = Math.floor(n.x / T) + dx, ny = Math.floor((n.y - 3) / T) + dy;
        G.world.teleport(def.room, nx, ny, dir);
        const p = G.world.player;
        if (!G.world.blocked(p.x, p.y, p)) {
          G.world.updateTarget();
          if (G.world.target && G.world.target.type === 'npc' && G.world.target.npc.id === npcId) return snapshot();
        }
      }
      return snapshot();
    },
    interact() {
      if (G.mode !== 'play') return false;
      G.world.updateTarget();
      return G.world.interact();
    },
    talk(npcId) {
      const def = G.data.npcs[npcId];
      api.closeAll();
      G.dialogue.talk(def);
      return snapshot();
    },
    advance() { G.dialogue.advance(); return snapshot(); },
    // выбрать вариант ответа (с нуля); текст допечатывается сам
    choose(i) { const ok = G.dialogue.choose(i); return ok ? snapshot() : false; },
    presentCard(id) { G.dialogue.presentCard(id); return snapshot(); },
    // Закрыть все окна. Закрытие может открыть следующее (полночь → итоги → утро),
    // поэтому закрываем по кругу, пока окна не кончатся, и не подменяем режим вслепую.
    closeAll() {
      const open = () => !!G.dialogue.current || !document.getElementById('panel').classList.contains('hidden');
      if (G.mode === 'roll' && G.stats._finish) G.stats._finish();     // кубики докатываются, как по клику
      for (let i = 0; i < 12 && open(); i++) { G.dialogue.close(); G.ui.closePanel(); }
      if (open()) throw new Error('closeAll: окно не закрывается');
      if (G.mode !== 'title' && G.mode !== 'play') G.setMode('play');
      return snapshot();
    },
    setStat(id, v) { G.setStat(id, v); return snapshot(); },
    setTime(min) { G.state.time = min; G.emit('time:change', G.state.time); return snapshot(); },
    errors: () => G.errors.slice(),

    /* ---------- Этап 2 ---------- */
    // Открыть приложение ноутбука: isu | myitmo | lms | mail | chat | table
    openApp(name) { if (G.mode === 'dialogue') G.dialogue.close(); G.laptop.openApp(name); return snapshot(); },
    // Выбрать элемент в открытом приложении (страница ИСУ, письмо)
    openItem(id) { return G.laptop.selectItem(id) ? snapshot() : false; },
    topic(id) { G.laptop.topic = id; G.laptop._topicJump = id; G.laptop.render(); return snapshot(); },
    // Собрать и отправить письмо: compose('sep-mail-manager', [1, 1, 0, 0]) → true | false
    compose(id, picks) {
      const app = (G.chapterList().find(ch => Object.keys(ch.laptop || {}).some(a => (ch.laptop[a].compose || []).some(c => c.id === id))) || {}).laptop;
      const appId = app ? Object.keys(app).find(a => (app[a].compose || []).some(c => c.id === id)) : 'mail';
      api.openApp(appId);
      G.laptop.startCompose(id, appId);
      (picks || []).forEach((o, b) => G.laptop.pick(b, o));
      return G.laptop.send();
    },
    addCard(id) { return G.kb.add(id, 'тест'); },
    hear(id) { return G.kb.hear(id); },
    verify(id) { return G.kb.verify(id, 'тест'); },
    shelve(id) { return G.kb.shelve(id); },
    startQuest(id) { return G.quests.start(id); },
    // Закрыть поручение сразу (если не выдано, выдать и закрыть)
    completeQuest(id) { G.quests.start(id); return G.quests.complete(id); },
    // Перейти к утру дня n (1–5). quiet: без вступления
    gotoDay(n, quiet) {
      api.closeAll();
      G.day.ending = false;
      G.day.begin(n, { quiet: !!quiet });
      return snapshot();
    },
    endDay() { api.closeAll(); G.day.end(); return snapshot(); },
    // Заранее задать значения кубиков: rolls([1, 2, 3]): следующий 3d6 даст 6
    rolls(arr) { G.stats.forced = (arr || []).slice(); return G.stats.forced.length; },
    fast(on) { G.stats.speed = on === false ? 1 : 0; return G.stats.speed; },
    unlock(id) { return G.unlocks.unlock(id, true); },
    unlockAll() { Object.keys(G.unlocks.rules).forEach(id => G.unlocks.unlock(id, true)); return snapshot(); },
    runFinale() { api.closeAll(); G.finale.start(); if (G.finale.view === 'intro') { G.finale.view = 'q'; G.finale.render(); } return snapshot(); },
    answer(cardId) { return G.finale.answer(cardId || null); },
    finaleNext() { G.finale.next(); return snapshot(); },
    questions: () => G.finale.questions().map(q => ({ id: q.id, accept: q.accept || [], partial: q.partial || [] })),
    // Полный снимок для отладки: состояние, главы, поручения с шагами, база знаний
    dump() {
      const s = G.state;
      return JSON.parse(JSON.stringify({
        state: s,
        mode: G.mode,
        chapter: (G.chapter() || {}).id || null,
        chapters: G.chapterList().map(c => ({ id: c.id, day: c.day, quests: (c.quests || []).map(q => q.id), cards: Object.keys(c.cards || {}).length, session: (c.session || []).length })),
        quests: Object.keys(G.quests.index).map(id => {
          const d = G.quests.index[id], q = s.quests[id];
          return { id, day: d.day, title: d.title, status: q ? q.status : 'hidden', steps: (d.steps || []).map(st => ({ id: st.id, done: !!(q && q.steps[st.id]) })) };
        }),
        kb: { cards: s.cards.map(id => ({ id, title: (G.data.cards[id] || {}).title })), rumors: s.rumors, shelved: Object.keys(s.shelved) },
        residents: G.unlocks.rules,
        save: G.save.has(),
        errors: G.errors
      }));
    }
  };
  window.__game = api;
  G.on('ready', () => { api.ready = true; });
})();
