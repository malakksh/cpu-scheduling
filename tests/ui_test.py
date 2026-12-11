"""Browser tests for the merged dist/index.html and the modular index.html.
Run: python3 tests/ui_test.py"""
import json, sys, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path("/home/claude/shots"); SHOTS.mkdir(exist_ok=True)
EXPECTED = [(17, 27), (7, 13), (6.5, 13), (6.4, 10.2), (3.5, 7), (5.5, 8.5), (18.8, 26.4)]
fails = []
def check(name, ok, detail=""):
    if not ok: fails.append(f"{name} {detail}")

def page_errors(pg):
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "fonts.g" not in m.text else None)
    return errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for target in ["dist/index.html", "index.html"]:
        url = (ROOT / target).as_uri()
        pg = b.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        errs = page_errors(pg)
        pg.goto(url); pg.wait_for_timeout(300)

        # every preset: load from sidebar, run, compare against hand-worked answers
        for i, (wt, tat) in enumerate(EXPECTED):
            pg.click(f'[data-preset="{i}"]'); pg.click("#runBtn"); pg.wait_for_timeout(120)
            got_wt, got_tat = float(pg.inner_text("#mAvgWT")), float(pg.inner_text("#mAvgTAT"))
            check(f"{target} preset {i+1}", abs(got_wt - wt) < 1e-9 and abs(got_tat - tat) < 1e-9, f"{got_wt} {got_tat}")
            foot = pg.inner_text("#resultFoot")
            check(f"{target} preset {i+1} table avg", f"{wt:.2f}" in foot and f"{tat:.2f}" in foot, foot)
            rows = pg.locator("#compareList .cmp-row:not(.cmp-head)").count()
            check(f"{target} preset {i+1} compare 6", rows == 6, rows)
            if i == 0: continue
        if target != "dist/index.html":
            check(f"{target} errors", not errs, errs); pg.close(); continue

        # compare is sorted and the best is marked with text, not only colour
        vals = pg.locator("#compareList .cmp-row:not(.cmp-head)").evaluate_all("rs => rs.map(r => parseFloat(r.querySelectorAll('.cmp-val')[0].textContent))")
        check("compare sorted", vals == sorted(vals), vals)
        check("best badge", pg.locator("#compareList .badge.best").count() >= 1)

        # validation: bad values block the run and mark fields
        pg.click('[data-preset="3"]')
        pg.fill('input[data-index="0"][data-field="burst"]', "0")
        pg.fill('input[data-index="1"][data-field="priority"]', "")
        pg.fill('input[data-index="2"][data-field="arrival"]', "-1")
        pg.click("#runBtn"); pg.wait_for_timeout(100)
        check("errors shown", pg.is_visible("#processErrors"))
        check("3 fields invalid", pg.locator('#processBody [aria-invalid="true"]').count() == 3)
        check("no run on error", pg.is_hidden("#summaryBody"))
        check("data kept", pg.input_value('input[data-index="0"][data-field="burst"]') == "0")
        check("focus on first error", pg.evaluate("document.activeElement.dataset.field") == "burst")

        # quantum validation
        pg.click('[data-preset="5"]')
        pg.fill("#quantumInput", "0"); pg.click("#runBtn"); pg.wait_for_timeout(100)
        check("quantum error", pg.is_visible("#quantumError") and "at least 1" in pg.inner_text("#quantumError"))
        pg.fill("#quantumInput", "3"); pg.click("#runBtn"); pg.wait_for_timeout(100)
        check("quantum fixed", pg.inner_text("#mAvgWT") == "5.50")

        # quantum field only for Round Robin
        pg.click('#algoSwitch [data-algo="sjf"]')
        check("quantum hidden for sjf", pg.is_hidden("#quantumField"))
        check("outputs reset on switch", pg.is_hidden("#summaryBody"))

        # keyboard: arrows move through the radio group
        pg.focus('#algoSwitch [data-algo="sjf"]'); pg.keyboard.press("ArrowRight")
        check("arrow key selects srtf", pg.get_attribute('#algoSwitch [data-algo="srtf"]', "aria-checked") == "true")

        # add / remove processes
        n = pg.locator("#processBody tr").count()
        pg.click("#addProcessBtn"); check("add", pg.locator("#processBody tr").count() == n + 1)
        pg.click('[data-remove="0"]'); check("remove + renumber", pg.inner_text("#processBody tr:first-child th").strip() == "P1" and pg.locator("#processBody tr").count() == n)
        pg.click("#clearBtn"); pg.click("#runBtn")
        check("empty list error", "at least one process" in pg.inner_text("#processErrors"))

        # idle period shows in gantt
        pg.click("#addProcessBtn"); pg.click("#addProcessBtn")
        pg.fill('input[data-index="0"][data-field="arrival"]', "2")
        pg.fill('input[data-index="1"][data-field="arrival"]', "8")
        pg.click('#algoSwitch [data-algo="fcfs"]'); pg.click("#runBtn"); pg.wait_for_timeout(100)
        labels = pg.locator(".gantt-seg").evaluate_all("els => els.map(e => e.getAttribute('aria-label'))")
        check("idle segments", labels == ["Idle from 0 to 2", "P1 from 2 to 5", "Idle from 5 to 8", "P2 from 8 to 11"], labels)

        # theme persists across reload
        start = pg.evaluate("document.documentElement.dataset.mode")
        pg.click("#themeBtn"); pg.reload(); pg.wait_for_timeout(200)
        check("theme persisted", pg.evaluate("document.documentElement.dataset.mode") != start)
        pg.click("#themeBtn")
        check("no console errors", not errs, errs)
        pg.close()

    # long timeline scrolls inside the chart, page never overflows; mobile drawer
    for w, h, name in [(1440, 900, "desktop"), (820, 1000, "tablet"), (390, 844, "phone")]:
        for mode in ["dark", "light"]:
            pg = b.new_page(viewport={"width": w, "height": h})
            errs = page_errors(pg)
            pg.add_init_script(f"try{{localStorage.setItem('cpu-lab-theme','{mode}')}}catch(e){{}}")
            pg.goto((ROOT / "dist/index.html").as_uri()); pg.wait_for_timeout(300)
            if w < 861:
                pg.click("#menuBtn"); pg.wait_for_timeout(350)
                check(f"{name} drawer open", pg.get_attribute("#menuBtn", "aria-expanded") == "true")
                if mode == "dark": pg.screenshot(path=str(SHOTS / f"{name}-drawer.png"))
                pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
                check(f"{name} drawer closed by Esc", pg.get_attribute("#menuBtn", "aria-expanded") == "false")
                pg.click("#menuBtn"); pg.wait_for_timeout(300)
            pg.click('[data-preset="6"]'); pg.wait_for_timeout(300)
            check(f"{name} drawer closes on select", w >= 861 or pg.get_attribute("#menuBtn", "aria-expanded") == "false")
            pg.click("#runBtn"); pg.wait_for_timeout(2500)
            overflow = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"{name} {mode} no page overflow", overflow <= 0, overflow)
            pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)
            pg.screenshot(path=str(SHOTS / f"{name}-{mode}.png"), full_page=True)
            check(f"{name} {mode} errors", not errs, errs)
            pg.close()
    b.close()

print("UI FAILURES:" if fails else "UI tests passed", *fails, sep="\n")
sys.exit(1 if fails else 0)
