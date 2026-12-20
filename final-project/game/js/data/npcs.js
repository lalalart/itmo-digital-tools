/* data/npcs.js: персонажи, их спрайты в мире и стартовые диалоги.

   Поля NPC:
     id, name                  имя в диалоге и подсказке
     room, x, y, dir           где стоит (тайлы) и куда смотрит
     sprite                    набор кадров (G.defineCharacter / defineCharacterMaps), по умолчанию id
     portrait                  портрет в диалоге (data/portraits.js), по умолчанию id
     talk                      id диалога или fn(state) → id; этап 2 добавляет
                               G.dialogue.resolvers для диалогов по главам
     present                   fn(state) → bool: есть ли персонаж в мире (заселение, этап 2)
     wander                    радиус блуждания в тайлах (0: стоит на месте)
     reach                     дальность разговора в px (через стол больше)
     idleAnim                  частота кадра покоя (кот машет хвостом, робот парит)

   Все персонажи вымышленные архетипы. */
(function () {
  'use strict';
  const G = window.G;

  /* ---------- Спрайты людей (кот и робот в sprites.js) ---------- */
  G.defineCharacter('hero', { hair: '#3b2a20', shirt: '#2f5bd3', pants: '#4a4560' });
  G.defineCharacter('manager', { hair: '#7a5230', shirt: '#3fb68b', pants: '#4a4560', style: ['glasses'] });
  G.defineCharacter('keeper', { hair: '#a0522d', shirt: '#8b6fd6', pants: '#4a4560', style: ['long', 'bun'] });
  G.defineCharacter('canon', { hair: '#a7a7b3', shirt: '#4a4560', shirt2: '#322d45', pants: '#252036', skin: '#e9b48c', style: ['beard'] });
  G.defineCharacter('jam', { hair: '#d4574a', shirt: '#f2b13c', pants: '#2f5bd3', style: ['long'] });
  G.defineCharacter('knowitall', { hair: '#e0b040', shirt: '#e8604c', pants: '#4a4560', skin: '#c98f62', style: ['spiky'] });

  /* ---------- Персонажи ---------- */
  G.defineNPC({ id: 'cat', name: 'Кот Корпус', room: 'library', x: 15, y: 4, dir: 'down', wander: 1, speed: 22, idleAnim: 0.7, talk: 'cat.intro' });
  G.defineNPC({ id: 'manager', name: 'Новый менеджер', room: 'office', x: 8, y: 3, dir: 'down', reach: 36, lookAtPlayer: false, talk: 'manager.intro' });
  G.defineNPC({ id: 'keeper', name: 'Хранительница силлабусов', room: 'office', x: 15, y: 3, dir: 'down', talk: 'keeper.intro' });
  G.defineNPC({ id: 'canon', name: 'Строгий Канон', room: 'aud', x: 11, y: 3, dir: 'down', talk: 'canon.intro' });
  G.defineNPC({ id: 'jam', name: 'Мастер джема', room: 'aud', x: 15, y: 6, dir: 'left', talk: 'jam.intro' });
  G.defineNPC({ id: 'knowitall', name: 'Всезнайка из флудилки', room: 'cowork', x: 8, y: 6, dir: 'down', wander: 1, speed: 34, talk: 'knowitall.intro' });
  G.defineNPC({ id: 'helpdesk', name: 'Робот Хелпдеск', room: 'hall', x: 5, y: 4, dir: 'down', idleAnim: 1.6, talk: 'helpdesk.intro' });

  /* ---------- Стартовые диалоги (этап 2 добавит диалоги по главам) ---------- */
  G.defineDialogue('cat.intro', {
    speaker: 'cat',
    nodes: {
      a: {
        text: 'Мрр. Кот Корпус, хранитель фонда. Шифр полки 0.0, раздел «Первокурсники».',
        choices: [
          { text: 'Что ты тут охраняешь?', next: 'b' },
          { text: 'Погладить кота', next: 'pet' },
          { text: 'Хочу сдать факт в фонд', next: 'card' },
          { text: s => 'Сдать в фонд все проверенное (' + G.kb.unshelved().length + ')', if: s => G.kb.unshelved().length > 1, next: 'all' },
          { text: 'Пока, Корпус', end: true }
        ]
      },
      b: { text: ['Полки базы знаний. Сюда ставят только проверенные факты: со ссылкой на силлабус, объявление, ведомость или сервис.', 'Слух в фонд не принимается. Слухи я даже не нюхаю.'], next: 'a' },
      pet: {
        speaker: 'narrator',
        text: s => s.flags['pet:' + s.day + ':done'] ? 'Корпус делает вид, что вы незнакомы. Гладить можно раз в день.' : 'Корпус щурится и разрешает. Нервы +1.',
        do: (s, G) => {
          const k = 'pet:' + s.day;
          if (s.flags[k]) { s.flags[k + ':done'] = true; return; }
          s.flags[k] = true; G.addStat('HT', 1);
        },
        next: 'a'
      },
      card: {
        text: 'Предъявите карточку. Принимаю в фонд только с источником.',
        // kb.js: G.kb.shelve → 'ok' | 'rumor' | 'already' | 'none'
        card: { prompt: 'Предъявить карточку', accept: id => ({ ok: 'accepted', rumor: 'rumor', already: 'already', none: 'rumor' })[G.kb.shelve(id)] },
        choices: [{ text: 'В другой раз', next: 'a' }]
      },
      accepted: { text: s => 'Принято в фонд. Шифр присвоен, полка стала тяжелее. В фонде карточек: ' + Object.keys(s.shelved).length + '.', next: 'card' },
      rumor: { text: ['Слух в фонд не принимается.', 'Источник где? Силлабус, объявление, ведомость, сервис. Сверите, тогда приходите. Шифр для слухов у меня один: «мимо».'], next: 'card' },
      already: { text: 'Эта карточка уже в фонде. Дубликаты я не храню, я не облачный диск.', next: 'card' },
      all: {
        do: () => { G.kb.lastBatch = G.kb.shelveAll(); },
        text: s => {
          const n = G.kb.lastBatch || 0, total = Object.keys(s.shelved).length, next = G.kb.FUND.find(x => x > total);
          return 'Принято в фонд: ' + n + '. Шифры присвоены пачкой, лапой. Всего в фонде: ' + total + '.' + (next ? ' До следующего порога ' + (next - total) + '.' : ' Все пороги взяты, фонд полон.');
        },
        next: 'a'
      }
    }
  });

  G.defineDialogue('manager.intro', {
    speaker: 'manager',
    nodes: {
      a: {
        text: 'Здравствуйте! Я новый менеджер программы. Да, на сайте до сих пор контакт прежнего. Мы в курсе.',
        choices: [
          { text: 'Как писать вам по учебным вопросам?', next: 'b' },
          { text: 'Зайду позже', end: true }
        ]
      },
      b: { text: 'В чат или на почту, тему начинайте с названия курса. Отвечу обязательно. Менеджер у курса один, поэтому иногда не в тот же день.', end: true }
    }
  });

  G.defineDialogue('keeper.intro', {
    speaker: 'keeper',
    nodes: {
      a: {
        text: 'Добрый день. Силлабусы здесь, все до одного. Если силлабус и объявление расходятся, верьте последнему объявлению преподавателя.',
        choices: [
          { text: 'Где искать объявления?', next: 'b' },
          { text: 'Спасибо', end: true }
        ]
      },
      b: { text: 'В чате программы: закреп и тема «Объявления», у каждого курса еще своя тема. Я бы проверяла их каждое утро. Собственно, я так и делаю.', end: true }
    }
  });

  G.defineDialogue('canon.intro', {
    speaker: 'canon',
    nodes: {
      a: {
        text: 'Сдача в срок: полный балл. Каждый день опоздания: минус три. Срок: 23:59 по Москве.',
        choices: [
          { text: 'А если предупредить заранее?', next: 'b' },
          { text: 'Ясно', end: true }
        ]
      },
      b: { text: 'Предупреждение до пары засчитывается. После пары это уже объяснение. Объяснения баллов не добавляют.', next: 'c' },
      c: {
        text: 'Есть чем подтвердить, что вы предупредили?',
        card: { prompt: 'Предъявить карточку', accept: () => 'ok' },
        choices: [{ text: 'Пока нечем', next: 'no' }]
      },
      ok: { text: 'Подтверждение принято. Плюс ноль баллов, минус ноль баллов. Идеально.', end: true },
      no: { text: 'Тогда считаем по общим правилам. Я всегда считаю.', end: true }
    }
  });

  G.defineDialogue('jam.intro', {
    speaker: 'jam',
    nodes: {
      a: {
        text: 'О, новый игрок. Правила простые: тема в 14:00, сдача в 18:00, сон в механику не входит.',
        choices: [
          { text: 'Что за джем?', next: 'b' },
          { text: 'Я просто мимо', next: 'c' }
        ]
      },
      b: { text: 'Игра за день. Команда, тема, бумажный прототип, потом билд. Документацию набираем моноширинным, это традиция.', end: true },
      c: { text: 'Просто мимо тоже механика. Называется «исследование уровня».', end: true }
    }
  });

  G.defineDialogue('knowitall.intro', {
    speaker: 'knowitall',
    nodes: {
      a: {
        text: 'Слушай, я все выяснил. Экзамена не будет. Настоящее расписание в календаре. Хелпдеск решает все с первой заявки. Сто процентов.',
        choices: [
          { text: 'Откуда информация?', next: 'b' },
          { text: 'Записать как факт', next: 'c' },
          { text: 'Ага, спасибо', end: true }
        ]
      },
      b: { text: 'Да все говорят! Ну, в чате кто-то писал. Или мне приснилось. Но звучит правдоподобно?', end: true },
      c: { speaker: 'narrator', text: 'Без источника это слух. Записать можно, но Корпус такое на полку не поставит.', end: true }
    }
  });

  G.defineDialogue('helpdesk.intro', {
    speaker: 'helpdesk',
    nodes: {
      a: {
        text: 'Здравствуйте! Ваше обращение №000001 зарегистрировано. Ваш запрос очень важен для нас.',
        choices: [
          { text: 'Но вопроса еще не было', next: 'b' },
          { text: 'Отменить обращение', next: 'c' }
        ]
      },
      b: { text: 'Статус обращения: «В работе». Среднее время решения: три заявки.', end: true },
      c: { text: 'Обращение №000001 закрыто. Оцените качество обслуживания от 1 до 5.', end: true }
    }
  });
})();
