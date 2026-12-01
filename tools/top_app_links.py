# 各言語のトップ（en/ ko/ ...）から、アプリのページへのリンクをその言語のページへ向ける。
# アプリの言語ページを足したら、もう一度これを走らせる（python tools/top_app_links.py）。
# その言語のページが無いアプリは英語のページへ（Railnap の英語はフォルダの直下）。
import os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ["en", "ko", "zh-Hant", "de", "es", "fr", "it"]
APPS = ["railnap", "mizutama", "moripa", "remindbox", "tekuteku", "boomole", "ekikan", "nippo"]
EN_AT_ROOT = {"railnap"}

def page_for(app, lang):
    if os.path.isfile(os.path.join(ROOT, app, lang, "index.html")):
        return f"../{app}/{lang}/"
    if app in EN_AT_ROOT:
        return f"../{app}/"
    if os.path.isfile(os.path.join(ROOT, app, "en", "index.html")):
        return f"../{app}/en/"
    return f"../{app}/"

for lang in LANGS:
    path = os.path.join(ROOT, lang, "index.html")
    s = open(path, encoding="utf-8").read()
    m = {a: page_for(a, lang) for a in APPS}
    block = ("<!--PG--><script>window.MORK_PG=" + json.dumps(m) +
             ";function PG(id){return window.MORK_PG[id]||('../'+id+'/');}</script><!--PG-->")
    if "<!--PG-->" in s:
        s = re.sub(r"<!--PG-->.*?<!--PG-->", lambda _: block, s, flags=re.S)
    else:
        s = s.replace('<script src="../staff.js"></script>', block + '<script src="../staff.js"></script>', 1)
    s = s.replace('BASE + a.id + "/privacy.html"', 'PG(a.id) + "privacy.html"')
    s = s.replace('BASE + a.id + "/"', 'PG(a.id)')
    s = s.replace('"../" + a.id + "/"', 'PG(a.id)')
    open(path, "w", encoding="utf-8", newline="").write(s)
    left = len(re.findall(r'a\.id \+ "/', s))
    print(lang, "ok" if left == 0 and "<!--PG-->" in s else f"CHECK left={left}", m["railnap"], m["boomole"], m["moripa"])
