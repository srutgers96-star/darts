# Darts

Scorebord voor 301, 501 en 1 t/m 20, gemaakt om op afstand te lezen. Staat op `https://srutgers96-star.github.io/darts/`.

Stijn en Ramon staan standaard klaar, anderen kunnen erbij. De onderlinge stand en alle statistieken blijven per telefoon bewaard (localStorage, sleutel `darts-state`).

## Installeren
- Android, Chrome: open het adres, menu rechtsboven, "App installeren" of "Toevoegen aan startscherm".
- iPhone, Safari: Delen, "Zet op beginscherm".

## Invoeren
- Een getal en OK is het beurttotaal: `85`, OK.
- Met Dubbel, Triple of plus worden het losse pijlen en rekent de app mee: `Triple 20 + 5 + 1`. Dubbel en Triple mogen voor of na het getal.
- Na drie pijlen, bij kapot of als je uit bent boekt hij vanzelf. De bull is 25, de bullseye 50 of Dubbel 25.
- Elk vak apart aantikken kan via Menu, Invoer, bordvakken.

## Spraak
- Codewoord "check": "check 52" of "check triple 5, 16, tops". Ook "score" en "finish".
- Werkt in Chrome op dit https-adres, niet binnen de Claude-app. Nog niet met een echte microfoon getest.
- Op Android luistert de app per zin en start dan opnieuw. Geeft Chrome daarbij telkens een piepje, zet dan in het menu Luisteren op "per tik".

## Voor Claude op de laptop
- Opbouw: `index.html` (schil), `style.css`, `logic.js` (`DartLogic`: finishes en het verstaan van commando's, zonder scherm, ook te laden met `require` in Node), `app.js` (opslag, geluid, spraak, wedstrijd, rekenmachine, schermen, bediening), `manifest.webmanifest`, `sw.js` en de iconen. Het lettertype Barlow Condensed staat erbij als `.woff2`, licentie in `OFL.txt`.
- Toestand: alles in `G` in `app.js`. Invoer van de rekenmachine: `kp.buf` (getal in aanbouw), `kp.pre` (klaargezette Dubbel of Triple), `kp.terms` (pijlen `{m, n}` of vrije optelgetallen `{free}`). Alleen een getal gaat naar `submitTotal`, geldige pijlen naar `submitDarts`.
- Spraak heeft twee routes: binnen claude.ai de dictatie van Claude (`window.claude.use("dictation")`), daarbuiten de Web Speech API. Op deze site bestaat `window.claude` niet en slaat de code dat over.
- Testen: `npm install --no-save jsdom` en dan `node darts-test.js` (93 controles). Zet `node_modules/` in `.gitignore`.
- Updaten: pas de bestanden aan en verhoog `CACHE` in `sw.js` (`darts-v1`, `darts-v2`, ...), anders halen telefoons de update niet op.
- Afspraken: Nederlands, geen em dashes, typografische apostrof in zichtbare tekst, geen bestanden van buiten, en de cijfers blijven zo groot mogelijk.
- Let op: deze site deelt zijn adres met `/jackpot/`. De service worker van Jackpot wist bij een update alle caches behalve zijn eigen, dus ook `darts-...`. In `jackpot/sw.js` hoort `keys.filter((k) => k.startsWith("jackpot-") && k !== CACHE)`.
