"""Два прохождения.

1. Сентябрь подробно: оба утренних поручения, вечер, смена дня, сохранение,
   академ, сессия с пересдачей и скачивание шпаргалки. Поручение «Кто я
   в системе» проходится реальными нажатиями (клавиши и клики), «Три
   расписания» через window.__game.
2. Полный прогон «с первого дня до шпаргалки» через window.__game: игрок
   выполняет все основные поручения пяти глав, пропускает побочные,
   кубики заданы средними значениями. Тест считает действия игрока по видам
   и оценивает длительность живой игры.

Тест падает при любой ошибке или предупреждении в консоли.

Запуск:  python tests/playthrough.py [папка_для_скриншотов]
Нужен Playwright для Python и установленный Chrome (channel="chrome").
"""
import sys
import json
import pathlib
from collections import Counter
from playwright.sync_api import sync_playwright

GAME = pathlib.Path(__file__).resolve().parent.parent / "index.html"
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "screenshots")
OUT.mkdir(parents=True, exist_ok=True)
errors = []


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


# Секунды живой игры на одно действие: прочитать страницу диалога, дойти
# до персонажа или предмета (с переходами через двери), заговорить, выбрать
# ответ, открыть приложение, кликнуть кнопку в окне.
SECONDS = {"page": 3, "walk": 7, "talk": 1, "choice": 2, "app": 2, "click": 2}


