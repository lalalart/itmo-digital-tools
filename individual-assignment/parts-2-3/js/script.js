// Часть 3. Работа с canvas
// В canvas id="game": а) квадрат с заливкой, б) окружность контуром, в) картинка, плюс анимация.
// Сюжет: спутник (желтый квадрат) летает по орбите (окружность) вокруг Сатурна (картинка).

// Изображения: общественное достояние (NASA), Wikimedia Commons.
// saturn.png    : Сатурн во время равноденствия, Cassini, черный фон убран
//                 https://commons.wikimedia.org/wiki/File:Saturn_during_Equinox_(without_moons).jpg
// earthrise.jpg : «Восход Земли», Apollo 8, 24.12.1968, фрагмент (фон шапки в css)
//                 https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg

// Документация по методам canvas: https://developer.mozilla.org/ru/docs/Web/API/CanvasRenderingContext2D

const canvas = document.getElementById('game'); // находим canvas по id="game"
const ctx = canvas.getContext('2d');             // двумерный контекст для рисования

canvas.width = 800;  // размеры в пикселях рисунка; на странице canvas растягивается по ширине блока (css)
canvas.height = 440;

// Центр и радиус орбиты: окружность рисуется вокруг Сатурна
const orbit = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  r: 170
};

let angle = 0; // текущий угол спутника на орбите (в радианах)

// Звезды фона: координаты выбираем случайно один раз, дальше они только мерцают
const stars = [];
for (let i = 0; i < 140; i++) {
  stars.push({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 0.4 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2 // сдвиг, чтобы звезды мерцали не одновременно
  });
}

// в) Картинка. Ее можно нарисовать только после загрузки (событие load),
// поэтому запоминаем, загрузилась ли она, и рисуем в каждом кадре анимации
const saturn = new Image();
let saturnReady = false;
saturn.addEventListener('load', () => {
  saturnReady = true;
});
saturn.src = 'images/saturn.png';


// РАЗДЕЛ "Функции"

// Фон: темное небо и мерцающие звезды. time приходит из requestAnimationFrame (миллисекунды)
function drawBackground(time) {
  ctx.fillStyle = '#060a1c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  for (const s of stars) {
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(time / 900 + s.phase)); // яркость меняется по синусу
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// б) Окружность контуром: орбита спутника
function drawOrbit() {
  ctx.beginPath();
  ctx.arc(orbit.x, orbit.y, orbit.r, 0, 2 * Math.PI);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#3ef2ff';
  ctx.setLineDash([10, 8]); // пунктир, как траектория на схеме полета
  ctx.stroke();
  ctx.setLineDash([]);     // возвращаем сплошную линию для остальных рисунков
}

// в) Картинка: Сатурн в центре орбиты
function drawSaturn() {
  if (!saturnReady) return; // пока картинка не загрузилась, пропускаем
  const w = 280;
  const h = w * saturn.height / saturn.width; // высоту считаем из пропорций картинки
  ctx.drawImage(saturn, orbit.x - w / 2, orbit.y - h / 2, w, h);
}

// Светящийся след за спутником: дуга той же окружности длиной 0.6 радиана
function drawTrail() {
  ctx.beginPath();
  ctx.arc(orbit.x, orbit.y, orbit.r, angle - 0.6, angle);
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 183, 3, 0.45)';
  ctx.stroke();
}

// а) Квадрат с заливкой: корпус спутника. По бокам две солнечные панели (тонкие прямоугольники)
function drawSatellite() {
  const x = orbit.x + orbit.r * Math.cos(angle); // координаты точки на окружности
  const y = orbit.y + orbit.r * Math.sin(angle);
  const size = 34;                               // сторона квадрата

  ctx.save();              // запоминаем состояние холста
  ctx.translate(x, y);     // переносим начало координат в центр спутника
  ctx.rotate(angle);       // поворачиваем спутник вдоль орбиты

  // солнечные панели
  ctx.fillStyle = '#4c7dff';
  ctx.fillRect(-size / 2 - 26, -6, 22, 12);
  ctx.fillRect(size / 2 + 4, -6, 22, 12);

  // сам квадрат
  ctx.fillStyle = '#ffb703';
  ctx.shadowColor = '#ffb703';
  ctx.shadowBlur = 14;     // свечение
  ctx.fillRect(-size / 2, -size / 2, size, size);

  ctx.restore();           // возвращаем состояние (поворот, перенос и тень сбрасываются)
}


// РАЗДЕЛ "Анимация"
// requestAnimationFrame вызывает функцию перед каждой перерисовкой экрана (примерно 60 раз в секунду).
// В каждом кадре стираем все и рисуем заново, немного сдвинув спутник.

function frame(time) {
  drawBackground(time);
  drawOrbit();
  drawSaturn();
  drawTrail();
  drawSatellite();

  angle += 0.012; // скорость полета: чем больше число, тем быстрее
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
