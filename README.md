# Trainingsplan Radfahren

PWA für einen Rad-Trainingsplan. Läuft auf GitHub Pages, ohne Backend, alle
Daten bleiben auf dem Gerät.

**App:** https://sfutterer.github.io/trainingsplanRad/

## Entwickeln

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Domänenlogik gegen den bekannten Stand prüfen
npm run build    # Produktionsbuild nach dist/
```

Node-Version steht in `.nvmrc`. Ein Push auf `main` baut und veröffentlicht
automatisch über GitHub Actions.

**Update auf dem Gerät.** Der Service Worker läuft mit `registerType: 'prompt'`:
eine neue Fassung wird vollständig installiert und **wartet**, bis sie
`SKIP_WAITING` bekommt. Ein bloßes `location.reload()` reicht dafür nicht — der
alte Worker bedient die neu geladene Seite sofort weiter, und die App zeigt
denselben Stand wie davor. Genau das war bis zum 22.11.2026 der Fehler im
Update-Banner; die Umschaltung liegt jetzt in `src/state/update.js`. Wer eine
Änderung am Gerät prüfen will, nimmt `npm run build` plus `npx vite preview`
(Konfiguration `trainingsplan-build` in `.claude/launch.json`) — im
Entwicklungsserver gibt es keinen Service Worker und damit auch keinen
Beweis, dass das Update ankommt.

**Voraussetzung in den Repo-Einstellungen:** Settings → Pages → Build and
deployment → Source muss auf **GitHub Actions** stehen, nicht auf „Deploy from
a branch". Sonst liefert Pages den Quelltext statt des Builds aus – und die
Seite lädt nichts, weil `index.html` dann auf rohes JSX zeigt.

Bricht der Build, bleibt die zuletzt veröffentlichte Fassung stehen. Der Stand
vor dem Umbau liegt als Tag `vor-umbau` bereit.

## Den Plan ändern

Der Trainingsplan steht in `public/plan.json`, nicht im Code. Zwei Wege:

- **Dauerhaft für alle:** Datei im Repo bearbeiten und pushen.
- **Nur auf dem Gerät:** Unter „Einstellungen“ exportieren, bearbeiten, importieren.
  Der eigene Plan wird lokal gespeichert und gilt ab sofort; die Repo-Fassung
  bleibt der Default und ist per Knopf wieder erreichbar.

Beim Laden wird geprüft. Ist etwas falsch, zeigt die App eine Meldung mit dem
beanstandeten Feld und **keine Zahlen** – lieber gar keine Vorgabe als eine
falsche.

### Zwei Pläne in einer Datei

Seit dem 15.11.2026 trägt `plan.json` zwei Pläne: Plan 1 (16 Wochen ab
15.08.2026, Woche Samstag bis Freitag) und unter `folgeplan` seinen
Nachfolger, **Plan 2** (`TRAININGSPLAN_2.md`): Übergangswochenende 05./06.12.,
Woche 1 ab **Montag, 07.12.2026**, die Woche läuft **Montag bis Sonntag** – wie
die Wochen in intervals.icu.

Welcher Plan an einem Tag gilt, entscheidet `planAm` in `src/domain/week.js`
– nicht der Aufrufer. Alles, was „heute“ meint (Training, Intervalle, Test,
Zonen), sieht den Plan von heute; Kalender und Analyse fragen je Tag, und eine
Fahrt im November wird gegen Plan 1 ausgewertet, eine im Dezember gegen Plan 2.

Plan 2 erbt Zonen, Kadenz, Timer, Test und Körperblöcke von Plan 1, solange er
sie nicht selbst nennt. Seine Tage sind Listen von Einheiten:

```json
"tage": {
  "mo": [{ "kind": "kraft", "programm": "oberkoerper" }],
  "di": [{ "kind": "fahrt", "title": "Rad – Pendeln", "minutes": 40, "zone": "z2", "rad": "trekking" },
         { "kind": "steps", "zeit": "abends", "title": "Rad – VO2max …", "steps": [ … ] }],
  "mi": [ … ], "do": [ … ], "fr": [ … ], "sa": [{ "kind": "ruhe", "title": "Frei" }],
  "so": [{ "kind": "lang", "minutes": 195, "hoehenmeter": { "von": 500, "bis": 600 },
           "verpflegung": { "gProStunde": "60", "abMinuten": 90 } }]
}
```

Arten: `ruhe`, `optional`, `fahrt`, `lang`, `steps`, `test`, `kraft`,
`zirkel`. Schritte dürfen als Gruppe stehen –
`{ "wiederhole": n, "steps": […], "zwischen": […] }` –, sonst stünden die
Kurzintervalle 30/15 als 78 Einzelschritte da. `soll` je Woche ist das
Wochensoll aus der Tabelle des Plans; der Umfangsdeckel rechnet darauf.
Ausgearbeitet ist Block 1; spätere Wochen zeigen die Form der Wochen 11, 12
bzw. 9 (`fortschreibung`) und sagen das auf der Tageskarte.

Krafttraining in Plan 2 läuft im Baustein **Kraft** mit Sätzen, Supersätzen,
Pausen, Gewicht und Wiederholungen je Satz (`src/domain/kraft.js`,
`Kraftblock.jsx`). Die Stufenleitern (Liegestütz, Unterarmstütz, Seitstütz,
Klimmzug) werden auf dem Gerät gespeichert, nicht in `plan.json`; umgestellt
wird die Stufe im Übungsdialog, also an der Übung, die sie betrifft.

**Platz im Trainingsbereich.** Auf einem 375er Gerät müssen Bühne und
Tastenreihe ohne Scrollen zusammen sichtbar sein — Stand 22.11.2026 waren sie
es nicht. Deshalb: kein `bausteinkopf` in den fünf Trainingsbausteinen (die
Segmentleiste nennt sie ohnehin, im Intervall- und Testbereich bleibt er), eine
einzeilige Wochenleiste, die während eines laufenden Ablaufs ganz verschwindet,
und **kein Übungsvideo mehr auf der Bühne** – in keinem Baustein. Es stand
zwischen Anzeige und Tastenreihe, war selbst angeschnitten und schob die Tasten
unter die Navigationsleiste; angesehen hat es während eines Satzes ohnehin
niemand. Zu sehen ist es in der Übungsliste und im Übungsdialog. Die
Einstellung „Übungsbild im Timer" ist damit entfallen. Dauer und
Erholungswochen-Marke stehen jetzt in der Statuszeile unter der Bühne.

**Hinweise sind eine Auswahl, keine Sammlung.** Der Steckplatz `hinweise`
trägt nur noch die Regeln, die *während* der Einheit gelten, und zeigt sie als
Zeilen (`.merkzeilen`) statt als Karte mit Kopfzeile — bei Kraft und Beinblock
je zwei, bei Beweglichkeit und Koordination keine. Was man einmal liest und
dann weiß (Progression, Muskelkater, Freischaltregel), steht im Schluss-Slot
oder nur im Trainingsplan. Die Regeln für die Langhantel ohne Rack stehen
zusätzlich in den Schritten der betroffenen Übung, wo sie zur Bewegung gehören.

Seit Fassung 2 von Plan 2 (16.11.2026) laufen die Beine **zweimal pro Woche**:
Dienstagabend moderat (`beineModerat`, nur in Belastungswochen), Donnerstagabend
schwer (`beine`). In Block 3 und 4 nur noch Donnerstag als Erhaltung – für
noch nicht ausgearbeitete Wochen steht das am Block unter `kraftErsatz`.

Seit Fassung 3 (22.11.2026) laufen **Bankdrücken** (Mo) und **Rumänisches
Kreuzheben** (Do) mit der **Langhantel** statt mit Kurzhanteln. Eine Übung sagt
das selbst: `"langhantel": true` unter `folgeplan.kraft.uebungen`. Die
Sicherheitsregeln ohne Rack stehen einmal unter `kraft.regeln.langhantel` und
erscheinen nur in den Einheiten, in denen eine Stange vorkommt – am Dienstag
mit Kurzhanteln wären sie Lärm. Das Aufwärmen zählt dabei mit: der Satz mit der
leeren Stange ist der erste Griff an die Hantel.

Seit Fassung 4 (03.12.2026) ist **Sprint kein Ziel mehr**, Ziel 2 heißt jetzt
„lange Strecken bei hohem Tempo“. Für die App heißt das:

- **Sprints fest** im Einfahren am Dienstag: 6 × 10 s im Sitzen, in
  Erholungswochen 4 × 10 s – keine Steigerung mehr bis 10 × 15 s.
- **Tempoblöcke auf der langen Fahrt ab Block 2** (80–88 % FTP im letzten
  Drittel, 8 min Pause). Eine ausgearbeitete Woche nennt sie unter
  `so[].bloecke`; für noch nicht ausgearbeitete Belastungswochen steht die
  Startdosis des Blocks am Block unter `langErsatz` (Block 2: 2 × 10 min,
  Block 3: 3 × 15 min). Die Auswertung prüft die Blöcke gegen ihr Band und
  rechnet das Decoupling nur über den Z2-Anteil davor – dieselbe Logik wie der
  Samstag in Plan 1. Runden zählen als Block, wenn sie höchstens 2 min von der
  geplanten Blocklänge abweichen (bisher fest 10–14 min).
- **Kennzahl Durchhaltevermögen** an der langen Fahrt: Ø-Leistung beim Treten
  in der letzten Stunde ÷ Ø-Leistung beim Treten der ganzen Fahrt, ohne
  Rollphasen (`folgeplan.durchhalten`). Bei reinen Z2-Fahrten ein Hinweis unter
  95 %, an Fahrten mit Tempoblöcken nur angezeigt. Ab zwei Stunden Fahrzeit.

**Wochenleiste im Trainingsbereich:** Rumpf und Kraft lassen sich für jede
Woche ansehen und trainieren, nicht nur für die von heute – über die Plangrenze
hinweg, mit den Zirkeln und Krafteinheiten genau dieser Woche
(`trainingsWoche` in `src/domain/day.js`). Ein Sprung von der Tageskarte führt
immer zurück zur Woche von heute.

### Übungsvideos

Jede Übung trägt unter `video` die Kennung eines deutschsprachigen
YouTube-Videos. Die App zeigt das Vorschaubild und lädt den Player erst beim
Antippen, über youtube-nocookie.com. Ein eigener Plan mit `image` aus der Zeit
davor bleibt gültig.

### Aufbau einer Woche (Plan 1)

Jede Woche trägt ihre Nummer, ihre Phase, die Taktung des Rumpfzirkels und
unter `tage` je Wochentag das, was an ihm von der Woche abhängt:

```json
{ "week": 1, "phase": 1,
  "zirkel": { "workSeconds": 25, "restSeconds": 25, "rounds": 2 },
  "tage": {
    "di": { "minutes": 60, "legRounds": 0 },
    "mi": { "minutes": 0, "extra": null },
    "do": { "kind": "intervals", "title": "…", "zone": "z3", "reps": 4, … },
    "sa": { "minutes": 120, "bloecke": null },
    "so": { "optionalMinutes": 30, "legRounds": 2 }
  } }
