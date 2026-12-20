// Этот метод помогает понять, получает ли браузер "информацию" от скрипта
// Для проверки можно расскомментировать строчку ниже и увидеть в консоли браузера слово "test"

// console.log("test");

// Изображения: все из общественного достояния (NASA), взяты с Wikimedia Commons.
// Обрезаны по кругу и уменьшены, у Сатурна убран черный фон.
// earth.png  : Земля «The Blue Marble», Apollo 17, 1972
//              https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17_with_transparent_background.png
// moon.png   : Луна, мозаика снимков Lunar Reconnaissance Orbiter
//              https://commons.wikimedia.org/wiki/File:Moon_nearside_LRO_color_mosaic.png
// mars.png   : Марс, телескоп Hubble, 23.08.2003
//              https://commons.wikimedia.org/wiki/File:Mars_23_aug_2003_hubble_(cropped).jpg
// saturn.png : Сатурн во время равноденствия, Cassini (декор на фоне страницы)
//              https://commons.wikimedia.org/wiki/File:Saturn_during_Equinox_(without_moons).jpg

//Технический раздел
// Если не до конца понятен способ работы с методом, можно найти описание его работы в документации
// https://developer.mozilla.org/ru/docs/Web/API/CanvasRenderingContext2D

const canvas = document.querySelector('canvas'); // Создаем переменную, связанную с тегом <canvas> в html-документе
const ctx = canvas.getContext('2d'); // Задаем двумерный контекст для canvas

canvas.width = 600; // Задаем ширину canvas. Если вы не будете ее менять по ходу кода, задать ширину можно и в файле css
canvas.height = 400; // Задаем высоту canvas. Если вы не будете ее менять по ходу кода, задать ширину можно и в файле css

// Звезды на «столе»: координаты выбираем случайно один раз,
// чтобы после очистки стола звезды оказались на тех же местах
const stars = [];
for (let i = 0; i < 80; i++) {
  stars.push({
    x: 30 + Math.random() * (canvas.width - 60),
    y: 30 + Math.random() * (canvas.height - 60),
    r: 0.4 + Math.random() * 1.3,   // радиус звезды
    a: 0.3 + Math.random() * 0.7    // яркость (прозрачность)
  });
}

// Отрисовка статичных элементов. Вызовы функций. Это дает браузеру сигнал исполнять вызванные функции из пула объявленных (они ниже)

drawTable(); // Отрисовываем стол (панель космической закусочной со звездами)
drawLine(40, 40); // Отрисовываем рисунок на столе (верхняя неоновая линия)
drawLine(40, canvas.height-40); // Отрисовываем рисунок на столе (нижняя неоновая линия)
drawCircle(); // Отрисовываем тарелку
centerImage(); // Отрисовываем Землю на тарелке

// РАЗДЕЛ "Кнопки"
// В этой части мы навешиваем на кнопки функции, которые хотим выполнить при нажатии на них

// Розовая кнопка «Serve a planet!»

const buttonImg = document.querySelector('.changeButton');
buttonImg.addEventListener('click', function(){drawImage()}); // Здесь функция вынесена за пределы обработчика событий

// Если не очень понятно, как работает функция drawImage(), то можно закомментировать две строчки выше и раскомментировать две строчки ниже
// Так, будет запущена по клику на розовую кнопку другая функция, которая удаляет Землю и помещает на ее место Марс

// const buttonImg = document.querySelector('.changeButton');
// buttonImg.addEventListener('click', function(){centerAnotherImage()});


// Голубая кнопка «Clear the orbit!»

const buttonClear = document.querySelector('.clearButton'); // Здесь функция прописана внутри обработчика событий
buttonClear.addEventListener('click', ()=> {
  ctx.clearRect(0,0, canvas.width, canvas.height); // Стираем все, что нарисовано на canvas
  drawTable();
  drawLine(40, 40);
  drawLine(40, canvas.height-40);
  drawCircle();
  centerImage();
})


// РАЗДЕЛ "Функции"
// В этой части мы декларируем (объявляем функции)
// По сути это инструкция для браузера/сервера, что нужно делать, когда вызвана конкретная функция

// Функция для отрисовки Земли в центре тарелки

function centerImage(){
  const img1 = new Image();
  img1.addEventListener('load', () => {
    ctx.drawImage(img1, canvas.width / 2 - 42, canvas.height / 2 - 42, 84, 84);
  });

img1.src='images/earth.png'
}

