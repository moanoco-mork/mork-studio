"""検索と共有のための札を、全ページにそろえて入れる（12/14 ミセル・点検は mork-staff/promo/seo_1214）。
使い方: python -I tools/seo_tags.py   （何度流しても同じ結果になる）
トップ・スタッフ・更新履歴のページを作り直したあと、新しいアプリや言語のページを足したあとに流す。
  1 canonical・説明・og（共有用の題と画像）が無いページにだけ足す（<!--SEO--> の間）
  2 App Store へのリンクに名札（pt=129773337・ct=site。プレスリリースは press）。もう名札がある物は触らない
  3 アプリのページの下に「ほかのアプリ」（<!--OTHER--> の間）。推す順：ポン旅・駅間・RemindBox・てくてく
  4 sitemap.xml の日付を、そのページを最後に直した日にする
"""
import datetime, html, json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://mork-studio.net/"
OG_STUDIO = SITE + "assets/og-studio.png"
OG_BY_DIR = {"mizutama": SITE + "assets/mizutama-icon.jpg", "moripa": SITE + "assets/moripa-icon.png",
             "pontabi": SITE + "assets/pontabi-icon.png", "railnap": SITE + "promo/railnap.png",
             "remindbox": SITE + "assets/remindbox-icon.png", "ekikan": SITE + "assets/ekikan-icon.png",
             "tekuteku": SITE + "assets/tekuteku-icon.jpg", "nippo": SITE + "assets/nippo-icon.png",
             "miharu": SITE + "assets/miharu-icon.png", "boomole": SITE + "assets/boomole-icon.jpg"}
PRIV = {"ja": "{}のプライバシーポリシー。アプリが使う情報と、その扱い方を説明しています。",
        "en": "Privacy policy for {}: what information the app uses and how it is handled.",
        "de": "Datenschutzerklärung für {}: welche Daten die App verwendet und wie sie behandelt werden.",
        "es": "Política de privacidad de {}: qué información usa la app y cómo se trata.",
        "fr": "Politique de confidentialité de {} : les informations utilisées par l’app et leur traitement.",
        "it": "Informativa sulla privacy di {}: quali informazioni usa l’app e come vengono trattate.",
        "ko": "{}의 개인정보 처리방침입니다. 앱이 사용하는 정보와 처리 방법을 설명합니다.",
        "zh-Hant": "{} 的隱私權政策：說明 App 會使用哪些資訊，以及如何處理。",
        "zh-Hans": "{} 的隐私政策：说明 App 会使用哪些信息，以及如何处理。",
        "pt-BR": "Política de privacidade de {}: quais informações o app usa e como são tratadas.",
        "ms": "Dasar privasi {}: maklumat yang digunakan oleh app dan cara ia dikendalikan.",
        "nb": "Personvernerklæring for {}: hvilke opplysninger appen bruker, og hvordan de behandles."}
DESC = {"pontabi-us/index.html": "Support for Stampmates: Travel Stamp Map, an iPhone app that collects stamps at temples, castles and sights you visit.",
        "pontabi/open-data/index.html": "iPhone アプリ「ポン旅」がスタンプの範囲に使う、OpenStreetMap の敷地の形のデータ（ODbL）を公開しています。",
        "railnap/open-data/index.html": "Open station data bundled in Railnap, published under the Open Database License (ODbL).",
        "pontabi/terms/index.html": "iPhone アプリ「ポン旅」の利用規約です。Terms of Service for Pontabi.",
        "pontabi/open-data/index.html": "ポン旅が使っている、寺社・城・施設などの敷地の形のデータです。OpenStreetMap をもとに、ODbL で公開しています。",
        "railnap/open-data/index.html": "Open station data used by the Railnap app, derived from SNCF Voyageurs open data and published under the ODbL."}
