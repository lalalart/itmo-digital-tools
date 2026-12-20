# Ассеты и лицензии

## Шрифты (SIL Open Font License 1.1)

Файлы woff2 взяты с Google Fonts (подмножества «кириллица» и «латиница»), тексты лицензий лежат рядом в `fonts/`.

| Шрифт | Файлы | Авторы | Лицензия |
|---|---|---|---|
| Press Start 2P | `press-start-2p-cyrillic.woff2`, `press-start-2p-latin.woff2` | The Press Start 2P Project Authors (CodeMan38) | `fonts/OFL-PressStart2P.txt` |
| Golos Text | `golos-text-cyrillic.woff2`, `golos-text-latin.woff2` | The Golos Text Project Authors (Paratype) | `fonts/OFL-GolosText.txt` |
| JetBrains Mono | `jetbrains-mono-cyrillic.woff2`, `jetbrains-mono-latin.woff2` | The JetBrains Mono Project Authors | `fonts/OFL-JetBrainsMono.txt` |

## Графика

Весь пиксель-арт игры нарисован для этого проекта: тайлы и мебель рисуются функциями, персонажи и предметы заданы символьными картами 16×16, портреты в диалогах картами 24×24 (`js/data/sprites.js`, `js/data/portraits.js`). Палитра из диздока (`gdd/index.html`). Внешних картинок игра не загружает.

План был взять наборы Kenney [Roguelike Indoors](https://kenney.nl/assets/roguelike-indoors) и [Roguelike Characters](https://kenney.nl/assets/roguelike-characters) (CC0). При сборке первой версии архив с kenney.nl скачать не удалось, поэтому сделан свой пиксель-арт того же размера (тайл 16×16). Если наборы Kenney появятся в `assets/tiles` и `assets/chars`, их источник и `License.txt` нужно вписать сюда.
