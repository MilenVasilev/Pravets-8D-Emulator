# Участници и благодарности / Contributors and credits

Този проект събира труда на много хора. Ако сте автор на програма тук и искате да бъдете посочени по друг
начин (или програмата да бъде махната), отворете issue.

## Емулаторът

- **Код на емулатора** (процесор 6502, VIA 6522, AY-3-8912, видео ULA, касета, дисково устройство 8D-DOS,
  интерфейс, библиотека, инструментите в `tools/`) — **Милен Василев**
  ([MilenVasilev](https://github.com/MilenVasilev)), с помощта на Claude (Anthropic) като асистент за програмиране.
- **Правец 8Д** — български домашен компютър, съвместим с Oric Atmos.
- **Oric Atmos** — Tangerine Computer Systems / Oric Products International (оригиналната архитектура, на която
  се базира Правец 8Д).
- **ROM на Правец 8Д** (`roms/pravetzt.rom`) и **boot PROM на 8D-DOS** (`roms/8dos.rom`) — взети от
  дистрибуцията на [Oricutron](https://github.com/pete-gordon/oricutron) (Peter Gordon и участниците в Oricutron).
- **8D-DOS** (дисковата операционна система, версии 1.0, 1.30, RAM-DOS 2.10, RDOS 2.31) — Борислав Захариев;
  образите на системните дискети са от проекта [PRAVETZ-8D-Oric-Atmos](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos) (GreenHamr).
- **Тест на процесора** — функционалният тест на 6502 от Klaus Dormann
  ([6502_65C02_functional_tests](https://github.com/Klaus2m5/6502_65C02_functional_tests)), с който е проверен
  емулаторът на 6502 (тестът не е включен в репозитория).
- **„Говор“** — Борислав Захариев (оригиналът за Правец 82). Дискетата, анализът и данните са от
  [github.com/nikolay/govor](https://github.com/nikolay/govor) от Nikolay Kolev (MIT License); екранът на версията за
  Правец 8Д следва [govor.app](https://govor.app).
- **Electric Duet** — Paul Lutus (Apple II); плейърът за Правец 8Д и нотите са от архивите, посочени по-долу.

## Архиви и хора, запазили софтуера

- **Норайр Чилингарян** — архивът [norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html)
  с касетата, продавана с Правец 8Д, и черната касета на „Електрон“.
- **Венцислав Цветков (drHirudo)** — автор на много от програмите и събирач на софтуер за Правец 8Д / Oric
  ([hirudov.com](http://hirudov.com/oric/Oric_bg.php), по-рано drhirudo.hit.bg).
- **iandevpro** — дигитализиране на синята касета на „Електрон“
  ([pravetz-8d-electron-tapes](https://github.com/iandevpro/pravetz-8d-electron-tapes)).
- **raxiss** — нов софтуер за Правец 8Д (2020), публикуван във [форума на sandacite.com](https://www.sandacite.com/forum/index.php?topic=15011.0).
- **GreenHamr** — системните дискети на 8D-DOS.
- **Сайтът „Pravetz 8D“ на sofiaprint.com** (2008), запазен от [Internet Archive](https://web.archive.org/web/2008/http://www.sofiaprint.com/pravetz8d/)
  — дискетите „BOBY RAM-DOS“ и „Big Mac“.
- **Завод „Електрон“ (Лвов) / Електрон-програма** — програмите на касетите, продавани с Правец 8Д.
- **Списание „Компютър за вас“** — програми, публикувани в списанието.
- **Internet Archive** — за запазените страници.

## Всички програми в библиотеката


### Игри

| Програма | Автор | Откъде |
|---|---|---|
| Луна (Лунная экспедиция) | Електрон-програма, Лвов | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Ghost Gobbler | Ian Hothersall (IJK); адаптация Борислав Захариев; IJK Software | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Оборона города | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Планета | Львов программа, 1988 | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Астероиды | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Отважный спаситель | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Кораби | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Кегельбан | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| След | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Стрелы Амура | Електрон-програма | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Коте на кръстопът | сп. „Компютър за вас“, 1987 | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Атака | Венцислав Цветков | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Чипове | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Лабиринт | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Мозайка | Венцислав Цветков | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Danger Zone | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Тетрис | „BOBY Tetris“, (C) 1987 Борислав Захариев | [Черна касета на завод „Електрон“ (Лвов), продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/electron.zip) |
| Червейче | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Лакомата змия | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Мери | инж. Г. А. Владимиров | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Мускетари | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Няма време! | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Тетрис (по-голяма версия) | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |

### Обучение

| Програма | Автор | Откъде |
|---|---|---|
| Юный математик | Електрон-програма, 1988 | [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Приказка за тримата братя и златната ябълка | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Шарена смятаница | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Математика | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |

### Касета „Електрон“

| Програма | Автор | Откъде |
|---|---|---|
| Последний ход | В. Петрова; Софтуерна къща „Правец“, 1987 | [Черна касета на завод „Електрон“ (Лвов), продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/electron.zip) |
| Лабиринт (Електрон) | Електрон-програма | [Черна касета на завод „Електрон“ (Лвов), продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/electron.zip) |
| Меню на черната касета | Електрон-програма | [Черна касета на завод „Електрон“ (Лвов), продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/electron.zip) |
| Каталог программ | Електрон-програма | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Donkey Derby | Salamander Software, 1983 | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Mushroom Mania | M. J. Williams, Arcadia Software, 1983 | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Танковая битва | Електрон-програма; Електрон-Правец, 1989 | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Головоломка | Електрон-програма, 1989; адаптация Анна Яковенко | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Hopper | неизвестен автор | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Сороконожка | Електрон-програма; Електрон-Правец, 1989 | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |
| Ultima Zone | Andy Green, Tansoft, 1983 | [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes) |

### Нови игри

| Програма | Автор | Откъде |
|---|---|---|
| Lunar Mission | raxiss, 2020 | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| Flappy Oric | raxiss, 2020 | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| Fifteen Puzzle | raxiss, 2020 | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| cc65 Chess | cc65 Chess: S. Wessels (2014), O. Schmidt (2020); за Правец 8Д: raxiss | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| Treasure | raxiss, 2020; raxiss, София 2020 | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| Swiss16 демо | SWEET16 — Steve Wozniak; демо и пренасяне: raxiss | [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0) |
| AntiISDA Warrior | Венцислав Цветков; (2003) Ventzislav Tzvetkov | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| AntiISDA Warrior 2 | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Bowling Master | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| BoxWorld | основен код Stephane Geley, допълнителен код drHirudo (Венцислав Цветков), 2004 | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| BreakOric 1K | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Trihex | (C) Б. П., 1990; Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Wall Defence | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |

### Програми

| Програма | Автор | Откъде |
|---|---|---|
| Търсач — асемблер/дизасемблер | Димитър Борисов, 1987 | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| Команда PAINT | (C) Петър Миладинов Павлов | [Програми от архива на norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/software.html) |
| Screen Saver | неизвестен автор | [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html) |
| MIREA2 — телевизионен тест | Godfroy Tony, 1985 | [Програми от архива на norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/software.html) |
| Анимация | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Асемблер-бейсик | П. Казаков, М. Ефендулов | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Универсален инструмент | (C) Борислав Захариев | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Добавка към „Универсален инструмент“ | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Big Text | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Двоично извеждане | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Часовник | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Функционални клавиши | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| GETRON | Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Движение в HIRES | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| HT21 | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Компресор | Пламен Казаков, 1988 | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Монитор | BOBY MONITOR — Борислав Захариев (по монитора на Правец 82) | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Скролиране на страници | неизвестен автор | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Говор — говореща програма | Борислав Захариев (оригинал за Правец 82); възстановяване от дискетата: Nikolay Kolev (github.com/nikolay/govor, MIT); пренасяне за Правец 8Д: Милен Василев | [„Говор“ за Правец 82 (github.com/nikolay/govor, MIT), пренесена за Правец 8Д тук](https://github.com/nikolay/govor) |

### Дискети

| Програма | Автор | Откъде |
|---|---|---|
| 8D DOS 1.30 | 8D-DOS — Борислав Захариев | [Системни дискети на 8D-DOS — проект PRAVETZ-8D-Oric-Atmos (GreenHamr)](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos) |
| 8D DOS 1.0 | 8D-DOS — Борислав Захариев | [Системни дискети на 8D-DOS — проект PRAVETZ-8D-Oric-Atmos (GreenHamr)](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos) |
| 8D RDOS 2.31 | 8D-DOS — Борислав Захариев | [Системни дискети на 8D-DOS — проект PRAVETZ-8D-Oric-Atmos (GreenHamr)](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos) |
| 8D RAM-DOS 2.10 | 8D-DOS — Борислав Захариев | [Системни дискети на 8D-DOS — проект PRAVETZ-8D-Oric-Atmos (GreenHamr)](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos) |
| BOBY RAM-DOS — системни програми | Борислав Захариев (BOBY) и др.: FOBUS 1.0, FIXER, COPY, монитори, релокатор, асемблер-бейсик, клавиатурен драйвер, универсален инструмент, редактори на текст и знаци, DOS HELP INFORMATIONS | [Сайтът „Pravetz 8D“ на sofiaprint.com (2008), чрез Internet Archive](https://web.archive.org/web/2008/http://www.sofiaprint.com/pravetz8d/) |
| Big Mac асемблер и Electric Duet | BIG MAC (предшественикът на Merlin) — Glen Bredon; Electric Duet — Paul Lutus (Apple II); BOBY MONITOR — Борислав Захариев; пренасяне за Правец 8Д — неизвестен автор | [Сайтът „Pravetz 8D“ на sofiaprint.com (2008), чрез Internet Archive](https://web.archive.org/web/2008/http://www.sofiaprint.com/pravetz8d/) |
| Игри от hirudov.com на дискета | програмите са на авторите си (вж. отделните касети); дискетата е направена от Милен Василев | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Помощни програми от hirudov.com на дискета | програмите са на авторите си (вж. отделните касети); дискетата е направена от Милен Василев | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Електронен дует — 49 мелодии | Electric Duet — Paul Lutus (Apple II, 1981); плейър за Правец 8Д — неизвестен автор (ръководството не е подписано); мелодиите са от Правец 82 / Apple II; събрани от Венцислав Цветков | [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php) |
| Говор на дискета | Борислав Захариев (оригинал за Правец 82); възстановяване от дискетата: Nikolay Kolev (github.com/nikolay/govor, MIT); пренасяне за Правец 8Д: Милен Василев | [„Говор“ за Правец 82 (github.com/nikolay/govor, MIT), пренесена за Правец 8Д тук](https://github.com/nikolay/govor) |

## Всички източници

- [Архив на Норайр Чилингарян — касета, продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html)
- [Архив на Венцислав Цветков (drhirudo.hit.bg), чрез norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/bulgarian_games.html)
- [Черна касета на завод „Електрон“ (Лвов), продавана с Правец 8Д](https://norayr.am/RetroComputing/Oric/old/homepage/electron.zip)
- [Синя касета на завод „Електрон“ (Лвов) — дигитализирана от iandevpro](https://github.com/iandevpro/pravetz-8d-electron-tapes)
- [raxiss, 2020 — нов български софтуер за Правец 8Д](https://www.sandacite.com/forum/index.php?topic=15011.0)
- [Програми от архива на norayr.am](https://norayr.am/RetroComputing/Oric/old/homepage/software.html)
- [Системни дискети на 8D-DOS — проект PRAVETZ-8D-Oric-Atmos (GreenHamr)](https://github.com/GreenHamr/PRAVETZ-8D-Oric-Atmos)
- [Сайтът „Pravetz 8D“ на sofiaprint.com (2008), чрез Internet Archive](https://web.archive.org/web/2008/http://www.sofiaprint.com/pravetz8d/)
- [Сайтът на Венцислав Цветков (hirudov.com) — Орик Атмос / Правец-8Д](http://hirudov.com/oric/Oric_bg.php)
- [„Говор“ за Правец 82 (github.com/nikolay/govor, MIT), пренесена за Правец 8Д тук](https://github.com/nikolay/govor)