JA_NAME = {}
OTHER_H = {"ja": "ほかのアプリ", "en": "More apps", "de": "Weitere Apps", "es": "Más apps", "fr": "Nos autres apps", "it": "Altre app",
           "ko": "다른 앱", "zh-Hant": "其他 App", "zh-Hans": "其他 App", "pt-BR": "Mais apps", "ms": "Aplikasi lain", "nb": "Flere apper"}
APP_DIRS = ["pontabi", "ekikan", "remindbox", "tekuteku", "nippo", "moripa", "boomole", "mizutama", "miharu", "railnap"]
ICON = {"pontabi": "assets/pontabi-icon.png", "ekikan": "assets/ekikan-icon.png", "remindbox": "assets/remindbox-icon.png",
        "tekuteku": "assets/tekuteku-icon.jpg", "railnap": "promo/railnap.png"}
esc = lambda s: html.escape(s, quote=True)


def rd(f):
    return open(os.path.join(ROOT, f), encoding="utf-8", newline="").read()


def wr(f, s):
    open(os.path.join(ROOT, f), "w", encoding="utf-8", newline="").write(s)


def git(*a):
    return subprocess.run(["git", "-c", "core.quotepath=off", "-C", ROOT, *a], capture_output=True, text=True, encoding="utf-8").stdout


def attr(s, pat):
    m = re.search(pat, s, re.S)
    return html.unescape(m.group(1)).strip() if m else ""


def head_tags(f, s):
    s = re.sub(r"<!--SEO-->.*?<!--SEO-->", "", s, flags=re.S)
    if "noindex" in s:
        return s
    url = SITE + (f[:-10] if f.endswith("index.html") else f)
    if f.startswith("mogutan/"):  # /boomole/ への移動ページ
        url = SITE + f.replace("mogutan", "boomole").replace("index.html", "")
    title = attr(s, r"<title>(.*?)</title>")
    desc = attr(s, r'<meta name="description" content="([^"]*)"')
    lang = attr(s, r'<html lang="([^"]+)"') or "ja"
    d = f.split("/")[0]
    out = []
    if 'rel="canonical"' not in s:
        out.append(f'<link rel="canonical" href="{url}">')
    if f.startswith("mogutan/"):
        desc = "-"
    if not desc:
        if f in DESC:
            desc = DESC[f]
        else:
            name = re.split(r"[｜|]", title)[1].split("/")[0].replace("– Privacy Policy", "").strip()
            desc = PRIV[lang].format(name)
        out.append(f'<meta name="description" content="{esc(desc)}">')
    if 'property="og:title"' not in s and not f.startswith("mogutan/"):
        img = OG_BY_DIR.get(d, OG_STUDIO)
        out.append(f'<meta property="og:type" content="website"><meta property="og:site_name" content="MORK STUDIO">'
                   f'<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}">'
                   f'<meta property="og:url" content="{url}"><meta property="og:image" content="{img}">')
        if 'name="twitter:card"' not in s:
            out.append(f'<meta name="twitter:card" content="{"summary_large_image" if img == OG_STUDIO else "summary"}">')
    return s.replace("</title>", "</title><!--SEO-->" + "".join(out) + "<!--SEO-->", 1) if out else s


def store(f, s):
    ct = "press" if f.startswith("pr/press/") else "site"
    amp = "&" if f.endswith(".js") else "&amp;"

    def one(m):
        cc = "us/" if m[3] == "6837707874" else (m[2] or "")
        return f'{m[1]}https://apps.apple.com/{cc}app/apple-store/id{m[3]}?pt=129773337{amp}ct={ct}{amp}mt=8"'
    # リンク（href）と apps.js の appStore だけ。構造化データの URL は元の形のまま
    return re.sub(r'(href="|appStore: ")https://apps\.apple\.com/([a-z]{2}/)?app/id(\d+)"', one, s)


