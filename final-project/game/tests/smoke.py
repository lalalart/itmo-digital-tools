"""Дымовой тест: игра открывается через file://, все комнаты собираются,
диалоги открываются и закрываются, в консоли нет ошибок.

Запуск:  python tests/smoke.py [папка_для_скриншотов]
Нужен Playwright для Python и установленный Chrome (channel="chrome").
"""
import sys
import pathlib
from playwright.sync_api import sync_playwright

GAME = pathlib.Path(__file__).resolve().parent.parent / "index.html"
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "screenshots")
OUT.mkdir(parents=True, exist_ok=True)

ROOMS = ["dorm", "hall", "aud", "office", "library", "cowork"]
errors = []


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: errors.append(f"requestfailed: {r.url}"))

        page.goto(GAME.as_uri())
        page.wait_for_function("window.__game && window.__game.ready")
        page.evaluate("localStorage.clear()")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "00-title.png"))
        check(page.evaluate("__game.state().mode") == "title", "игра должна начинаться с титульного экрана")

        # ввод имени, выбор внешности и бэкграунда, старт через форму, как у игрока
        check(page.locator(".pick-bg").count() == 6 and page.locator(".pick-look canvas").count() == 4, "нет выбора бэкграунда или внешности")
        page.fill("#hero-name", "Тест")
        page.click(".pick-look[data-look=c]")
        page.click(".pick-bg[data-bg=hist]")
        check("Нервы +1" in page.inner_text("#pick-note"), "подсказка бэкграунда не обновилась")
        page.screenshot(path=str(OUT / "00-title-picked.png"))
        page.click("#title-start")
        page.wait_for_timeout(200)
        # утро первого дня: вступление главы листается клавишей E, среди страниц реплика про бэкграунд
        st = page.evaluate("__game.state()")
        check(st["mode"] == "dialogue" and st["day"] == 1, f"нет вступления первого дня: {st['mode']}")
        pages = []
        for _ in range(12):
            if page.evaluate("__game.state().mode") != "dialogue":
                break
            d = page.evaluate("__game.state().dialogue")
            if d and d["text"] not in pages:
                pages.append(d["text"])
            page.keyboard.press("e")
            page.wait_for_timeout(60)
        st = page.evaluate("__game.state()")
        check(st["mode"] == "play" and st["hero"] == "Тест" and st["room"] == "dorm", f"старт: {st}")
        hero = page.evaluate("[G.state.hero.bg, G.state.hero.look, G.state.stats.HT, G.world.player.sprite, G.portraits.hero === G.portraits['hero-c']]")
        check(hero == ["hist", "c", 11, "hero-c", True], f"выбор героя не применился: {hero}")
        check(any("исторический" in t for t in pages), f"нет реплики про бэкграунд во вступлении: {pages}")
        page.evaluate("__game.fast(true)")

        # пройти пару шагов клавишами: герой должен сдвинуться
        x0 = st["px"]["x"]
        page.keyboard.down("d"); page.wait_for_timeout(350); page.keyboard.up("d")
        check(page.evaluate("__game.state().px.x") > x0, "герой не идет вправо")

        # все комнаты: телепорт, скриншот
        for i, room in enumerate(ROOMS, 1):
            st = page.evaluate(f"__game.teleport('{room}')")
            check(st["room"] == room, f"телепорт в {room}")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT / f"{i:02d}-{room}.png"))

        # переход через дверь ногами: из холла на запад в общежитие
        page.evaluate("__game.teleport('hall', 1, 6, 'left')")
        page.keyboard.down("a"); page.wait_for_timeout(500); page.keyboard.up("a")
        page.wait_for_timeout(500)
        check(page.evaluate("__game.state().room") == "dorm", "дверь холл → общежитие не сработала")

        # каждый персонаж: подойти, нажать E, пройти диалог до конца
        page.evaluate("__game.unlockAll()")
        npcs = page.evaluate("Object.keys(G.data.npcs)")
        for nid in npcs:
            st = page.evaluate(f"__game.teleportTo('{nid}')")
            check(st["target"] and st["target"]["id"] == nid, f"рядом с {nid} нет подсказки E: {st['target']}")
            page.keyboard.press("e")
            page.wait_for_timeout(120)
            st = page.evaluate("__game.state()")
            check(st["mode"] == "dialogue" and st["dialogue"], f"диалог с {nid} не открылся")
            if nid == "cat":
                page.wait_for_timeout(700)
                page.screenshot(path=str(OUT / "10-dialogue-cat.png"))
            for _ in range(12):
                d = page.evaluate("__game.state().dialogue")
                if not d:
                    break
                if d["typing"]:
                    page.evaluate("__game.advance()")  # допечатать
                elif d["choices"]:
                    page.evaluate(f"__game.choose({len(d['choices']) - 1})")
                else:
                    page.evaluate("__game.advance()")
            check(page.evaluate("__game.state().mode") == "play", f"диалог с {nid} не закрылся")

        # фонд у кота: при пустой базе кот объясняет, откуда берутся карточки
        page.evaluate("__game.teleportTo('cat')")
        page.evaluate("__game.interact()")
        page.evaluate("__game.choose(2)")
        page.evaluate("__game.advance()")
        d = page.evaluate("__game.state().dialogue")
        check(d and d["node"] == "card" and "нечего" in d["text"], f"кот должен сказать, что принимать нечего: {d}")
        page.evaluate("__game.closeAll()")

        # слот карточки в диалоге (так карточки предъявляют жителям): пустая база, потом выбор карточки
        page.evaluate("G.dialogue.open({ speaker: 'cat', nodes: { a: { text: 'Проверка слота', card: { prompt: 'Предъявить карточку', accept: () => null }, choices: [{ text: 'Назад', end: true }] } } }, { npc: G.data.npcs.cat })")
        page.evaluate("__game.advance()")
        d = page.evaluate("__game.state().dialogue")
        check(d and d["cardSlot"], f"нет слота карточки: {d}")
        page.click(".card-slot")
        check("пусто" in page.inner_text("#dlg-text"), "пустой слот должен сказать, что база пуста")
        page.evaluate("__game.addCard('deadline-msk')")
        page.click(".card-slot")
        page.wait_for_timeout(150)
        check(page.evaluate("__game.state().dialogue.picking"), "выбор карточки не открылся")
        page.screenshot(path=str(OUT / "11-card-slot.png"))
        page.evaluate("__game.closeAll()")

        # объекты с действием: ноутбук, кофемашина
        page.evaluate("__game.teleport('dorm', 9, 3, 'up')")
        st = page.evaluate("__game.state()")
        check(st["target"] and st["target"]["id"] == "desk", f"у стола нет подсказки: {st['target']}")
        page.screenshot(path=str(OUT / "12-prompt-laptop.png"))
        page.evaluate("__game.interact()")
        st = page.evaluate("__game.state()")
        check(st["mode"] == "panel" and st["panel"] == "laptop", f"ноутбук не открылся: {st['mode']} {st['panel']}")
        page.evaluate("__game.closeAll()")
        page.evaluate("__game.teleport('hall', 15, 3, 'up')")
        ht = page.evaluate("__game.state().stats.HT")
        page.evaluate("__game.interact()")
        check(page.evaluate("__game.state().stats.HT") == ht + 2, "кофе не добавил Нервы")
        page.evaluate("__game.closeAll()")

        # панели J, K, Esc
        for key, kind in (("j", "journal"), ("k", "kb"), ("Escape", "menu")):
            page.keyboard.press(key)
            try:
                page.wait_for_function(f"__game.state().panel === '{kind}'", timeout=2000)
            except Exception:
                pass
            check(page.evaluate("__game.state().panel") == kind, f"клавиша {key} не открыла {kind}")
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)
            check(page.evaluate("__game.state().panel") is None, f"Esc не закрыл {kind}")

        # Геометрия окон: при полной базе знаний все важное остается на экране и
        # достижимо колесом мыши (page.click умеет прокручивать overflow:hidden, человек нет)
        inside = """s => { const e = document.querySelector(s); if (!e) return false;
            const r = e.getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect();
            return r.top >= st.top - 1 && r.bottom <= st.bottom + 1 && r.left >= st.left - 1 && r.right <= st.right + 1; }"""
        page.evaluate("Object.keys(G.data.cards).forEach(id => __game.addCard(id))")
        page.evaluate("Object.keys(G.data.rumors).forEach(id => __game.hear(id))")
        page.evaluate("__game.closeAll()")
        for opener, kind in (("G.ui.kb()", "kb"), ("G.ui.journal()", "journal"), ("G.finale.showCheatsheet()", "cheatsheet")):
            page.evaluate(opener)
            page.wait_for_timeout(80)
            check(page.evaluate(inside, ".panel-card"), f"окно {kind} выходит за экран")
            page.mouse.move(640, 400)
            for _ in range(80):
                page.mouse.wheel(0, 500)
            page.wait_for_timeout(120)
            last = page.evaluate("""() => { const b = document.getElementById('panel-body'); return b.scrollTop + b.clientHeight >= b.scrollHeight - 2; }""")
            check(last, f"окно {kind} не прокручивается колесом до конца")
            if kind == "cheatsheet":
                check(page.evaluate(inside, "[data-act=html]"), "кнопка «Скачать HTML» вне экрана")
            page.screenshot(path=str(OUT / f"13-full-{kind}.png"))
            page.evaluate("__game.closeAll()")
        # шпаргалка знает бэкграунд: раздел «Твой маршрут в DH» в Markdown
        md = page.evaluate("G.finale.markdown()")
        check("Твой маршрут в DH" in md and "Историк" in md, "в шпаргалке нет маршрута по бэкграунду")

        # выбор карточки при полной базе: портрет и вопрос на экране, выделение видно
        page.evaluate("G.dialogue.open({ speaker: 'cat', nodes: { a: { text: 'Проверка слота', card: { prompt: 'Предъявить карточку', accept: () => null }, choices: [{ text: 'Назад', end: true }] } } }, { npc: G.data.npcs.cat })")
        page.evaluate("__game.advance()")
        page.click(".card-slot")
        page.wait_for_timeout(80)
        for _ in range(20):
            page.keyboard.press("ArrowDown")
        check(page.evaluate(inside, "#dialogue") and page.evaluate(inside, ".dlg-portrait"), "диалог выбора карточки выходит за экран")
        check(page.evaluate("""() => { const s = document.querySelector('.choice.sel').getBoundingClientRect(), b = document.getElementById('dlg-choices').getBoundingClientRect(); return s.top >= b.top - 1 && s.bottom <= b.bottom + 1; }"""), "выделенная карточка не видна")
        page.screenshot(path=str(OUT / "14-full-picker.png"))
        page.evaluate("__game.closeAll()")

        # «Сразу к месяцу» сохраняет героя: бэкграунд, внешность и бонус
        page.evaluate("__game.closeAll(); G.day.jump(3)")
        page.wait_for_timeout(200)
        hero = page.evaluate("[G.state.day, G.state.hero.name, G.state.hero.bg, G.world.player.sprite]")
        check(hero == [3, "Тест", "hist", "hero-c"], f"переход к месяцу потерял героя: {hero}")

        game_errors = page.evaluate("__game.errors()")
        errors.extend(f"G.errors: {e}" for e in game_errors)
        browser.close()

    if errors:
        print("ОШИБКИ:")
        for e in errors:
            print("  ", e)
        sys.exit(1)
    print(f"ok: {len(ROOMS)} комнат, {len(npcs)} персонажей, скриншоты в {OUT}")


if __name__ == "__main__":
    main()