def full_run(p, out, errors):
    """Игрок-отличник без читов: все основные поручения, часть побочных, кубики заданы средними значениями."""
    b = p.chromium.launch(channel="chrome", headless=True)
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, accept_downloads=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"full: console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"full: pageerror: {e}"))
    page.goto(GAME.as_uri())
    page.wait_for_function("window.__game && window.__game.ready")
    page.evaluate("localStorage.clear()")

    acts = Counter()       # действия игрока по видам
    ends = {}              # время, когда герой лег спать
    per_day = {}
    report = []

    def ev(js, kind=None):
        if kind:
            acts[kind] += 1
        return page.evaluate(js)

    st = lambda: page.evaluate("__game.state()")
    q = lambda qid: st()["quests"].get(qid, {})
    dlg = lambda: st()["dialogue"]

    def click(sel, kind="click"):
        acts[kind] += 1
        page.click(sel)

    def card(cid):
        click(f"[data-act=card][data-id='{cid}']")
        check(cid in st()["cards"], f"карточка {cid} не добавлена")

    def verify(rid):
        click(f"[data-act=verify][data-id='{rid}']")
        check(st()["rumors"].get(rid) == "checked", f"слух {rid} не проверен")

    def rumor(rid):
        click(f"[data-act=rumor][data-id='{rid}']")

    def fin():
        for _ in range(40):
            d = dlg()
            if not d:
                return None
            if d["typing"]:
                page.evaluate("__game.advance()")
            elif d["choices"] or d["cardSlot"]:
                return d
            else:
                ev("__game.advance()", "page")
        raise AssertionError(f"диалог завис: {dlg()}")

    def choose(sub):
        d = fin()
        check(d and d["choices"], f"нет вариантов для «{sub}»: {d}")
        idx = [i for i, c in enumerate(d["choices"]) if sub.lower() in c.lower()]
        check(idx, f"нет варианта «{sub}» в {d['id']}#{d['node']}: {d['choices']}")
        ev(f"__game.choose({idx[0]})", "choice")
        return fin()

    def present(cid):
        ev(f"__game.presentCard('{cid}')", "choice")
        return fin()

    def talk(npc):
        ev(f"__game.teleportTo('{npc}')", "walk")
        d = dlg()
        if d and any("Зайду позже" in c for c in d["choices"]):   # предложение подождать праздник
            choose("Зайду позже")
        check(st()["target"] and st()["target"]["id"] == npc, f"не дошли до {npc}: {st()['target']}")
        ev("__game.interact()", "talk")
        return fin()

    def close():
        for _ in range(40):
            d = dlg()
            if not d:
                return
            if d["typing"]:
                page.evaluate("__game.advance()")
            elif d["choices"]:
                ev(f"__game.choose({len(d['choices']) - 1})", "choice")
            else:
                ev("__game.advance()", "page")
        ev("__game.closeAll()")

    def app(name):
        if st()["panel"] != "laptop":
            acts["walk"] += 1      # дойти до ноутбука
        ev(f"__game.openApp('{name}')", "app")

    def item(iid):
        check(ev(f"__game.openItem('{iid}')", "click") is not False, f"нет элемента {iid}")

    def topic(tid):
        ev(f"__game.topic('{tid}')", "click")

    def compose(cid, picks):
        acts["click"] += 2 + len(picks)    # кнопка, блоки, «Отправить»
        r = page.evaluate(f"__game.compose('{cid}', {json.dumps(picks)})")
        check(r is True, f"письмо {cid} не ушло: {st()['laptop']}")

    def doc(room, x, y, d="up"):
        ev(f"__game.teleport('{room}', {x}, {y}, '{d}')", "walk")
        ev("__game.interact()", "click")
        check(st()["panel"] == "doc", f"документ в {room} не открылся: {st()['target']}")

    def roll(dice, choice_sub):
        ev(f"__game.rolls({json.dumps(dice)})")
        d = choose(choice_sub) if choice_sub else None
        page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
        return fin()

    def holiday(room, hid):
        """Прийти на праздник; если рано, согласиться подождать."""
        ev(f"__game.teleport('{room}')", "walk")
        page.wait_for_timeout(600)
        d = fin()
        if d and d["choices"] and any("Подождать" in c for c in d["choices"]):
            choose("Подождать")
            page.wait_for_timeout(100)
        page.wait_for_timeout(100)
        close()
        check(st()["flags"].get("holiday:" + hid), f"нет праздника {hid}")

    def end_day(d6):
        mark = sum(acts.values())
        ends[st()["day"]] = st()["time"]
        ev(f"__game.teleport('dorm', 2, 4, 'up')", "walk")
        ev("__game.interact()", "talk")
        choose("Лечь")
        check(st()["panel"] == "summary", "нет итогов дня")
        s = st()
        page.screenshot(path=str(out / f"full-{s['day']}-summary.png"))
        ev(f"__game.rolls([{d6}])")
        click("[data-a=roll]")
        page.wait_for_timeout(120)
        click("[data-a=sleep]")
        page.wait_for_timeout(150)
        close()
        return mark

    def day_report(day, start_acts):
        s = st()
        mine = {k: v["status"] for k, v in s["quests"].items() if v and s["quests"][k]}
        n = sum(acts.values()) - start_acts
        per_day[day] = n
        report.append(f"день {day}: {n} действий, спать в {ends.get(day)}, карточек {len(s['cards'])}, статы {s['stats']}, "
                      f"поручения {sorted(k for k, v in mine.items() if v == 'done' and k[:3] == ['sep', 'oct', 'nov', 'dec', 'jan'][day - 1])}")

    # ================= СЕНТЯБРЬ =================
    ev("__game.start('Тест')")
    close()
    ev("__game.fast(true)")
    a0 = 0
    s = st()
    check(set(s["quests"]) == {"sep-isu", "sep-schedule"}, f"утро сентября: {s['quests']}")

    ev("__game.teleport('hall')", "walk")     # из общежития все дороги идут через холл
    d = talk("manager")
    check(d["id"] == "manager.sep", d["id"])
    choose("Сейчас найду")
    close()
    app("mail"); item("mail-itmoid")
    app("isu")
    click(".chip:has-text('номер ИСУ')")
    card("isu-number")
    app("chat")
    check("knowitall" in st()["unlocked"], "Всезнайка не заселился")
    topic("pinned")
    topic("ann")
    card("manager-contact"); card("choice-manual")
    app("myitmo")
    check(q("sep-choice").get("status") == "active", "выбор дисциплин не выдан")
    item("my-choice"); item("my-shot")
    compose("sep-wish", [0, 0, 0])
    compose("sep-mail-manager", [1, 1, 0, 0])
    ev("__game.closeAll()")
    d = talk("manager")
    if d and d.get("cardSlot"):
        present("isu-number")
    close()
    check(q("sep-isu").get("status") == "done", f"sep-isu: {q('sep-isu')}")
    check(q("sep-choice").get("status") == "done", f"sep-choice: {q('sep-choice')}")
    # расписание: слух, проверка, пара
    d = talk("knowitall")
    check(d["id"] == "knowitall.sep", d["id"])
    ev("__game.choose(0)", "choice")
    close()
    app("table"); verify("rumor-ics")
    ev("__game.closeAll()")
    d = talk("canon")
    check(d["id"] == "canon.sep", d["id"])
    ev("__game.rolls([2, 3, 3])")
    ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    close()
    check(q("sep-schedule").get("status") == "done", f"sep-schedule: {q('sep-schedule')} {st()['time']}")
    # лапки: холл → офис → библиотека → кот
    check(q("sep-paws").get("status") == "active", "лапки не выданы")
    d = talk("cat")
    choose("в фонд")
    close()
    check(q("sep-paws").get("status") == "done", f"sep-paws: {q('sep-paws')}")
    doc("hall", 3, 2); card("deadline-msk"); ev("__game.closeAll()")
    s = st()
    report.append("сентябрь, после поручений: " + s["time"])
    a1 = end_day(4)          # утро октября: «тыква» (грань 4)
    day_report(1, a0)

    # ================= ОКТЯБРЬ =================
    s = st()
    check(s["day"] == 2 and "helpdesk" in s["unlocked"], f"октябрь: {s['day']} {s['unlocked']}")
    app("lms")
    compose("oct-ticket-1", [0, 0])
    app("mail"); item("oct-hd-1")
    compose("oct-ticket-2", [0, 0])
    app("mail"); item("oct-hd-2")
    app("chat"); topic("ai"); card("lms-down")
    compose("oct-ticket-3", [0, 0, 0, 0])
    app("mail"); item("oct-hd-3"); card("helpdesk-routes")
    ev("__game.closeAll()")
    d = talk("helpdesk")
    close()
    check(q("oct-lms").get("status") == "done", f"oct-lms: {q('oct-lms')}")
    app("chat"); topic("flood")
    rumor("rumor-no-exam"); rumor("rumor-no-exam-ai")
    topic("ai"); verify("rumor-no-exam-ai")
    topic("methods"); card("syllabus-vs-ann")
    topic("ann")
    ev("__game.closeAll()")
    doc("office", 13, 3); verify("rumor-no-exam"); ev("__game.closeAll()")
    d = talk("keeper")
    check(d["id"] == "keeper.oct", d["id"])
    present("exam-admission")
    close()
    check(q("oct-exam").get("status") == "done", f"oct-exam: {q('oct-exam')}")
    check(st()["time"] < "14:30", f"к воркшопу опоздали: {st()['time']}")
    d = talk("canon")
    check(d["id"] == "canon.oct", d["id"])
    ev("__game.rolls([2, 3, 3])")
    ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    close()
    check(q("oct-workshop").get("status") == "done", f"oct-workshop: {q('oct-workshop')}")
    app("myitmo")
    click(".chip:has-text('шкала оценок')")
    card("grade-scale")
    ev("__game.closeAll()")
    report.append("октябрь, до классного часа: " + st()["time"])
    d = talk("manager")
    if d["node"] == "early":
        choose("Подождать")
    d = choose("баллы")
    present("grade-scale")
    choose("запись")
    choose("Вопросов больше нет")
    close()
    check(q("oct-classhour").get("status") == "done", f"oct-classhour: {q('oct-classhour')} {st()['time']}")
    # хэллоуин без подготовки: побочное поручение, праздник все равно случится
    holiday("cowork", "halloween")
    a2 = end_day(3)
    day_report(2, a1)
    hw = st()["quests"].get("oct-halloween", {}).get("status")
    report.append(f"хэллоуин (по желанию, без подготовки): {hw}")

    # ================= НОЯБРЬ =================
    s = st()
    check(s["day"] == 3, "не ноябрь")
    app("table"); card("schedule-morning")
    app("myitmo"); item("nov-my-choice")
    app("mail"); item("nov-mail-choice-table"); item("nov-mail-cash")
    app("chat"); topic("flood"); rumor("rumor-table-wins")
    topic("ann"); verify("rumor-table-wins")
    check("jam" in st()["unlocked"], "Мастер джема не заселился после объявления")
    compose("nov-mail-choice", [0, 0, 0, 0])
    ev("__game.closeAll()")
    d = talk("knowitall")
    choose("Записать в базу")
    close()
    doc("library", 2, 3); verify("rumor-deponent"); ev("__game.closeAll()")
    compose("nov-mail-requisites", [0, 0, 0])
    ev("__game.closeAll()")
    check(q("nov-stipend").get("status") == "done", f"nov-stipend: {q('nov-stipend')}")
    app("isu"); click(".chip:has-text('wi-fi')"); card("wifi-isu")
    ev("__game.closeAll()")
    d = talk("canon")
    if d["node"] == "early":
        choose("Подождать до 12:00")
    d = fin()
    check(d["node"] == "pair", f"пары нет: {d}")
    ev("__game.rolls([2, 3, 3])")
    ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    close()
    check(q("nov-moved").get("status") == "done", f"nov-moved: {q('nov-moved')}")
    d = talk("jam")
    choose("Записаться")
    close()
    d = talk("jam")
    if d["node"] == "wait":
        d = choose("Подождать")
    check(d["node"] == "s1", f"джем: {d}")
    ev("__game.rolls([2, 3, 3])"); ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    choose("этап второй")
    ev("__game.rolls([2, 3, 3])"); ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    choose("этап третий")
    ev("__game.rolls([2, 3, 3])"); ev("__game.choose(0)", "choice")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    close()
    check(q("nov-jam").get("status") == "done", f"nov-jam: {q('nov-jam')} {st()['time']}")
    report.append("ноябрь, после джема: " + st()["time"])
    check(q("nov-choice").get("status") == "active", "выборность должна перейти в декабрь")
    a3 = end_day(6)
    day_report(3, a2)
    report.append(f"розетки (по желанию, пропущено): {st()['quests'].get('nov-room', {}).get('status')}")

    # ================= ДЕКАБРЬ =================
    s = st()
    check(s["day"] == 4, "не декабрь")
    app("mail"); item("nov-mail-choice-reply"); card("choice-confirmed")
    check(q("nov-choice").get("status") == "done", f"nov-choice: {q('nov-choice')}")
    ev("__game.closeAll()")
    d = talk("knowitall")
    choose("Записать в базу")
    close()
    doc("office", 13, 3); verify("rumor-late"); card("teacher-contact"); card("late-edits"); ev("__game.closeAll()")
    compose("dec-mail-teacher", [1, 0, 0, 0, 0])
    ev("__game.closeAll()")
    check(q("dec-letter").get("status") == "done", f"dec-letter: {q('dec-letter')} {st()['time']}")
    d = talk("canon")
    choose("Сдать эссе")
    present("late-edits")
    choose("Сдать копию")
    close()
    check(q("dec-late").get("status") == "done", f"dec-late: {q('dec-late')}")
    app("lms"); item("dec-lms-timeline")
    app("chat"); topic("methods")
    app("mail"); item("dec-mail-online")
    ev("__game.closeAll()")
    d = talk("keeper")
    check(d["node"] == "quiz", f"Хранительница: {d}")
    choose("научному письму")
    close()
    check(q("dec-deadlines").get("status") == "done", f"dec-deadlines: {q('dec-deadlines')}")
    talk("knowitall"); choose("поменял"); close()
    talk("keeper"); choose("поменяли"); close()
    talk("jam"); choose("поменял"); close()
    compose("dec-mail-feedback", [0, 0, 0, 0])
    ev("__game.closeAll()")
    talk("manager")
    close()
    check(q("dec-feedback").get("status") == "done", f"dec-feedback: {q('dec-feedback')}")
    report.append("декабрь, после поручений: " + st()["time"])
    holiday("aud", "gameday")
    holiday("cowork", "newyear")
    app("mail")
    if page.locator(".mrow[data-id=dec-mail-canon-ok]").count():
        item("dec-mail-canon-ok"); card("absence-before")
    ev("__game.closeAll()")
    a4 = end_day(3)
    day_report(4, a3)

    # ================= ЯНВАРЬ =================
    s = st()
    check(s["day"] == 5 and q("jan-session").get("status") == "active", f"январь: {s['day']} {q('jan-session')}")
    d = talk("knowitall")
    choose("Записать")
    close()
    doc("hall", 3, 2); verify("rumor-confident"); ev("__game.closeAll()")
    page.keyboard.press("k"); acts["click"] += 1; page.wait_for_timeout(100); page.keyboard.press("Escape")
    d = talk("canon")
    check(d["id"] == "finale.canon", d["id"])
    ev("__game.choose(0)", "choice")
    page.wait_for_timeout(50)
    check(st()["panel"] == "finale", "сессия не открылась")
    click("[data-act=begin]")
    qs = page.evaluate("__game.questions()")
    check(6 <= len(qs) <= 8, f"вопросов {len(qs)}")
    have = set(st()["cards"])
    answers = []
    for x in qs:
        best = next((c for c in x["accept"] if c in have), None) or next((c for c in x["partial"] if c in have), None)
        answers.append((x["id"], best))
        click(f".fin-card[data-id='{best}']" if best else ".fin-card.skip")
        click("[data-act=next]")
    f = st()["finale"]
    page.screenshot(path=str(out / "full-5-grade.png"))
    report.append(f"сессия: {f['score']} из 100, {f['grade']}; ответы {answers}")
    check(f["score"] >= 60, f"отличник должен сдать на 60+: {f}")
    if f["grade"] == "FX":
        raise AssertionError("FX у отличника")
    click("[data-act=sheet]")
    check(st()["panel"] == "cheatsheet", "шпаргалка не открылась")
    page.screenshot(path=str(out / "full-6-cheatsheet.png"), full_page=True)
    with page.expect_download() as dl:
        click("[data-act=md]")
    md = pathlib.Path(dl.value.path()).read_text(encoding="utf-8")
    for url in ("my.itmo.ru", "isu.ifmo.ru", "lms.itmo.ru", "helpdesk.itmo.ru", "student.itmo.ru", "lib.itmo.ru"):
        check(url in md, f"в шпаргалке нет {url}")
    check(q("jan-session").get("status") == "done", f"поручение сессии: {q('jan-session')}")
    per_day[5] = sum(acts.values()) - a4
    s = st()
    main = [k for k, v in s["quests"].items() if v["status"] == "done"]
    report.append(f"поручений выполнено: {len(main)} из {len(s['quests'])} выданных; статы {s['stats']}; карточек {len(s['cards'])}")
    check(not any(k.startswith("academ:") for k in s["flags"]), "у отличника не должно быть академа")
    errors.extend("full: G.errors: " + e for e in page.evaluate("__game.errors()"))
    b.close()
    return acts, per_day, report