```

Montag und Freitag fehlen: an ihnen hängt nichts von der Woche ab – der Montag
ist frei, der Freitag steht in `fridayOptional`. Ein Kürzel, das die Prüfung
nicht kennt, wird beanstandet, damit ein hingeschriebenes `"mo"` nicht
stillschweigend wirkungslos bleibt.

### Der Donnerstag: vier Formen

`tage.do.kind` sagt, was der Qualitätstag ist. `"z2"` und `"test"` nennen ihre
Dauer, `"intervals"` seine drei Zahlen (`reps`, `workMinutes`, `restMinutes`).

Für alles, was sich damit nicht schreiben lässt, gibt es `"steps"` – der Ablauf
als Schrittliste, wie ihn der Schwellentest schon immer hatte:

```json
"do": { "kind": "steps", "title": "…", "zone": "z2", "art": "z2",
        "steering": "Sprechtest für den Z2-Anteil, Watt für die 3 × 3 min",
        "steps": [
          { "type": "warm",  "label": "Einfahren",    "short": "…", "minutes": 10, "zone": "z12" },
          { "type": "ride",  "label": "Grundlage Z2", "short": "…", "minutes": 25, "zone": "z2" },
          { "type": "work",  "label": "Erhaltungsreiz 1 / 3", "short": "…",
            "minutes": 3, "zone": "z5", "rep": 1, "reps": 3,
            "zielwatt": { "min": 240, "max": 250, "herkunft": "112–116 % der Arbeits-FTP 215 W" } },
          …
        ] }
