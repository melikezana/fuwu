#!/usr/bin/env python3
"""Web derlemesini (expo export --platform web) herhangi bir alt klasörde çalışacak hale getirir.

- Mutlak /_expo ve /assets yollarını göreli yapar; sayfa adresine göre <base> ekler.
- Expo Router'ın ana sayfadan başlaması için adresi "/" yapar (dosyalar <base> üzerinden yüklenmeye devam eder).
- Kullanılmayan ikon ve yazı tipi dosyalarını çıkarır (yalnızca Feather, Ionicons ve Inter 400-800 kalır).
"""
import pathlib, re, sys

dist = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "dist-web")
html = dist / "index.html"
page = html.read_text()

boot = (
    "<script>(function(){try{"
    "var dir=location.href.replace(/[?#].*$/,'').replace(/[^\\/]*$/,'');"
    "var b=document.createElement('base');b.href=dir;document.head.insertBefore(b,document.head.firstChild);"
    "if(location.pathname!=='/'){history.replaceState(null,'','/'+location.hash);}"
    "}catch(e){}})();</script>"
)
page = page.replace("<head>", "<head>\n    " + boot, 1)
page = page.replace('src="/_expo/', 'src="./_expo/').replace('href="/favicon.ico"', 'href="./favicon.ico"')
page = page.replace("</title>", "</title>\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n    <meta name=\"apple-mobile-web-app-title\" content=\"FUWU\">", 1)
html.write_text(page)

keep_fonts = re.compile(r"(Feather|Ionicons)\.[0-9a-f]+\.ttf$|Inter_(400Regular|500Medium|600SemiBold|700Bold|800ExtraBold)\.[0-9a-f]+\.ttf$")
removed = 0
for f in (dist / "assets/node_modules").rglob("*.ttf"):
    if not keep_fonts.search(f.name):
        f.unlink(); removed += 1
# Yol parçalarında "@" ve "node_modules" olmasın (bazı barındırmalar reddeder): assets/node_modules/@x → assets/lib/x
renames = [("assets/node_modules/@expo-google-fonts/", "assets/lib/expo-google-fonts/"),
           ("assets/node_modules/@expo/", "assets/lib/expo/"),
           ("assets/node_modules/", "assets/lib/")]
for js in (dist / "_expo/static/js/web").glob("*.js"):
    text = js.read_text()
    text = text.replace('"/assets/', '"./assets/')
    for old, new in renames:
        text = text.replace('"./' + old, '"./' + new)
    js.write_text(text)
import shutil
for f in sorted((dist / "assets/node_modules").rglob("*")):
    if not f.is_file():
        continue
    rel = f.relative_to(dist).as_posix()
    if "@" in f.name:  # @2x/@3x görselleri web'de istenmiyor
        f.unlink(); continue
    for old, new in renames:
        if rel.startswith(old):
            rel = new + rel[len(old):]
            break
    target = dist / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(f), str(target))
shutil.rmtree(dist / "assets/node_modules", ignore_errors=True)

# Betik dosyasını sade bir yola taşı: _expo/static/js/web/entry-x.js → js/entry-x.js
(dist / "js").mkdir(exist_ok=True)
page = html.read_text()
for js in list((dist / "_expo/static/js/web").glob("*.js")):
    shutil.move(str(js), str(dist / "js" / js.name))
    page = page.replace(f"./_expo/static/js/web/{js.name}", f"./js/{js.name}")
html.write_text(page)
shutil.rmtree(dist / "_expo", ignore_errors=True)
(dist / "metadata.json").unlink(missing_ok=True)
print(f"hazır: {dist} · kaldırılan yazı tipi: {removed}")