// Функция для отрисовки стола: темно-синяя панель с градиентом и звездами

function drawTable(){
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height); // градиент сверху вниз
  grad.addColorStop(0, '#18244d');
  grad.addColorStop(1, '#0a1029');
  ctx.beginPath();
  ctx.fillStyle = grad;
  ctx.roundRect(20, 20, canvas.width - 40, canvas.height-40, 14);
  ctx.fill();
  drawStars();
}

// Функция для отрисовки звезд на столе (координаты берем из массива stars)

function drawStars(){
  ctx.fillStyle = '#ffffff';
  for (const s of stars) {
    ctx.globalAlpha = s.a;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, 2*Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1; // возвращаем полную непрозрачность
}

// Функция для отрисовки рисунка на столе: пунктирная неоновая линия, как разметка посадочной полосы

// В нашем случае мы задали аргументы функции, чтобы можно было вызывать ее для разных координат
// Поскольку мы задали аргументы (x, y), при вызове фунции drawLine(), необходимо указать значение аргументов
// В нашем случае, это drawLine(40, 40) или  drawLine(40, canvas.height-40)
// Могут быть любые другие

function drawLine(x, y){
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(canvas.width - x, y);
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 10]); // пунктир: 16 px линия, 10 px пропуск
  ctx.strokeStyle = '#3ef2ff';
  ctx.shadowColor = '#3ef2ff';
  ctx.shadowBlur = 12; // неоновое свечение
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
}

// Функция для отрисовки тарелки: круг с градиентом и светящимся розовым ободком
// Голубое кольцо в градиенте выглядит как свечение вокруг Земли

function drawCircle(){
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 64); // градиент от центра (0) к краю (64)
  grad.addColorStop(0, '#2a3a74');
  grad.addColorStop(0.62, 'rgba(62, 242, 255, 0.75)'); // свечение у края Земли (радиус Земли 42)
  grad.addColorStop(0.88, '#141d4a');
  grad.addColorStop(1, '#0e1636');
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, 2*Math.PI); // координаты совпадают с координатами Земли
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ff4fd8';
  ctx.shadowColor = '#ff4fd8';
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

// Функция для замены Земли на Марс

function centerAnotherImage(){
  ctx.clearRect(0,0, canvas.width, canvas.height);
  drawTable();
  drawLine(40, 40);
  drawLine(40, canvas.height-40);
  drawCircle();
  const img2 = new Image();
  img2.addEventListener('load', () => {
    ctx.drawImage(img2, canvas.width / 2 - 42, canvas.height / 2 - 42, 84, 84);
  });

  img2.src='images/mars.png'
}

// Функция отрисовки одного из двух изображений (Луна или Марс) с использованием метода Math.random()

function drawImage(){

  // Задаем переменные для помещения изображений на точку со случайными координатами в рамках нашего canvas
  // Math.random() выдает значение в формате 0.32323234, а его нужно привести к 32
  // Из-за вычитания могут образовываться отрицательные значение, поэтому берем их по модулю через метод Math.abs()
  // чтобы изображение не уходило за границы canvas
  // Число 100 появляется из отступа от края canvas (20), ширины изображения (60) и еще небольшого запаса (20)
  // чтобы изображения не были совсем вплотную к краю стола или не смещались в какую-нибудь сторону
  // Тут можно экспериментировать со значениями

  let ImgX = Math.abs(Math.floor(Math.random()*canvas.width-100));
  let ImgY = Math.abs(Math.floor(Math.random()*canvas.height-100));

  centerImage(); // Оставляем "нетронутой" Землю

  const img = new Image(); // Создаем изображение
  img.addEventListener('load', () => {
    ctx.drawImage(img, ImgX, ImgY, 60, 60);
  });

  let rIMG = getRandomInit(2); // создаем переменную, отвечающую за случайность
  function getRandomInit(max){
    return Math.floor(Math.random()*max);
  }

  // console.log(rIMG);
  // Строчка выше не нужна для исполнения кода, она нужна была на этапе отладки, чтобы понимать, какое именно число выводится: 1 или 0

  // Задаем условие для выбора ссылки на изображение

  if(rIMG == 0){
    img.src = 'images/moon.png'; // В случае, если переменная rIMG равна 0, функция берет ссылку на Луну (из папки images)
  }
  else {
    img.src = 'images/mars.png'; // Во всех остальных случаях (в нашем случае rIMG равна 1), функция берет ссылку на Марс (из папки images)
  }
}