def others(f, s, jp, promo):
    s = re.sub(r"<!--OTHER-->.*?<!--OTHER-->\r?\n?", "", s, flags=re.S)
    p = f.split("/")
    if p[0] not in APP_DIRS or p[-1] != "index.html" or len(p) > 3 or "noindex" in s:
        return s
    sub = p[1] if len(p) == 3 else ""
    if sub and sub not in OTHER_H:
        return s
    lang = sub or ("en" if p[0] == "railnap" else "ja")
    up = "../" * (len(p) - 1)
    order = ["pontabi", "ekikan", "remindbox", "tekuteku"] if lang == "ja" else ["railnap", "remindbox", "tekuteku"]
    li = ""
    for a in order:
        if a == p[0]:
            continue
        if lang == "ja":
            href, nm, ca, al = f"{up}{a}/", jp[a][0], jp[a][1], ""
        else:
            has = os.path.isfile(os.path.join(ROOT, a, lang, "index.html"))
            href = f"{up}{a}/{lang}/" if has else (f"{up}{a}/" if a == "railnap" else f"{up}{a}/en/")
            k = lang if lang in promo[a]["catch"] else "en"
            nm, ca = promo[a]["name"].get(k) or promo[a]["name"]["en"], promo[a]["catch"][k]
            al = f' lang="{k}"' if k != lang else ""
        li += (f'<li><a href="{href}"{al}><img src="{up}{ICON[a]}" alt="" width="56" height="56" loading="lazy">'
               f'<span><b>{esc(nm)}</b>{esc(ca)}</span></a></li>')
    css = (".other-apps ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:14px}"
           ".other-apps li{margin:0;padding:0}.other-apps a{display:flex;gap:14px;align-items:center;height:100%;background:#fff;color:#262b33;border:2px solid #262b33;border-radius:14px;padding:12px 14px;text-decoration:none;line-height:1.6;font-size:14px}"
           ".other-apps img{border-radius:13px;flex:none;width:56px;height:56px}.other-apps b{display:block;font-size:16px}")
    nl = "\r\n" if "\r\n" in s else "\n"
    blk = f'<!--OTHER--><style>{css}</style><section class="other-apps"><h2>{OTHER_H[lang]}</h2><ul>{li}</ul></section><!--OTHER-->{nl}'
    i = s.rfind("<footer")
    return s[:i] + blk + s[i:] if i > 0 else s


def main():
    js = rd("apps.js")
    jp = {m[1]: (m[2], m[3]) for m in re.finditer(r'id: "(\w+)",\s*name: "([^"]+)",\s*genre: "[^"]+",\s*catch: "([^"]+)"', js)}
    promo = {a["id"]: a for a in json.load(open(os.path.join(ROOT, "promo", "apps.json"), encoding="utf-8"))["apps"]} \
        if isinstance(json.loads(rd("promo/apps.json"))["apps"], list) else json.loads(rd("promo/apps.json"))["apps"]
    files = [f for f in git("ls-files", "*.html").split("\n") if f] + ["apps.js"]
    n = 0
    for f in files:
        a = rd(f)
        b = store(f, a)
        if f.endswith(".html"):
            b = others(f, head_tags(f, b), jp, promo)
        if a != b:
            wr(f, b); n += 1
    dirty = set(re.findall(r"^.. (.+)$", git("status", "--porcelain"), re.M))
    today = datetime.date.today().isoformat()

    def day(m):
        f = m[2] + ("index.html" if m[2] == "" or m[2].endswith("/") else "")
        d = today if f in dirty else git("log", "-1", "--format=%cs", "--", f).strip()
        return m[1] + m[2] + m[3] + (d or m[4])
    x = rd("sitemap.xml")
    y = re.sub(r"(<loc>" + re.escape(SITE) + r")([^<]*)(</loc><lastmod>)([^<]*)", day, x)
    if x != y:
        wr("sitemap.xml", y)
    print("changed", n, "files; sitemap", "updated" if x != y else "same")


if __name__ == "__main__":
    main()