def edge_cases(p, errors):
    """Пограничные сценарии: академ от вечерних просрочек, умный игрок без слухов,
    сохранение на титуле, полночь в день сессии."""
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.on("console", lambda m: errors.append(f"edge console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"edge pageerror: {e}"))
    page.goto(GAME.as_uri())
    page.wait_for_function("window.__game && window.__game.ready")
    page.evaluate("localStorage.clear()")
    ev = page.evaluate
    ev("__game.start('Тест')"); ev("__game.fast(true)"); ev("__game.closeAll()")

    # 1. Нервы 1, вечером сгорают два основных поручения: академ этого же дня, в сохранении нет нуля
    ev("__game.setStat('HT', 1)")
    ev("__game.endDay()")
    s = ev("__game.state()")
    check(s["dialogue"] and "академ" in s["dialogue"]["text"].lower(), f"академ не начался: {s['dialogue']}")
    for _ in range(6):
        if ev("__game.state().mode") == "dialogue":
            ev("__game.advance()"); ev("__game.advance()")
    page.wait_for_timeout(80)
    s = ev("__game.state()")
    check(s["day"] == 1 and s["mode"] == "play" and s["stats"]["HT"] >= 3, f"после академа: день {s['day']}, {s['mode']}, Нервы {s['stats']['HT']}")
    check(ev("JSON.parse(localStorage.getItem(G.save.KEY)).stats.HT") > 0, "в сохранении Нервы 0")

    # 2. Умный игрок: сразу таблица, без слуха Всезнайки, пара вовремя: «Три расписания» засчитаны
    ev("__game.openApp('table')")
    page.click("[data-act=card][data-id='schedule-dh']")
    ev("__game.closeAll()")
    ev("__game.teleportTo('canon')"); ev("__game.interact()")
    for _ in range(10):
        d = ev("__game.state().dialogue")
        if not d or d["choices"]:
            break
        ev("__game.advance()")
    ev("__game.rolls([2, 3, 3])"); ev("__game.choose(0)")
    page.wait_for_function("__game.state().mode !== 'roll'", timeout=6000)
    for _ in range(10):
        d = ev("__game.state().dialogue")
        if not d:
            break
        ev("__game.advance()") if not d["choices"] else ev(f"__game.choose({len(d['choices']) - 1})")
    ev("__game.teleportTo('manager')")
    q = ev("__game.state().quests['sep-schedule']")
    check(q["status"] == "done" or set(q["steps"]) >= {"check", "pair"}, f"умный игрок без слуха провалил расписание: {q}")

    # 3. Есть сохранение: Enter на титуле не стирает его
    ev("G.save.write()")
    ev("G.ui.showTitle()"); page.wait_for_timeout(120)
    page.fill("#hero-name", "Другой"); page.keyboard.press("Enter"); page.wait_for_timeout(80)
    check(ev("G.mode") == "title" and ev("JSON.parse(localStorage.getItem(G.save.KEY)).hero.name") == "Тест", "Enter на титуле перезаписал сохранение")
    page.click("#title-continue"); page.wait_for_timeout(120)
    check(ev("G.mode") == "play", "«Продолжить» не загрузило игру")

    # 4. День сессии: полночь не наступает, итогов без сессии нет
    ev("__game.gotoDay(5, true)"); ev("__game.setTime(22 * 60 + 50)"); ev("G.time.spend(180)")
    page.wait_for_timeout(50)
    check(ev("__game.state().time") <= "23:00" and ev("__game.state().panel") is None, "в день сессии наступила полночь")
    errors.extend(f"edge G.errors: {e}" for e in ev("__game.errors()"))
    browser.close()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 720}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: errors.append(f"requestfailed: {r.url}"))

        st = lambda: page.evaluate("__game.state()")
        shot = lambda name: page.screenshot(path=str(OUT / name))

        def press(key, wait=60):
            page.keyboard.press(key)
            page.wait_for_timeout(wait)

        def finish_text():
            """Листать E, пока не появятся варианты, слот карточки или диалог не закроется."""
            for _ in range(15):
                d = st()["dialogue"]
                if not d or (not d["typing"] and (d["choices"] or d["cardSlot"])):
                    return d
                press("e")
            return st()["dialogue"]

        def close_dialogue():
            for _ in range(15):
                d = st()["dialogue"]
                if not d:
                    return
                if not d["typing"] and d["choices"]:
                    press(str(len(d["choices"])))
                else:
                    press("e")
            check(st()["dialogue"] is None, "диалог не закрылся")

        def quest(qid):
            return st()["quests"].get(qid, {})

        page.goto(GAME.as_uri())
        page.wait_for_function("window.__game && window.__game.ready")
        page.evaluate("localStorage.clear()")
        page.evaluate("document.fonts.ready")

        # ---------- старт ----------
        page.fill("#hero-name", "Тест")
        page.click("#title-start")
        page.wait_for_timeout(150)
        check(st()["mode"] == "dialogue", "нет вступления первого дня")
        close_dialogue()
        s = st()
        check(s["mode"] == "play" and s["day"] == 1 and s["time"] == "09:00", f"утро первого дня: {s['mode']} {s['time']}")
        check(set(s["quests"]) == {"sep-isu", "sep-schedule"}, f"поручения сентября не выданы: {s['quests']}")
        # заселение как в Terraria: до чата и до визита во флудилку Всезнайки нет, при входе во флудилку он заселяется
        check("knowitall" not in st()["unlocked"], "Всезнайка не должен заселиться до чата и до флудилки")
        check("knowitall" in [n["id"] for n in page.evaluate("__game.teleport('cowork')")["npcs"]], "Всезнайка должен заселиться, когда герой зашел во флудилку")

        # ================= Поручение 1: реальные нажатия =================
        # 1. менеджер в офисе
        page.evaluate("__game.teleportTo('manager')")
        press("e", 120)
        d = finish_text()
        check(d and d["id"] == "manager.sep" and d["node"] == "ask", f"менеджер: {d}")
        press("1")  # «Сейчас найду»
        check("talk" in quest("sep-isu")["steps"], "шаг «зайти к менеджеру» не засчитан")
        t_after_talk = st()["time"]
        check(t_after_talk > "09:00", "разговор не потратил время")

        # 2. ноутбук: почта → письмо ITMO ID
        page.evaluate("__game.teleport('dorm', 9, 3, 'up')")
        press("e", 150)
        check(st()["panel"] == "laptop", "ноутбук не открылся по E")
        shot("20-laptop-desktop.png")
        page.click(".os-icon[data-app=isu]")
        check("письм" in page.inner_text(".login-tip"), "ИСУ должна просить письмо со входом")
        page.click(".login [data-act=open-app][data-app=mail]")
        check(page.locator(".mrow[data-id=mail-itmoid]").count() == 1, "кнопка на экране входа не открыла почту")
        page.click(".mrow[data-id=mail-itmoid]")
        check(st()["flags"].get("sep.itmoid"), "письмо ITMO ID не засчитано")
        shot("21-laptop-mail.png")

        # 3. ИСУ: поиск кликами → личный кабинет → карточка
        page.click(".os-icon[data-app=isu]")
        page.click(".chip:has-text('номер ИСУ')")
        page.click("[data-act=card][data-id=isu-number]")
        check("isu-number" in st()["cards"], "карточка «Номер ИСУ» не добавлена")
        shot("22-laptop-isu.png")

        # чат: «Объявления» → контакт менеджера (нужен для письма)
        page.click(".os-icon[data-app=chat]")
        check("knowitall" in st()["unlocked"], "Всезнайка должен жить во флудилке")
        page.click(".topic[data-id=ann]")
        page.click("[data-act=card][data-id=manager-contact]")
        check("manager-contact" in st()["cards"], "карточка контакта менеджера не добавлена")
        shot("23-laptop-chat.png")
        press("Escape", 100)
        check(st()["mode"] == "play", "Esc не закрыл ноутбук")

        # 4. показать карточку менеджеру
        page.evaluate("__game.teleportTo('manager')")
        press("e", 120)
        d = finish_text()
        check(d and d["node"] == "show" and d["cardSlot"], f"менеджер не просит карточку: {d}")
        page.click(".card-slot")
        page.wait_for_timeout(80)
        shot("24-card-picker.png")
        page.click("button.choice.pick[data-card=isu-number]")
        d = st()["dialogue"]
        check(d and d["node"] == "thanks", f"менеджер не принял карточку: {d}")
        close_dialogue()
        check(st()["flags"].get("sep.isu-shown"), "предъявление карточки не засчитано")

        # 5. письмо из блоков: сначала адрес с сайта (вернется), потом из чата
        page.evaluate("__game.teleport('dorm', 9, 3, 'up')")
        press("e", 150)
        page.click(".os-icon[data-app=mail]")
        page.click("[data-act=compose][data-id=sep-mail-manager]")
        for b, o in ((0, 0), (1, 1), (2, 0), (3, 0)):
            page.click(f".opt[data-b='{b}'][data-o='{o}']")
        page.click("[data-act=send]")
        check(not st()["laptop"]["compose"]["result"]["ok"], "письмо на старый адрес не должно уйти")
        check(st()["flags"].get("sep.mail-old"), "возврат письма не отмечен")
        shot("25-compose-bounce.png")
        page.click(".opt[data-b='0'][data-o='1']")
        page.click("[data-act=send]")
        check(st()["laptop"]["compose"]["result"]["ok"], "письмо менеджеру не ушло")
        shot("26-compose-ok.png")
        page.click("[data-act=compose-back]")
        check(page.locator(".mrow[data-id=mail-bounce]").count() == 1, "в почте нет письма о недоставке")
        press("Escape", 100)
        check(quest("sep-isu").get("status") == "done", f"поручение «Кто я в системе» не закрыто: {quest('sep-isu')}")
        check(st()["stats"]["DX"] == 11, "награда Тайм-менеджмент +1 не пришла")

        # ================= Поручение 2: через __game =================
        page.evaluate("__game.openApp('chat')")
        page.evaluate("__game.topic('pinned')")
        page.evaluate("__game.closeAll()")
        check("pinned" in quest("sep-schedule")["steps"], "закреп не засчитан")
        page.evaluate("__game.teleportTo('knowitall')")
        check(st()["target"] and st()["target"]["id"] == "knowitall", "Всезнайка не найден во флудилке")
        page.evaluate("__game.interact()")
        page.evaluate("__game.advance()")
        page.evaluate("__game.choose(0)")  # «Записать в базу знаний»
        page.evaluate("__game.closeAll()")
        check(st()["rumors"].get("rumor-ics") == "heard", "слух не записан")
        # проверка слуха по таблице: кнопка «Сверить» в приложении
        page.evaluate("__game.openApp('table')")
        page.click("[data-act=verify][data-id=rumor-ics]")
        page.evaluate("__game.closeAll()")
        s = st()
        check(s["rumors"]["rumor-ics"] == "checked" and "schedule-dh" in s["cards"], f"слух не проверен: {s['rumors']} {s['cards']}")

        # пара: бросок 3d6 с анимацией (кубики заданы: 2+3+3 = 8 ≤ 13)
        page.evaluate("__game.teleportTo('canon')")
        page.evaluate("__game.interact()")
        page.evaluate("__game.advance()")
        d = st()["dialogue"]
        check(d and d["id"] == "canon.sep", f"Канон без пары: {d}")
        check("ТМ 13" in d["choices"][0], f"в подписи броска нет цели 13 (ТМ 11 + карточка 2): {d['choices'][0]}")
        page.evaluate("__game.rolls([2, 3, 3])")
        page.evaluate("__game.choose(0)")
        page.wait_for_timeout(900)
        check(st()["mode"] == "roll", "анимация броска не показана")
        shot("27-dice.png")
        page.wait_for_function("__game.state().mode === 'dialogue'", timeout=4000)
        d = st()["dialogue"]
        check(d["node"] == "ok", f"успешный бросок должен вести в ok: {d}")
        page.evaluate("__game.closeAll()")
        s = st()
        check(s["quests"]["sep-schedule"]["status"] == "done", f"поручение «Три расписания» не закрыто: {s['quests']}")
        check(s["time"] >= "15:30", f"пара не заняла время: {s['time']}")
        page.evaluate("__game.fast(true)")

        # ---------- кот: фонд принимает все новое разом и называет карточки, слух не принимает ----------
        page.evaluate("__game.hear('rumor-no-exam')")
        page.evaluate("__game.teleportTo('cat')")
        page.evaluate("__game.interact()")
        page.evaluate("__game.choose(2)")
        d = st()["dialogue"]
        check(d["node"] == "card" and "isu-number" in st()["shelved"], f"кот не принял карточки: {d}")
        check("Номер ИСУ" in d["text"], f"кот должен назвать принятые карточки: {d['text']}")
        check("rumor-ics" not in st()["shelved"], "слух не должен попасть в фонд")
        texts = []
        for _ in range(6):
            texts.append(st()["dialogue"]["text"])
            if "слух" in texts[-1].lower():
                break
            page.evaluate("__game.advance()")
        check(any("слух" in t.lower() for t in texts), f"кот должен объяснить про слухи: {texts}")
        page.evaluate("__game.closeAll()")

        # доска объявлений: документ в мире дает четвертую карточку (лампа появилась на третьей)
        page.evaluate("__game.teleport('hall', 3, 2, 'up')")
        press("e", 120)
        check(st()["panel"] == "doc", "доска объявлений не открылась документом")
        page.click("[data-act=card][data-id=deadline-msk]")
        press("Escape", 80)
        check("deadline-msk" in st()["cards"] and st()["flags"].get("build:lamp"), "нет карточки с доски или лампы")

        # ---------- окна: база знаний и журнал ----------
        page.evaluate("__game.teleport('dorm', 10, 5, 'down')")
        press("k", 120)
        shot("28-kb.png")
        page.click(".tab[data-tab=rumors]")
        shot("29-kb-rumors.png")
        press("Escape", 80)
        press("j", 120)
        shot("30-journal.png")
        press("Escape", 80)

        # ---------- вечер: кровать, итоги, d6, новый день ----------
        page.evaluate("__game.setTime(19 * 60 + 30)")
        page.evaluate("__game.teleport('dorm', 2, 4, 'up')")
        check(st()["target"] and st()["target"]["id"] == "bed", f"у кровати нет подсказки: {st()['target']}")
        shot("31-evening.png")
        press("e", 120)
        finish_text()
        press("1", 150)  # «Лечь спать»
        check(st()["panel"] == "summary", f"итоги дня не открылись: {st()['panel']}")
        check(page.locator("[data-a=sleep]").is_disabled(), "спать до броска d6 нельзя")
        page.evaluate("__game.rolls([5])")
        page.click("[data-a=roll]")
        page.wait_for_timeout(100)
        shot("32-summary.png")
        page.click("[data-a=sleep]")
        page.wait_for_timeout(150)
        s = st()
        check(s["day"] == 2 and s["time"] == "09:00" and s["mode"] == "dialogue", f"новый день: {s['day']} {s['time']} {s['mode']}")
        check(s["stats"]["HT"] >= 11, f"событие «Кот у двери» (5) не дало Нервы: {s['stats']}")
        check(page.evaluate("localStorage.getItem(G.save.KEY) !== null"), "автосейв не записан")
        close_dialogue()
        check("helpdesk" in st()["unlocked"], "в октябре должен заселиться Робот Хелпдеск")
        check(page.evaluate("G.laptop.data('mail').items.some(i => i.id === 'mail-reply')"), "ответ менеджера не пришел на следующий день")

        # ---------- сохранение: перезагрузка и «Продолжить» ----------
        cards_before = st()["cards"]
        page.reload()
        page.wait_for_function("window.__game && window.__game.ready")
        check(page.is_visible("#title-continue"), "нет кнопки «Продолжить»")
        page.click("#title-continue")
        page.wait_for_timeout(150)
        s = st()
        check(s["day"] == 2 and s["mode"] == "play" and s["cards"] == cards_before, f"сохранение не загрузилось: {s['day']} {s['cards']}")
        page.evaluate("__game.fast(true)")

        # ---------- академ: Нервы 0 → день заново ----------
        page.evaluate("__game.addCard('chat-pinned')")
        page.evaluate("__game.setStat('HT', 0)")
        page.wait_for_timeout(100)
        check(st()["dialogue"] and "академ" in st()["dialogue"]["text"], "нет сообщения об академе")
        close_dialogue()
        s = st()
        check(s["day"] == 2 and s["stats"]["HT"] > 0 and "chat-pinned" not in s["cards"], f"академ не вернул утро: {s['stats']} {s['cards']}")

        # ---------- сессия: FX, пересдача, зачетка ----------
        page.evaluate("__game.gotoDay(5, true)")
        page.evaluate("__game.addCard('chat-pinned')")
        # карточки-ответы на вопросы всех глав: тест проходит не все главы руками
        page.evaluate("__game.questions().forEach(q => __game.addCard(q.accept[0]))")
        page.evaluate("__game.runFinale()")
        shot("33-finale-question.png")
        qs = page.evaluate("__game.questions()")
        check(len(qs) >= 2, "в сессии нет вопросов")
        for _ in qs:
            page.click(".fin-card.skip")
            page.click("[data-act=next]")
        check(st()["finale"]["grade"] == "FX", f"без ответов должно быть FX: {st()['finale']}")
        check(page.locator("[data-act=retake]").count() == 1, "нет пересдачи после FX")
        page.click("[data-act=retake]")
        for q in qs:
            page.click(f".fin-card[data-id='{q['accept'][0]}']")
            page.wait_for_timeout(50)
            page.click("[data-act=next]")
        f = st()["finale"]
        check(f["done"] and f["grade"] == "A" and f["score"] == 100, f"после пересдачи: {f}")
        shot("34-finale-grade.png")

        # ---------- шпаргалка: скачать HTML и Markdown ----------
        page.click("[data-act=sheet]")
        check(st()["panel"] == "cheatsheet", "шпаргалка не открылась")
        shot("35-cheatsheet.png")
        with page.expect_download() as dl:
            page.click("[data-act=html]")
        html = pathlib.Path(dl.value.path()).read_text(encoding="utf-8")
        check(dl.value.suggested_filename.endswith(".html") and "isu.ifmo.ru" in html and "Номер ИСУ" in html, "HTML-шпаргалка неполная")
        with page.expect_download() as dl:
            page.click("[data-act=md]")
        md = pathlib.Path(dl.value.path()).read_text(encoding="utf-8")
        check("## Адреса" in md and "https://my.itmo.ru" in md, "Markdown-шпаргалка неполная")
        (OUT / "shpargalka.md").write_text(md, encoding="utf-8")

        dump = page.evaluate("__game.dump()")
        check(dump["chapters"][0]["id"] == "sep" and len(dump["chapters"]) == 5, "dump: не все главы")
        errors.extend(f"G.errors: {e}" for e in page.evaluate("__game.errors()"))
        browser.close()

        # ---------- полный прогон ----------
        acts, per_day, report = full_run(p, OUT, errors)
        edge_cases(p, errors)

    if errors:
        print("ОШИБКИ:")
        for e in errors:
            print("  ", e)
        sys.exit(1)
    print("\n".join(report))
    total = sum(acts.values())
    secs = sum(SECONDS[k] * v for k, v in acts.items())
    print("действия:", dict(acts), "всего", total)
    print("по дням:", ", ".join(f"день {d}: {n}" for d, n in sorted(per_day.items())))
    print(f"оценка живой игры: {secs / 60:.1f} мин (по {SECONDS})")
    print(f"ok: сентябрь пройден, день 2, сессия A, шпаргалка скачана; полный прогон до шпаргалки; скриншоты в {OUT}")


if __name__ == "__main__":
    main()