```

Ein Schritt ist `warm`, `ride`, `work`, `rest` oder `cool` und trägt entweder
`minutes` oder `seconds`. `effort` ersetzt auf der Karte und im Ring das
Pulsband – für alles, was nach Watt oder nach Anstrengung gefahren wird. `say`
ersetzt, was die Sprachausgabe zu diesem Schritt sagt; ohne Angabe gilt der
Satz seiner Art. Die Dauer des Tages wird aus den Schritten gerechnet und darf
deshalb nicht daneben stehen; `art` bestimmt das Einheitszeichen in Plan und
Analyse und steht ohne Angabe auf `"intervalle"`.

Damit braucht ein Tag mit eingebetteten Blöcken, ungleichen Wiederholungen oder
gemischten Zonen keine Codeänderung mehr – nur einen Eintrag in dieser Datei.

### Zwei FTP-Werte und die Zielbänder

Neben dem Testwert (`ftp` in den Schwellen, aus dem Schwellentest) trägt
`plan.json` eine `arbeits_ftp` mit Datum und Herkunft. Zonen, Zonenanzeige und
Trainingslast rechnen weiter gegen den Testwert – Z2 hängt an LT1, und die
Tests bleiben nur so vergleichbar. Die Arbeits-FTP trägt **ausschließlich** die
Zielwatt der Qualitätseinheiten. Fehlt sie, gilt der Testwert; dann stehen die
alten Zahlen da und nicht etwa keine.

Ein Zielband entsteht auf zwei Wegen, und das feste hat Vorrang:

| Weg | Wo | Wofür |
|---|---|---|
| Prozentsatz | `do.power`, `sa.bloecke` über `saturdayRide.blockPower` | bleibt von sich aus richtig, wenn sich die Arbeits-FTP ändert |
| `zielwatt` | an `tage.do`, an einem `work`-Schritt, an `tage.sa.bloecke` | alles, was sich als Prozentsatz der **heutigen** Arbeits-FTP nicht richtig schreiben lässt |

`zielwatt` ist `{ min, max, herkunft }`; `min` gleich `max` heißt ein fester
Wert und keine Spanne. `herkunft` ist Pflicht, weil ein festes Band seine
Grundlage nicht mitrechnen kann – sie steht am Ring, auf der Tageskarte und in
der Analyse neben der Zahl. Drei Fälle brauchen den festen Weg: ein Band, das
in 5-W-Schritten nachgesteuert wird und deshalb keine runde Prozentzahl mehr
ist; ein bewusst niedrig gehaltener Wert in einer Erholungswoche; und die schon
gefahrenen Wochen, deren Analyse gegen die Vorgabe rechnen muss, die an ihrem
Tag galt.

Das Band ersetzt in Ring und Karte das Wattband der Zone – das kommt aus dem
Testwert und ist an einem Intervalltag die falsche Zahl. Der Puls bleibt als
Zone stehen, ohne Watt: er wird erst am Intervallende gelesen.

### Nachsteuerung des Donnerstagsbands

Zu einem Intervalltag mit Zielband zerlegt `src/domain/wiederholungen.js` die
Aufzeichnung in ihre Wiederholungen – aus den Runden von intervals.icu, sonst
aus den stärksten Fenstern der Solldauer – und nennt je Wiederholung Ø-Leistung
und den Ø-Puls der **letzten 60 s**. Daraus folgt ein Hinweis für das nächste
Mal: +5 W, wenn das Band gehalten wurde und der Puls die LTHR nicht erreicht;
−5 W bei einem Leistungseinbruch über 5 % zur letzten Wiederholung; sonst Band
halten. Eine bewusst schnellere Schlusswiederholung zählt nicht mit.

Die App **ändert `plan.json` nicht selbst.** Der Hinweis steht in der Analyse,
die Anpassung bleibt eine bewusste Entscheidung – wie beim Schwellentest, dessen
Ergebnis auch nicht von selbst in die Zonen wandert. Und wo die Regel eine nicht
messbare Bedingung nennt („die Atmung am Limit"), sagt die App das und
entscheidet nicht.

### Schemafassung und Migration

Die Datei trägt eine `schemaVersion`, aktuell **3**. Ein lokal gespeicherter
Plan einer älteren Fassung wird beim Laden **gehoben**, nicht abgelehnt: die
Umschreibung steht in `src/domain/migration.js` und läuft, bevor geprüft wird.
Der gehobene Plan wird einmal zurückgeschrieben, damit er nicht bei jedem Start
erneut wandern muss.

Bis Fassung 2 nannten die Feldnamen den Wochentag (`tuesdayMinutes`,
`saturdayBlocks`); der Donnerstag stand daneben schon als vollwertiges Objekt.
Fassung 3 gibt jedem Tag dieselbe Form.

Für eine Fassung, zu der es keinen Migrationsschritt gibt, bleibt es beim alten
Verhalten: die Prüfung lehnt sie mit einer Zahl ab, statt Felder zu raten.

## Aufbau

| Verzeichnis | Inhalt |
|---|---|
| `src/domain/` | Plan, Zonen, Analyse, Timer. Rein: kein DOM, kein fetch, keine Uhr außer als Parameter |
| `src/data/` | Speicher, Profile, Google-Anmeldung, `plan.json`, intervals.icu |
| `src/platform/` | Wake Lock, Sprachausgabe, Töne, Haptik – jede darf ausfallen |
| `src/state/` | Signals |
| `src/ui/` | Komponenten und die acht Bereiche |
| `test/` | Prüfsummen über die Tagesstruktur, dazu Migration, Kalender, Abgleich |

`TRAININGSPLAN.md` ist die fachliche Spezifikation. Bei Änderungen am Plan muss
sie mitgezogen werden.

## Schreibweisen im Code

**Kommentare in ASCII-Umschrift** (`waere`, `laeuft`, `Uebung`), **Nutzertexte
mit echten Umlauten**. Das ist keine Nostalgie: die Bezeichner des Projekts
sind selbst transliteriert – `Uebungsliste`, `Koerperablauf`, `blaettern`,
`zuruecksetzen` –, und Kommentare erwähnen sie ständig. Mit Umlauten im
Fließtext wäre jede Nennung eines Bezeichners ein Sonderfall, und
`testBloecke` stünde neben „testBlöcke". Die Trennung hat außerdem den
Nebeneffekt, dass man Nutzertext im Diff sofort erkennt.

`npm run lint` prüft ESLint-Regeln, die Fehler finden, keine Formatierung –
dafür sorgt `.editorconfig`. `npm run check` läuft Linter, Tests und Build in
der Reihenfolge, in der auch die GitHub-Action sie ausführt.

## Anmeldung und Profile

Oben rechts steht das Profilbild. Dahinter lässt sich ein Google-Konto anmelden;
jedes angemeldete Konto bekommt einen **eigenen Datenbestand** – Protokolle,
Testhistorie, Erhebungen, Schwellenwerte, Zugänge, Plan und Einstellungen.

Was die Anmeldung **nicht** tut: hochladen, abgleichen, schützen. Es gibt kein
Backend. Alles bleibt im `localStorage` des Geräts, und ohne Server lässt sich
die Signatur des ID-Tokens nicht prüfen – wer den Speicher dieses Browsers
öffnet, liest jedes Profil ohne Anmeldung. Die Anmeldung **ordnet Daten zu, sie
verschließt sie nicht**. Für zwei Geräte bleibt die Sicherung der Weg.

Ohne Anmeldung läuft die App unverändert weiter, auf demselben Bestand wie
bisher: das lokale Profil benutzt die Schlüssel ohne Präfix, angemeldete
Profile liegen unter `profil:google:<sub>:`. Die `sub` ist die Kontokennung von
Google und nicht die Mailadresse – die kann sich ändern, ohne dass der Bestand
mitwandern soll.

**Beim Update:** der Bestand, der vor der ersten Anmeldung auf dem Gerät lag,
wandert vollständig in das **erste Profil, das sich anmeldet**, und wird dort
angezeigt. Das passiert genau einmal; ein zweites Konto fängt leer an. Ein
Merker im Speicher hält fest, wer ihn bekommen hat.

### Client-ID

Die Client-ID steht offen in `src/data/google.js`. Das ist Absicht: eine
Client-ID ist dafür gebaut, öffentlich zu sein, und sie landet ohnehin im
ausgelieferten Bundle – die App liegt auf GitHub Pages, das gebaute JavaScript
ist lesbar. Geschützt wird sie nicht durch Geheimhaltung, sondern durch die
**Authorized JavaScript origins** in der Google Cloud Console: sie funktioniert
nur von den dort eingetragenen Herkünften, sonst `origin_mismatch`.

Das **Client secret**, das Google in derselben JSON-Datei mitliefert
(`GOCSPX-…`), gehört **nicht** ins Repo und wird auch nicht gebraucht – die App
holt nur ID-Tokens, der Code-Austausch kommt nie vor.

Der Client steht auf **Testing** mit einer Testnutzer-Liste. Das erspart
Domain-Nachweis, Homepage und Datenschutzerklärung, die Google für externe Apps
im Production-Status verlangt. Wer sich anmelden können soll, muss in
[Google Auth Platform → Zielgruppe](https://console.cloud.google.com/auth/audience)
als Testnutzer eingetragen sein (bis 100). Die erteilte Zustimmung läuft nach
sieben Tagen ab; da die App nach der ersten Anmeldung nie wieder
authentifiziert, merkt man davon nur etwas, wenn man sich nach längerer Pause
erneut anmeldet.

**Eine eigene ID** braucht nur, wer die App unter einer anderen Adresse
betreibt – dann bei
[Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients)
einen Client vom Typ *Webanwendung* anlegen, unter *Authorized JavaScript
origins* die eigene Herkunft eintragen (nur Schema und Host, **ohne Pfad**) und
die ID als `VITE_GOOGLE_CLIENT_ID` in den Build geben – lokal über `.env`
(siehe `.env.example`), im Deploy über die Repository-Variable
`GOOGLE_CLIENT_ID`. Das überschreibt die mitgelieferte.

Der Build ist der einzige Weg dorthin. Ein Feld in den Einstellungen gab es
kurzzeitig; es ist weg, weil es eine Einstellung war, die jeder Nutzer sah und
nur der eine Mensch brauchte, der die App ohnehin selbst baut.

## Daten sichern

Trainingsprotokolle, Testhistorie und Erhebungen liegen nur im `localStorage`
dieses einen Browserprofils. Unter „Einstellungen“ steht der Knopf für die
Sicherung – das ist die einzige Kopie, die es gibt.

Die Sicherung umfasst **ein Profil**: den Bestand, der beim Herunterladen offen
ist. Wer zwei Konten benutzt, lädt zwei Dateien herunter. Wer angemeldet ist und
eine Sicherung einspielt, überschreibt damit nur sein eigenes Profil; die
Profilliste des Geräts und die Anmeldung selbst stehen nicht in der Datei.

## Aufbau der Oberfläche

Unten die vier Bereiche, die während des Trainings gebraucht werden: **Plan**,
**Kraft**, **Intervalle**, **Analyse**. Oben links das Menü mit allen Bereichen,
oben rechts die Glocke und daneben das Profilbild.

Die **Glocke** meldet drei Dinge: einmal am Tag, was heute ansteht; ein rotes
Wellness-Gate; und einen Tag der vergangenen Woche, an dem die Vorgabe
ausgefallen oder zu kurz gekommen ist. Liegt etwas an, steht eine Zahl an der
Glocke. Beim Antippen werden die Meldungen gezeigt und beim Schließen gelöscht –
gemerkt wird nur, welche Meldung weg ist, nicht ihr Text. Liegt nichts an, zeigt
die Glocke wie bisher den Tagesüberblick. Das Gate und die verpassten Tage
brauchen den intervals.icu-Schlüssel; ohne ihn bleibt die Tagesmeldung.

Nur über das Menü erreichbar, weil man sie selten braucht:

- **Schwellentest** – Anleitung, Anlauf als Zeitleiste, Go/No-Go zum Abhaken,
  die Uhr für Test, Tempotest und Öffner, die VO2max-Referenz mit ihrer
  118-%-Gegenprobe, und die einzige Stelle, an der ein Test eingetragen wird
- **Zonen & Schwellenwerte** – Zonenmodell, FTP, LTHR und HFmax von Hand
  korrigieren, Verlauf und Testhistorie, Sprechtest-Erhebung
- **Einstellungen** – Zugänge, Erscheinungsbild, Planbeginn, Plan, Sicherung, Diagnose
- **Über die App** – Version, welche Schnittstelle wofür benutzt wird, was dabei
  das Gerät verlässt, Zeitgrenzen, Nachweise

## Testablauf und Varianten

Der Ablauf des Schwellentests trägt in `plan.json` eine Kennung und eine
Fassungsnummer (`thresholdTest.id`, `.fassung`). Sie wandert in jeden Eintrag der
Testhistorie. Grund: der Trainingsplan verlangt einen **identischen Ablauf über
alle drei Termine**, sonst sind die Werte nicht vergleichbar – ohne Kennung wäre
diese Regel nicht prüfbar, und zwei Werte aus zwei Protokollen stünden
stillschweigend in derselben Linie. Weichen Einträge voneinander ab, sagt die
Testhistorie das.

Deshalb gibt es genau **ein** aktives Protokoll und keine Liste: eine Liste wäre
die Einladung, die Regel zu brechen.

Aus demselben Grund gibt es genau **eine** Stelle, an der ein Test eingetragen
wird: „Schwellentest“ → **Ergebnis**. Bis zum 10.09.2026 stand daneben ein
zweites Formular unter „Zonen & Schwellenwerte“, das denselben Speicher füllte,
aber weniger fragte – Ø-Watt, Kadenz, Gewicht, Bedingungen, kein Ø-Puls und kein
RPE. Ein darüber angelegter Eintrag hatte damit keine LTHR, also gerade die Zahl
nicht, aus der alle Pulsbänder entstehen. Der Zonen-Tab korrigiert seither nur
noch FTP, LTHR und HFmax; eine getippte Korrektur ist keine Messung und landet
nicht in der Testhistorie.

Diese eine Stelle zeigt auch, was schon eingetragen ist. Oben steht die Wahl des
Termins – jeder Termin des Plans, dazu jeder Tag, an dem tatsächlich ein Test
steht, dazu heute –, darunter dessen Zahlen. Ein gespeicherter Test kommt
vollständig in die Felder zurück und lässt sich berichtigen; gespeichert wird
**ein Eintrag je Tag**, eine Korrektur ersetzt ihn also, statt eine zweite Zeile
für denselben Tag anzulegen. Die Schwellenwerte setzt dabei nur der jüngste Test:
eine Korrektur am ersten Termin darf das Zonenmodell nicht acht Wochen
zurückwerfen.

Der gefahrene Tag zählt, nicht der geplante. Fällt das Go/No-Go durch, wird der
Test verschoben – deshalb steht „heute“ immer zur Wahl, und ein Eintrag an einem
Tag, den der Plan nicht als Testtermin kennt, taucht in der Liste auf wie jeder
andere.

## Woher die Zonen kommen

Keine Zonengrenze steht im Code. Die **Übergangsbänder** (bpm, absolut) und die
**Coggan-Prozentsätze** stehen in `plan.json` unter `heartRateZones`, die
Wattzonen als Faktoren unter `powerZones`; LTHR und FTP kommen aus dem
Schwellentest.

Welches Modell gilt, entscheidet `usesCoggan`: ab `heartRateZones.cogganFromWeek`
(im ausgelieferten Plan **Woche 5**) **und** nur, wenn eine LTHR eingetragen ist.
Beides muss zutreffen – ohne Messung rechnet die App nicht mit Zonen, die es
nicht gibt, und vor der Grenzwoche gelten die Übergangsbänder, weil der Test die
Bänder des **Folgeblocks** misst und nicht die der laufenden Woche.

Das führte zu einem Missverständnis, das die Karte jetzt selbst ausräumt: wer den
Test am Donnerstag der Woche 4 einträgt, sieht die Pulsbänder unverändert stehen,
während die Wattzonen aus der frisch gemessenen FTP sofort erscheinen – die
hängen an keiner Woche. Eine Karte, die halb umschaltet und nichts dazu sagt,
sieht aus wie hartcodierte Zahlen. `zonenGrund` unterscheidet deshalb „zu früh“
(LTHR liegt vor, Woche noch nicht erreicht – mit Datum, ab dem gerechnet wird)
von „kein Test“ (es fehlt die Messung), und die Karte schreibt beides hin.

### Woraus die Zonenverteilung gerechnet wird

Die Auswertung einer Fahrt zählte bis zum 12.09.2026 immer den **Puls**, und bis
Woche 5 gegen die Übergangsbänder. Das musste scheitern, sobald der Test lief:
die Übergangsbänder stützen sich auf eine ungeprüfte HFmax und auf
Geschwindigkeit als Ersatz für Leistung, und `TRAININGSPLAN.md` nennt sie
ausdrücklich eine Arbeitsannahme bis zum Testtag. Für den Donnerstag schreibt
Abschnitt 7 längst vor: „Ab Woche 5 wird stattdessen die Zeit in der Watt-Zone
gezählt." Dieselbe Regel gilt jetzt für jede Radeinheit — eine Fahrt wird nicht
danach beurteilt, welcher Wochentag sie ist.

`zonenQuelle` entscheidet **je Fahrt**, nicht je Tag: Rennrad mit Leistungsmesser
und Trekkingrad ohne können derselbe Tag sein.

| Quelle | wann | Bänder |
|---|---|---|
| `watt` | ab `cogganFromWeek`, mit FTP und Leistungsstrom | Coggan-Leistungszonen |
| `hf-coggan` | ab `cogganFromWeek` ohne Leistung | Coggan-Pulsbänder aus der LTHR, Einheit als „ohne Leistungsdaten" gekennzeichnet |
| `hf-uebergang` | Woche 1–4, oder es fehlen beide Schwellenwerte | Übergangsbänder — damit bleiben die Wochen 1–4 reproduzierbar |

Zwei Dinge macht der Leistungsstrom nötig, die der Puls nicht brauchte:

**30 s gemittelt** (`WATT_FENSTER_SEK`). Roher Leistungsstrom ist kein
Intensitätsmaß — er springt zwischen 0 W im Rollen und 400 W an jeder
Bodenwelle, und eine gleichmäßig gefahrene Ausfahrt verteilt sich
Sample-für-Sample über alle fünf Zonen. Der Puls glättet sich von selbst, weil
der Kreislauf träge ist; die Leistung tut es nicht. Dreißig Sekunden, weil das
die Zeitkonstante der normalisierten Leistung ist. Zentriert, nicht nachlaufend:
ein nachlaufendes Mittel verschöbe das Histogramm um eine halbe Fensterlänge.

**Rollzeit zählt nicht** (`ROLLEN_WATT`). Ohne Drehmoment keine Leistung — 0 W
ist Freilauf und keine niedrige Intensität. Sie in Z1 zu zählen liest sich
harmlos, verschiebt aber genau die Kennzahl, an der „zu locker" hängt. Die
Anteile gelten deshalb auf die getretene Zeit; die Rollzeit steht daneben.

Zum **Zählen** werden die Lücken der Coggan-Definition geschlossen (Z1 bis 55 %,
Z2 ab 56 % — die zwei Watt dazwischen fielen sonst aus der Gesamtzeit), und das
oberste Band ist oben offen: ein Sprint mit 130 % FTP gehört in Z5 und nicht in
keine Zone. Angezeigt werden weiterhin die Coggan-Grenzen selbst.

### Die Entkopplung sticht die Zonenzählung

Auf Tagen **ohne geplante Blöcke** unterdrückt eine Entkopplung von ≤ 5 %
(`ENTKOPPLUNG_GUT`) die Warnung „zu hart gefahren", auch wenn die Zonenzählung
sie auslösen würde. Die Zählung fragt, wie viel Zeit oberhalb einer Grenze lag;
die Entkopplung fragt, ob der Körper aerob gearbeitet hat. Oberhalb der aeroben
Schwelle steigt der Puls bei gleicher Leistung im Verlauf der Fahrt — bleibt er
flach, war die Fahrt aerob, und dann lag die Grenze falsch, nicht die Fahrt.

Wo Blöcke vorgesehen sind, gilt das nicht: dort prüft die Zählung ihre Dosis,
und eine flache Entkopplung sagt nichts darüber, ob 15 statt 45 min Z3 gefahren
wurden. Von „zu locker" entlastet sie ebenfalls nicht — dort fehlt der Reiz, und
flacher Puls ist genau das Symptom.

Der Anlass war die Ausfahrt vom 12.09.2026: 147 min, 56,6 km, flach, 139 W Ø,
132 bpm Ø, Entkopplung **−0,9 %** (140,4 → 142,6 W bei 131,4 → 132,3 bpm über
die beiden Hälften) — und eine Warnung „31 % der Zeit über Z2". Der Test vom
10.09. hatte als Ø-Puls der 20 min 152 bpm ergeben; Coggan aus 152 legt Z2 auf
103–135 bpm, ein Grundlagenpuls von 132 liegt damit in Z3. Nicht die Fahrt war
zu hart, die Bezugszahl war zu niedrig.

Wichtig für das Verständnis der Grenze: **die Umstellung auf Watt allein spricht
diese Fahrt nicht frei.** Coggan-Z2 endet bei 76 % FTP, also 146 W; ein Schnitt
von 139 W liegt sieben Watt darunter, am oberen Rand von Z2. Eine
zweieinhalbstündige Fahrt wandert um mehr als sieben Watt, auch über 30 s
gemittelt — ein knappes Drittel der Zeit liegt rechnerisch in Z3, und daran
ändert kein Maßstab etwas. Der Leistungsstrom ist der bessere Maßstab, weil er
nicht an einer einzigen geratenen Pulszahl hängt. Freigesprochen wird die Fahrt
von der Entkopplung. Beide Tests stehen in `test/domain.test.js` und
`test/abgleich.test.js`.

### Gemessen oder von Hand

FTP, LTHR und HFmax entstehen auf zwei Wegen: ein Schwellentest **misst** sie,
oder man **trägt sie ein**. Beide gelten gleich – gerechnet wird mit dem, was
zuletzt gesetzt wurde, eine von Hand eingetragene LTHR trägt die Coggan-Bänder
genauso wie eine gemessene. Was fehlte, war die Auskunft, welcher Fall vorliegt:
die Karte behauptete „aus Test übernommen“, sobald überhaupt eine LTHR dastand.

Seit dem 10.09.2026 hängt die Herkunft an jedem Wert **einzeln**
(`thresholds.quellen`), weil der Normalfall gemischt ist – HFmax misst kein
Schwellentest:

| | markiert wird |
|---|---|
| `schwellenAusTest` | was der Test hergab, auch bei unveränderter Zahl (eine Wiederholungsmessung ist eine Messung) |
| `schwellenVonHand` | was sich geändert hat (wer nur HFmax nachträgt, macht damit keine gemessene FTP zu einer getippten) |

Werte aus der Zeit davor tragen keinen Vermerk. Die Anzeige rät dann nicht,
sondern schreibt „nicht vermerkt“ – eine geratene Herkunft stünde so bestimmt da
wie eine belegte. Beim nächsten Setzen des Wertes klärt sich das von selbst.

#### Wer gewinnt, wenn beide denselben Wert setzen

Der zuletzt gesetzte — und dafür trägt die Eingabe von Hand seit dem 12.09.2026
einen Zeitpunkt (`seit`). Ohne ihn reichte es genau solange, wie ein Test nur
einmal gespeichert wird; seit ein gespeicherter Test wieder aufgemacht und
berichtigt werden kann, nicht mehr.

> **Ein Test setzt einen Wert nur, wenn nach seinem Testtag keine Eingabe von
> Hand steht.**

Verglichen wird die Eingabe mit dem **Testtag**, nicht mit dem Zeitpunkt des
Speicherns: der Testtag ist das Datum, an dem gemessen wurde, und ein Nachtrag
drei Wochen später macht die Messung nicht neuer. Ein späterer Test gewinnt
dagegen immer — seine Messung liegt nach der Eingabe. `ueberstimmteFelder` sagt,
welche Felder die Hand behalten hat; der Testbereich schreibt es in seine
Meldung, damit kein Messwert stillschweigend unter den Tisch fällt. Die Messung
selbst bleibt in der Testhistorie, sie trägt nur nicht die Zonen.

Der Anlass: der Test vom 10.09.2026 ergab als Ø-Puls der 20 min 152 bpm, und
Coggan daraus legt Z2 auf 103–126 bpm — eine Grundlagenfahrt mit 132 bpm liegt
darin in Z3. Die Schwellen-HF gehört dort nicht hin und wurde am 12.09. von Hand
auf 163 gesetzt. Ein Tippfehler im Testeintrag, zwei Tage später berichtigt,
hätte die 152 wieder über die 163 gelegt — still, und mit ihr den Fehlalarm.

ISO-Zeichenketten vergleichen sich dabei wie Zeitpunkte, und ein Zeitstempel ist
länger als der Tag, in dem er liegt: `'2026-09-10T18:04' > '2026-09-10'`. Eine
Eingabe am Testtag selbst gewinnt damit gegen den Test, und das ist richtig —
gefahren wurde an diesem Tag vorher. Eingaben ohne Zeitpunkt (aus der Zeit vor
dieser Änderung) können eine Messung nicht überstimmen.

Die Auswertung vergangener Fahrten rechnet immer mit den **geltenden**
Schwellenwerten, nicht mit denen, die zur Zeit der Fahrt gespeichert waren.

Ein Donnerstag darf daneben eine **Variante** tragen – eine zweite zulässige Form
desselben Tages, über die am Tag selbst entschieden wird. Im ausgelieferten Plan
ist das die VO2max-Referenz in Woche 5: fünf Minuten maximal als erste
Wiederholung statt der fünften. Der Regelfall bleibt unverändert daneben stehen;
die Wahl steht auf der Tageskarte und wird gespeichert. Drei Zustände, und alle
drei sind unterscheidbar: noch nicht entschieden, Variante gewählt, ausdrücklich
abgewählt. Die Wochensumme rechnet mit der Variante, weil der Trainingsplan sie so
nennt – `weekPlanMinutes` kennt weder Datum noch Zustand, und die zwei Minuten
Unterschied liegen unter der Auflösung des Umfangsdeckels.

## Zugänge

| Dienst | Wofür | Schlüssel |
|---|---|---|
| intervals.icu | Aktivitäten, Streams, Wellness – nur lesend | nötig, Settings → Developer Settings |
| Thunderforest | Kartenkacheln in der Analyse (Atlas, OpenCycleMap, Landscape) | optional, sonst OpenStreetMap |
| Open-Meteo | Temperatur, Feuchte, Niederschlag und Wind je Stunde | keiner |
| Overpass (OpenStreetMap) | Untergrund der gefahrenen Wege | keiner |
| Google | Anmeldung, trennt die Profile auf einem Gerät | optional, Client-ID (siehe oben) |
| YouTube | Übungsvideos (Vorschaubild, Player erst beim Antippen) | keiner |

Die Anleitung, wo man die Schlüssel bekommt, steht in der App hinter dem
Fragezeichen der jeweiligen Zeile.

Zu intervals.icu geht kein schreibender Aufruf. Bis zum 10.09.2026 gab es genau
einen – das Gewicht des Testtages in die Wellness –, und der trug den Wert
dorthin zurück, wo ihn die Waage über Garmin ohnehin schon abgelegt hatte. Der
Schlüssel braucht keine Schreibrechte.

## Farben

Neutrales Grau als Grundton, ein gedämpftes Blau als einziger Akzent – für das
aktive Navigationsziel, den Hauptknopf, Gruppenüberschriften und Verweise.
Alles andere bleibt flach.

Farbe trägt nur dort Bedeutung, wo sie gebraucht wird:

| Wo | Warum |
|---|---|
| Zonenrampe Z1–Z5 | Blau → Grün → Gelb → Orange → Rot, Farbton gespreizt, Sättigung zurückgenommen |
| Timerphasen | warm = Belastung, kühl = Erholung – aus zwei Metern schneller lesbar als jede Beschriftung |
| Tageskarten | keine Typfarbe; das Zeichen der Einheitsart trägt die Farbe |

Alle Werte liegen als Tokens in `src/ui/theme.css`, je einmal für hell und
dunkel. Jede Zonenfarbe erreicht mindestens 5:1 gegen ihre Fläche.

## Analyse

Zuerst eine Liste der Aufzeichnungen aus dem gewählten Zeitraum, nach Tagen
gruppiert – eine Abfrage. Die Auswertung läuft erst beim Antippen eines Tages:
Pulszonen aus den Streams, Abgleich mit dem Plan, je Fahrt eine Streckenkarte
und die Bedingungen.

Ausgewertet wird der **Tag** und nicht die einzelne Fahrt. Der Plan macht seine
Vorgabe je Tag; wer sie auf zwei Fahrten verteilt, weil der Arbeitsweg zweimal
anfällt, bekäme sie sonst zweimal ganz gegen sich gerechnet – Hinweg „kürzer“,
Rückweg „kürzer“, zusammen genau richtig. Dauer und Zonenzeiten laufen deshalb
über alle Aufzeichnungen des Tages zusammen.

Die Summe entsteht aber in einer Reihenfolge, und die steht daneben: **jede
Fahrt wird der Reihe nach bewertet**, die zweite auf dem Stand, den die erste
hinterlassen hat. Je Fahrt ein Laufstand gegen die Vorgabe des Tages
(„115 von 40 min Untergrenze – 75 min darüber“), die Überschreitung an der
Fahrt, die sie auslöst, und die Pulszonen genau dieser Fahrt – über beide
gemittelt verschwindet ein gehetzter Rückweg hinter einem ruhigen Hinweg.
Streckenzahlen, Wetter und Karte stehen ebenso je Fahrt: über zwei Fahrten
summiert entstünde eine Strecke, die niemand gefahren ist, und ein Windanteil,
in dem Hin- und Rückweg sich gegenseitig aufheben.

Am Tag bleibt, was in Minuten und nicht in Anteilen zählt: die harte Zeit eines
Intervalltages und die Z3-Blöcke des Samstags. Sie auf zwei Fahrten zu
verteilen hieße, dieselbe Vorgabe zweimal ganz zu verlangen.

Mit Leistungsmesser wird die Fahrt vorher **zerlegt**, statt jede Sekunde über
Z2 gegen sie zu zählen: die lange Ausfahrt in Einfahren, Blöcke, Blockpausen,
Z2-Anteil und Ausrollen (`src/domain/abschnitte.js`), der Intervalltag in seine
Wiederholungen (`src/domain/wiederholungen.js`). Ein Block wird nur gegen sein
eigenes Zielband bewertet und nie als Z3-Überschreitung; eine Wiederholung
gegen ihr Zielband und das Pulskriterium der letzten 60 s. Eine Zahl über die
ganze Fahrt kann nicht unterscheiden, ob Zeit über Z2 gewollt war.

Die Spur wird in Abschnitte von rund 150 m geschnitten und jeder Abschnitt
einzeln bewertet: Gegenwindanteil aus Fahrtrichtung gegen die Windrichtung
**der jeweiligen Stunde**, Steigung aus dem Höhenstream, Untergrund aus
OpenStreetMap. Auf der Karte trägt jeder Abschnitt die Farbe seiner stärksten
Bremse – bergauf, Gegenwind, unbefestigt – oder grün, wenn nichts davon zutraf.
Treffen Steigung und Wind zusammen, entscheidet eine grobe Wattschätzung,
welche der beiden die Farbe bekommt; unbefestigt kommt zusätzlich als
Punktlinie darüber, damit Schotter nicht verdeckt wird.

Doppelt gefahrene Strecken – beim Intervalltraining die Regel – teilen die Linie
längs: jede Richtung bekommt eine Hälfte, nach rechts der eigenen Fahrtrichtung,
und rechts ist beim Zurückfahren die andere Straßenseite. Zusammen sind die
Hälften so breit wie eine einfache Linie und liegen auf demselben weißen Rand –
es sieht also aus wie **eine** Linie in zwei Farben und bleibt dort, wo die
Straße ist. Wie oft die Strecke gefahren wurde, ändert daran nichts; ein Versatz
je Durchfahrt addierte sich zu einem Fächer aus einem Dutzend Linien. Die
Fahrtrichtung steht als weißer Winkel in der Linie – auf der ganzen Strecke,
nicht nur auf doppelt gefahrenen Stücken –, ausgedünnt auf einen je Richtung und
Bildschirmabstand. Der Versatz rechnet in Bildschirmpunkten und
wird nach jedem Zoomen neu gelegt – ein Meter ist in der Gesamtübersicht weniger
als ein Pixel.

Oben in der Kopfkarte steht das Fazit des Tages: passt die Einheit zum Plan,
erklären die Bedingungen eine Abweichung, und was wäre nächstes Mal anders zu
machen – die Frage nach einer Fahrt ist zuerst „war das gut so?“. Ein Tag
deutlich über der Vorgabe ist dort kein grünes Fazit mehr, auch wo länger kein
Planverstoß ist: die Grundlage kommt aus der Wochensumme, nicht aus einzelnen
langen Tagen.

Geladen wird in zwei Stufen: erst Aufzeichnung, Wetter und Wellness – die
antworten in Millisekunden, die Karte steht also sofort. Der Untergrund kommt
nach, weil Overpass für eine lange Runde zwischen 9 und 20 s braucht, und wird
je Fahrt gespeichert; beim zweiten Ansehen fällt die Abfrage weg. Jeder Abruf
hat eine Zeitgrenze (intervals.icu 15 s, Open-Meteo 10 s, Overpass 25 s).
Fällt einer aus, zeigt die App die Auswertung ohne diesen Teil und sagt es
kurz in einer Snackbar – statt zu warten oder eine Fehlerseite zu zeigen.

Der Planbeginn (Plan 1) steht standardmäßig auf dem **15.08.2026**, dem Samstag, an dem
Woche 1 begonnen hat. Plan 2 beginnt fest am Montag, 07.12.2026; sein Beginn
steht in `plan.json` und hängt nicht an dieser Einstellung. Liegt er auf einem anderen Wochentag, warnt die App: die
Trainingswoche beginnt samstags, und ein verschobener Start zieht jeden Samstag
in die Vorwoche – die lange Ausfahrt bekäme dann durchgehend die falsche Dauer.
