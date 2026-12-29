"""Yup in a real browser: Legal's trap, a whole game, and a game without memory.

    python tests/yup_game.py trap|offline CHROME OUT_DIR [BASE_URL]

White is played through the page's own move form by a full-strength engine, so
Yup's replies, words and the last count are the real ones.
"""
import json, pathlib, sys, time
from playwright.sync_api import sync_playwright

KEY = "alfred-chess-yup.v1"
mode, chrome, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
base = sys.argv[4] if len(sys.argv) > 4 else "http://127.0.0.1:8765/alfred-chess-demo/yup/"
YUP = {"v": 1, "seen": [], "said": [], "alone": None, "silent": False, "trap": None,
       "aloneValue": None, "own": None, "bad": 0}
BEFORE = "e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 b8c6 h2h3 g4h5".split()
SEEN = [1191208, 307183, 307183, 6612, 631, 20, 4, 6, 6, 3]
BEST = """async () => {
  const {openEngine} = await import('./yup.mjs');
  const e = await openEngine(() => new Worker('../engine/stockfish-19-lite-single.js'));
  const moves = JSON.parse(localStorage.getItem('%s'))?.moves ?? [];
  const wire = moves.map(m => ({e1h1:'e1g1',e1a1:'e1c1',e8h8:'e8g8',e8a8:'e8c8'})[m] ?? m);
  const r = await e.search(wire, {movetime: 120}); e.close(); return r.best;
}""" % KEY
errors, words, poses = [], [], set()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=chrome, headless=True)
    page = browser.new_page(viewport={"width": 1400, "height": 1000})
    page.on("pageerror", lambda e: errors.append(str(e)))
    if mode == "offline":
        page.route("https://explorer.lichess.ovh/**", lambda r: r.abort())
    else:
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        state = {"schema": 2, "revision": 10, "moves": BEFORE, "skill": 3, "finish": None, "yup": {**YUP, "seen": SEEN}}
        page.goto(base + "../credits.html")
        page.evaluate("([k, s]) => localStorage.setItem(k, s)", [KEY, json.dumps(state)])
    page.goto(base)
    page.locator("#keyboard-move summary").click()

    def look():
        text = page.locator("#yup-words").text_content()
        poses.add(page.locator("#yup-face").get_attribute("data-pose"))
        if text and (not words or words[-1] != text):
            words.append(text)
            page.wait_for_timeout(500)
            page.screenshot(path=str(out / f"{mode}-{len(words)}.png"))

    def ready():
        end = time.time() + 20
        while time.time() < end:
            look()
            kind = page.locator("#status-line").get_attribute("data-state")
            if kind == "finished" or kind == "ready" and page.locator("#move-submit").is_enabled():
                return kind
            assert kind != "error", page.locator("#error").text_content()
            page.wait_for_timeout(60)
        raise AssertionError("no answer: " + page.locator("#status").text_content() + str(errors))

    limit = time.time() + (100 if mode == "trap" else 25)
    first = "f3e5" if mode == "trap" else "e2e4"
    while ready() == "ready" and time.time() < limit:
        move = first or page.evaluate(BEST)
        first = None
        saved = page.evaluate("k => JSON.parse(localStorage.getItem(k))?.moves.length ?? 0", KEY)
        page.locator("#move-from").select_option(move[:2])
        page.locator("#move-to").select_option(move[2:4])
        page.locator("#move-submit").click()
        if len(move) == 5:
            page.locator(f'[data-promotion="{move[4]}"]').click()
        page.wait_for_function("([k, n]) => JSON.parse(localStorage.getItem(k)).moves.length > n", arg=[KEY, saved])
        look()
    look()
    game = page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY)
    before_reload = page.locator("#yup-words").text_content()
    page.reload()
    page.wait_for_function("!['loading','observer'].includes(document.getElementById('status-line').dataset.state)")
    after_reload = page.locator("#yup-words").text_content()
    result = {"moves": game["moves"], "finish": game["finish"], "yup": game["yup"], "words": words,
              "poses": sorted(x for x in poses if x), "status": page.locator("#status").text_content(), "errors": errors}
    print(json.dumps(result, ensure_ascii=False, indent=1))
    assert not errors
    if mode == "trap":
        assert "h5d1" != game["moves"][11], "he took the queen"
        assert words[0].startswith("Один человек его взял"), words
        assert any(w.startswith("Всё. Больше никого") for w in words), words
        if game["finish"] or "Мат" in result["status"]:
            assert before_reload == after_reload == words[-1]
    else:
        assert words[0].startswith("Память молчит") and not any("никого не помню" in w for w in words)
    browser.close()
print("PASS yup", mode)
