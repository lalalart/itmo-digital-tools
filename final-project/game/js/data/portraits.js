/* data/portraits.js: портреты для диалогов 24×24 по мотивам карт PERSON, CAT,
   ROBOT из диздока. Карта символов → canvas, фон портрета из палитры диздока.
   Символы: h волосы, s кожа, e глаз, x румянец, R рот, c одежда, C тень одежды. */
(function () {
  'use strict';
  const G = window.G, R = G.render;

  const PERSON = [
    '........................',
    '........................',
    '........kkkkkkkk........',
    '......kkhhhhhhhhkk......',
    '.....khhhhhhhhhhhhk.....',
    '....khhhhhhhhhhhhhhk....',
    '....khhhhhhhhhhhhhhk....',
    '....khhsssssssssshhk....',
    '....khsshhsssshhsshk....',
    '....ksssPessssPesssk....',
    '....ksssheesssheesssk...',
    '....kssssssssssssssk....',
    '....ksSxssssssssxSsk....',
    '....kssssssRRssssssk....',
    '.....kssssssssssssk.....',
    '......kkssssssssk.......',
    '.........kssssk.........',
    '.......kccssssccck......',
    '....kkcccccsscccccckk...',
    '...kcccccccCCccccccck...',
    '..kccccccccccccccccccck.',
    '..kCccccccccccccccccCk..',
    '.kCccccccccccccccccccCk.',
    '.kCccccccccccccccccccCk.'
  ];
  // строки, где ширина «уехала» при наборе, выравниваем явно
  PERSON[9] = '....k' + 'sss' + 'Pe' + 'ssss' + 'Pe' + 'sss' + 'k....';
  PERSON[10] = '....k' + 'sss' + 'ee' + 'ssss' + 'ee' + 'sss' + 'k....';
  PERSON[15] = '......kk' + 'ssssssss' + 'kk......';
  PERSON[12] = '....k' + 'ss' + 'x' + 'ssssssss' + 'x' + 'ss' + 'k....';
  PERSON[17] = '.......k' + 'cc' + 'ssss' + 'cc' + 'k.......';
  PERSON[18] = '....kk' + 'ccccc' + 'ss' + 'ccccc' + 'kk....';
  PERSON[19] = '...k' + 'ccccccc' + 'CC' + 'ccccccc' + 'k...';
  PERSON[20] = '..k' + 'c'.repeat(18) + 'k..';
  PERSON[21] = '..kC' + 'c'.repeat(16) + 'Ck..';
  PERSON[22] = PERSON[23] = '.kC' + 'c'.repeat(18) + 'Ck.';

  function setPx(rows, y, x, ch) { if (rows[y] && x >= 0 && x < rows[y].length) rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); }
  function hline(rows, y, x0, x1, ch) { for (let x = x0; x <= x1; x++) setPx(rows, y, x, ch); }

  const MODS = {
    long(r) {
      for (let y = 7; y <= 19; y++) { setPx(r, y, 3, 'k'); setPx(r, y, 4, 'h'); setPx(r, y, 19, 'h'); setPx(r, y, 20, 'k'); }
      for (let y = 15; y <= 19; y++) { setPx(r, y, 5, 'h'); setPx(r, y, 18, 'h'); }
      setPx(r, 20, 3, 'k'); setPx(r, 20, 4, 'k'); setPx(r, 20, 5, 'k'); setPx(r, 20, 18, 'k'); setPx(r, 20, 19, 'k'); setPx(r, 20, 20, 'k');
    },
    bun(r) {
      r[0] = '.........kkkkkk.........';
      r[1] = '........khhhhhhk........';
      hline(r, 2, 9, 14, 'h');
    },
    spiky(r) {
      r[0] = '.....k....k...k....k....';
      r[1] = '.....kk..khk.khk..kk....';
      r[2] = '.....khkkhhhkhhhkkhk....';
      r[3] = '.....khhhhhhhhhhhhhk....';
    },
    glasses(r) {
      hline(r, 8, 6, 10, 'k'); hline(r, 8, 13, 17, 'k');
      [9, 10].forEach(y => { setPx(r, y, 6, 'k'); setPx(r, y, 10, 'k'); setPx(r, y, 13, 'k'); setPx(r, y, 17, 'k'); setPx(r, y, 7, 'B'); setPx(r, y, 16, 'B'); });
      hline(r, 11, 6, 10, 'k'); hline(r, 11, 13, 17, 'k');
      hline(r, 9, 11, 12, 'k');
      hline(r, 9, 4, 5, 'k'); hline(r, 9, 18, 19, 'k');
    },
    beard(r) {
      setPx(r, 11, 5, 'h'); setPx(r, 11, 18, 'h');
      hline(r, 12, 5, 6, 'h'); hline(r, 12, 17, 18, 'h');
      hline(r, 13, 5, 18, 'h'); setPx(r, 13, 11, 'R'); setPx(r, 13, 12, 'R');
      hline(r, 12, 10, 13, 'h');
      hline(r, 14, 6, 17, 'h');
      hline(r, 15, 8, 15, 'h');
    },
    lanyard(r) {
      setPx(r, 18, 9, 'R'); setPx(r, 18, 14, 'R');
      setPx(r, 19, 10, 'R'); setPx(r, 19, 13, 'R');
      setPx(r, 20, 11, 'R'); setPx(r, 20, 12, 'R');
      hline(r, 21, 10, 13, 'P'); hline(r, 22, 10, 13, 'P'); setPx(r, 22, 11, 'b'); setPx(r, 22, 12, 'b');
    },
    earrings(r) { setPx(r, 13, 4, 'y'); setPx(r, 13, 19, 'y'); },
    headphones(r) {
      hline(r, 3, 6, 17, 'K');
      for (let y = 4; y <= 6; y++) { setPx(r, y, 4, 'K'); setPx(r, y, 19, 'K'); }
      for (let y = 8; y <= 12; y++) { setPx(r, y, 3, 'k'); setPx(r, y, 4, 'r'); setPx(r, y, 19, 'r'); setPx(r, y, 20, 'k'); }
    },
    smirk(r) { setPx(r, 13, 11, 's'); setPx(r, 13, 12, 'R'); setPx(r, 13, 13, 'R'); setPx(r, 12, 14, 'R'); },
    tired(r) { hline(r, 11, 8, 9, 'S'); hline(r, 11, 14, 15, 'S'); },
    collarWhite(r) { setPx(r, 17, 8, 'P'); setPx(r, 17, 9, 'P'); setPx(r, 17, 14, 'P'); setPx(r, 17, 15, 'P'); hline(r, 18, 9, 10, 'P'); hline(r, 18, 13, 14, 'P'); }
  };

  const CAT = [
    '........................',
    '........................',
    '...kk..............kk...',
    '...kok............kok...',
    '...koxk..........kxok...',
    '...koxok........koxok...',
    '...koooookkkkkkkooooo...',
    '...koooooooooooooooook..',
    '..koooooooooooooooooook.',
    '..koooggkoooooookggooook',
    '..kooogkgooooooogkgooook',
    '..kooooggoooooooggoooook',
    '..koooooooooxxooooooook.',
    'PPkooooooaaakkaaaoooookP',
    '.Pkoooooaakaakaaooooook.',
    '...kooooooaaaaaaoooook..',
    '....koooooooooooooook...',
    '.....kkbbbbbbbbbbkk.....',
    '....koooaaayyaaaooook...',
    '...kooooaaaaaaaaoooook..',
    '..koooooaaaaaaaaooooook.',
    '..koooooooooooooooooook.',
    '.kOooooooooooooooooooOk.',
    '.kOooooooooooooooooooOk.'
  ];
  // выравнивание строк кота по ширине 24
  CAT[6] = '...k' + 'oooo' + 'kkkkkkkk' + 'oooo' + 'k...';
  CAT[7] = '...k' + 'o'.repeat(16) + 'k...';
  CAT[8] = '..k' + 'o'.repeat(18) + 'k..';
  CAT[9] = '..k' + 'ooo' + 'ggg' + 'oooooo' + 'ggg' + 'ooo' + 'k..';
  CAT[10] = '..k' + 'ooo' + 'gkg' + 'oooooo' + 'gkg' + 'ooo' + 'k..';
  CAT[11] = '..k' + 'ooo' + 'gkg' + 'oooooo' + 'gkg' + 'ooo' + 'k..';
  CAT[12] = '..k' + 'oooooooo' + 'xx' + 'oooooooo' + 'k..';
  CAT[13] = 'PPk' + 'ooooo' + 'aaa' + 'kk' + 'aaa' + 'ooooo' + 'kPP';
  CAT[14] = '.Pk' + 'oooo' + 'aaa' + 'k' + 'aa' + 'k' + 'aaa' + 'oooo' + 'kP.';
  CAT[15] = '...k' + 'ooooo' + 'aaaaaa' + 'ooooo' + 'k...';
  CAT[16] = '....k' + 'o'.repeat(14) + 'k....';
  CAT[17] = '.....kk' + 'bbbbbbbbbb' + 'kk.....';
  CAT[18] = '....k' + 'ooo' + 'aaa' + 'yy' + 'aaa' + 'ooo' + 'k....';
  CAT[19] = '...k' + 'oooo' + 'aaaaaaaa' + 'oooo' + 'k...';
  CAT[20] = '..k' + 'ooooo' + 'aaaaaaaa' + 'ooooo' + 'k..';
  CAT[21] = '..k' + 'o'.repeat(18) + 'k..';
  CAT[22] = CAT[23] = '.kO' + 'o'.repeat(18) + 'Ok.';

  const ROBOT = [
    '...........rr...........',
    '...........kk...........',
    '...........kk...........',
    '....kkkkkkkkkkkkkkkk....',
    '...knnnnnnnnnnnnnnnnk...',
    '...knkkkkkkkkkkkkkknk...',
    '...knkKKKKKKKKKKKKknk...',
    '...knkKKbbKKKKbbKKknk...',
    '...knkKKbbKKKKbbKKknk...',
    '...knkKKKKKKKKKKKKknk...',
    '...knkKKKbbbbbbKKKknk...',
    '...knkKKKKKKKKKKKKknk...',
    '...knkkkkkkkkkkkkkknk...',
    '...knnnnnnnnnnnnnnnnk...',
    '....kkkkkkkkkkkkkkkk....',
    '.........kNNNNk.........',
    '......kkkkkkkkkkkk......',
    '....kkNNNNNNNNNNNNkk....',
    '...kNNccccccccccccNNk...',
    '..kNNcgcycrcccccccccNNk.',
    '..kNNccccccccccccccNNk..',
    '.kNNNccccPPPPPPccccNNNk.',
    '.kNNNccccPqqqqPccccNNNk.',
    '.kNNNccccPPPPPPccccNNNk.'
  ];
  ROBOT[19] = '..kNN' + 'cgcycrcccccccc' + 'NNk..';

  function make(map, pal, bg) {
    const c = document.createElement('canvas');
    c.width = 24; c.height = 24;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 24, 24);
    x.drawImage(R.mapToCanvas(map, pal), 0, 0);
    c.bg = bg;
    return c;
  }
  function person(mods, pal) {
    const rows = PERSON.slice();
    (mods || []).forEach(m => MODS[m](rows));
    return rows;
  }

  // Портреты по id NPC (и 'hero'). Цвета из диздока.
  const DEF = {
    hero: { map: () => person([]), pal: { h: '#3b2a20', c: '#2f5bd3', C: '#2348a8' }, bg: '#cfe0ff' },
    // внешности героя на выбор (js/data/heroes.js)
    'hero-a': { map: () => person([]), pal: { h: '#3b2a20', c: '#2f5bd3', C: '#2348a8' }, bg: '#cfe0ff' },
    'hero-b': { map: () => person(['long', 'earrings']), pal: { h: '#6b3b2a', c: '#e8604c', C: '#b8402f', s: '#e0a27a', S: '#c98760' }, bg: '#ffd3cb' },
    'hero-c': { map: () => person(['long', 'bun', 'glasses']), pal: { h: '#2a2233', c: '#2a9d8f', C: '#1f7a6f' }, bg: '#c9f0de' },
    'hero-d': { map: () => person(['spiky', 'headphones']), pal: { h: '#1f1a33', c: '#8b6fd6', C: '#6a50b5', s: '#b07a50', S: '#966540' }, bg: '#e3d9ff' },
    cat: { map: () => CAT, pal: {}, bg: '#ffe2a8' },
    manager: { map: () => person(['glasses', 'lanyard', 'tired']), pal: { h: '#7a5230', c: '#3fb68b', C: '#2a8a68' }, bg: '#c9f0de' },
    keeper: { map: () => person(['long', 'bun', 'collarWhite']), pal: { h: '#a0522d', c: '#8b6fd6', C: '#6a50b5' }, bg: '#e3d9ff' },
    canon: { map: () => person(['glasses', 'beard', 'collarWhite']), pal: { h: '#8d8d99', c: '#1f1a33', C: '#4a4560', s: '#e9b48c', S: '#d39a72' }, bg: '#d9d3c4' },
    jam: { map: () => person(['long', 'headphones', 'earrings']), pal: { h: '#d4574a', c: '#f2b13c', C: '#c98a1f' }, bg: '#ffd3cb' },
    knowitall: { map: () => person(['spiky', 'smirk']), pal: { h: '#e0b040', c: '#e8604c', C: '#b8402f', s: '#c98f62', S: '#b07a50' }, bg: '#ffe9d6' },
    helpdesk: { map: () => ROBOT, pal: { c: '#c9d0dc' }, bg: '#e1e6ef' }
  };

  // Значки рассказчика 24×24: утро дня, праздники, академ (вместо пустого окна без портрета)
  const ICONS = {
    'cal': { bg: '#fff4ef', rows: [
      '........................',
      '....kk..........kk......',
      '...kKKk........kKKk.....',
      '..kkKKkkkkkkkkkkKKkkk...',
      '..krrrrrrrrrrrrrrrrrrk..',
      '..krrrrrrrrrrrrrrrrrrk..',
      '..krrrrrrrrrrrrrrrrrrk..',
      '..kkkkkkkkkkkkkkkkkkkk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPkkPPkkPPkkPPkkPPPk..',
      '..kPkkPPkkPPkkPPkkPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPkkPPkkPPbbPPkkPPPk..',
      '..kPkkPPkkPPbbPPkkPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPkkPPkkPPkkPPkkPPPk..',
      '..kPkkPPkkPPkkPPkkPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPkkPPkkPPPPPPPPPPPk..',
      '..kPkkPPkkPPPPPPPPPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kkkkkkkkkkkkkkkkkkkk..',
      '...KKKKKKKKKKKKKKKKKK...',
      '........................'
    ] },
    'pumpkin': { bg: '#2b2440', rows: [
      '........................',
      '...........kk...........',
      '..........kGGk..........',
      '..........kGk...........',
      '.......kkkkGkkkk........',
      '.....kkooookooookk......',
      '....koooOookoOoooook....',
      '...kooooOooooOooooook...',
      '...koooOoooooOoooooOk...',
      '..koooOkkooooookkoooOk..',
      '..koooOkykoooookykoooOk.',
      '..kooOkyyykoookyyykooOk.',
      '..kooOooooookooooooooOk.',
      '..kooOoooookykooooooOk..',
      '..kooOooooooooooooooOk..',
      '..kooOokkoooooooookkOk..',
      '..koooOkykkkkkkkkykOOk..',
      '...koooOkyyyyyyyyykOk...',
      '...kooooOkkkkkkkkkOOk...',
      '....kooooOooooooOOOk....',
      '.....kkoooOOOOOOOkk.....',
      '.......kkkkkkkkkk.......',
      '........................',
      '........................'
    ] },
    'tree': { bg: '#cfe0ff', rows: [
      '...........yy...........',
      '..........yYYy..........',
      '...........yy...........',
      '..........kGGk..........',
      '.........kgggGk.........',
      '........kgrgggGk........',
      '.......kggggyggGk.......',
      '........kkgggGkk........',
      '.......kgggggrgGk.......',
      '......kgyggggggGGk......',
      '.....kggggrgggyggGk.....',
      '......kkkgggggGkkk......',
      '.....kggggggyggggGk.....',
      '....kgrgggggggrgggGk....',
      '...kggggyggggggggygGk...',
      '...kkkkkkkkkkkkkkkkkk...',
      '..........kDDk..........',
      '..........kDDk..........',
      '........kkkkkkkk........',
      '.......krrrrrrrrk.......',
      '.......krRrrrrRrk.......',
      '.......krrrrrrrrk.......',
      '........kkkkkkkk........',
      '........................'
    ] },
    'academ': { bg: '#d9d3c4', rows: [
      '........................',
      '........................',
      '..kkkkkkkkkkkkkkkkkkkk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPRRRRRRRRRRRRRRRRPk..',
      '..kPRPPPPPPPPPPPPPPRPk..',
      '..kPRPkkkPkPkPkkkPPRPk..',
      '..kPRPkPkPkkPPkPkPPRPk..',
      '..kPRPkkkPkPkPkkkPPRPk..',
      '..kPRPkPkPkPkPkPkPPRPk..',
      '..kPRPPPPPPPPPPPPPPRPk..',
      '..kPRRRRRRRRRRRRRRRRPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPqqqqqqqqqqqqqPPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPqqqqqqqqqqqPPPPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPqqqqqqqqqqqqqqqPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kPqqqqqqqPPPPPPPPPPk..',
      '..kPPPPPPPPPPPPPPPPPPk..',
      '..kkkkkkkkkkkkkkkkkkkk..',
      '........................',
      '........................'
    ] },
    'game': { bg: '#ffe2a8', rows: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '....kkkkkkkkkkkkkkkk....',
      '...kllllllllllllllllk...',
      '..kllllllllllllllllllk..',
      '..kllkkllllllllllrrllk..',
      '..kllkkllllllllllrrllk..',
      '..klkkkkllllllyyllllllk.',
      '..klkkkkllllllyyllllllk.',
      '..kllkkllllllllllggllk..',
      '..kllkkllllllllllggllk..',
      '..kllllllliiiillllllllk.',
      '..klllllliiiiiilllllllk.',
      '..kllllllkkkkkkllllllk..',
      '...klllllk....klllllk...',
      '....kkkkk......kkkkk....',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ] },
  };
  Object.keys(ICONS).forEach(id => { DEF['i-' + id] = { map: () => ICONS[id].rows, pal: {}, bg: ICONS[id].bg }; });
  const BASE_PAL = { s: '#f2c39b', S: '#e0a982', R: '#b8402f', x: '#f49ab0', e: '#1f1a33', P: '#ffffff', B: '#dbe7ff' };

  G.portraits = {};
  G.definePortrait = function (id, def) { DEF[id] = def; };
  G.on('boot', () => {
    Object.keys(DEF).forEach(id => {
      const d = DEF[id];
      G.portraits[id] = make(d.map(), Object.assign({}, BASE_PAL, d.pal), d.bg);
    });
  });
})();
