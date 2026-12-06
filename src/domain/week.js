/* Kalender, Wochen und Phasen.

   Bewusst ohne Date.now(): jede Funktion bekommt den Zeitpunkt uebergeben.
   Sonst laesst sich der Plan nicht ueber 16 Wochen durchtesten, ohne die
   Systemuhr zu stellen.

   Der zweite Abschnitt unten traegt das Kalenderraster der Plan-Ansicht. Er
   rechnet nur mit Tagen und Monaten und weiss nichts vom Trainingsinhalt -
   deshalb steht er hier und nicht in day.js. Gerechnet wird durchgehend auf
   lokalen Mitternachtsdaten und ueber Date.setDate(), weil das die
   Sommerzeitumstellung mitnimmt; eine Addition von 86400000 ms tut das nicht
   und verschiebt zweimal im Jahr einen ganzen Tag. */

export const WEEKDAY_NAMES = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
export const WEEKDAY_SHORT = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const MONTH_NAMES = ['Januar','Februar','März','April','Mai','Juni','Juli','August',
                            'September','Oktober','November','Dezember'];

/* Lokaler Kalendertag als YYYY-MM-DD. toISOString() waere falsch: es rechnet
   nach UTC um und liefert oestlich von Greenwich den Vortag. */
export function isoDayLocal(d){
  const x = toMidnight(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return x.getFullYear() + '-' + m + '-' + day;
}

export function toMidnight(d){
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function weekNumberFor(date, startDate){
  const diffDays = Math.floor((toMidnight(date) - toMidnight(startDate)) / 86400000);
  return Math.floor(diffDays / 7) + 1;
}

/* Nach der letzten Planwoche bleiben die Werte der letzten stehen. Der
   Winterblock bekommt keine eigene Progression - er haengt an Fragen, die der
   Plan offen laesst (Rolle? Zieltermin?). Die Anzeige sagt das ausdruecklich. */
export function weekIndex(plan, week){
  return Math.min(Math.max(week, 1), plan.weekCount) - 1;
}

/* Die Woche, nach der sich eine Wochennummer richtet.

   In Plan 2 sind nur die Wochen des laufenden Blocks ausgearbeitet; die
   folgenden Bloecke stehen als Rahmen da und werden jeweils vor Blockbeginn
   geschrieben. Bis dahin zeigt die App fuer eine spaetere Woche die Form
   einer ausgearbeiteten: einer Belastungs-, Erholungs- oder Testwoche, je
   nachdem, was die Woche laut Liste ist. Welche das sind, steht in der Datei
   unter fortschreibung - und der Hinweis dazu steht auf jeder solchen Woche. */
export function planWoche(plan, week){
  if(plan.format === 2 && week > plan.weekCount){
    const f = plan.fortschreibung || {};
    const vorlage = plan.testWeekList.indexOf(week) >= 0 ? f.test
      : isRecoveryWeek(plan, week) ? f.erholung : f.belastung;
    return plan.weeks[Math.min(Math.max(vorlage || plan.weekCount, 1), plan.weekCount) - 1];
  }
  return plan.weeks[weekIndex(plan, week)];
}

function planWeek(plan, week){
  return planWoche(plan, week);
}

/* ---- Welcher Plan an einem Tag gilt ----

   Plan 1 laeuft bis zum 04.12.2026, Plan 2 ab dem Uebergangswochenende
   05./06.12. und mit Woche 1 ab Montag, 07.12.2026. Das Modell aus plan.js
   kennt beide (folge / vorgaenger), gefragt wird hier mit einem Tag.

   start1 ist der Planbeginn von Plan 1 - die Einstellung "Planbeginn". Der
   Beginn von Plan 2 steht fest in der Datei: er ist ein Montag, und genau
   darauf haengt die neue Wochenzaehlung. Aufrufer reichen deshalb immer den
   Planbeginn aus den Einstellungen herein, und die Funktionen hier
   entscheiden, welcher Beginn fuer welchen Plan gilt. */
export function erstePlan(plan){
  return plan && plan.vorgaenger ? plan.vorgaenger : plan;
}

export function planAm(plan, date, start1){
  const p1 = erstePlan(plan);
  const p2 = p1 && p1.folge;
  if(p2 && date && toMidnight(date) >= p2.gueltigAb) return { plan: p2, start: p2.start };
  return { plan: p1, start: start1 };
}

export function startFuer(plan, start1){
  return plan && plan.format === 2 ? plan.start : start1;
}

/* Die Wochennummer eines Tages in dem Plan, der an ihm gilt - mindestens 1,
   wie die Wochenrechnung der Oberflaeche immer schon. */
export function wocheAm(plan, date, start1){
  const a = planAm(plan, date, start1);
  if(!a.start) return 1;
  return Math.max(weekNumberFor(date, a.start), 1);
}

/* Alle Plaene der Folge, aeltester zuerst. */
export function planKette(plan){
  const p1 = erstePlan(plan);
  return p1 ? (p1.folge ? [p1, p1.folge] : [p1]) : [];
}

/* Erholungswochen stehen einzeln in plan.json.

   Bis Fassung 2 rechnete diese Funktion week % recoveryEveryNthWeek === 0. Der
   3:1-Rhythmus war im Trainingsplan selbst als Risiko benannt, mit der
   Begruendung, die Formel halte die App-Logik einfach - kein Trainingsargument.
   Fassung 3 faehrt ab Woche 5 im 2:1-Rhythmus, und der laesst sich mit keinem
   Modulo schreiben, weil die erste Erholungswoche noch aus dem 3:1-Teil stammt.

   Ein Nebeneffekt der Liste ist gewollt: nach der letzten Planwoche gibt es
   keine Erholungswochen mehr. Die Formel haette dort weitergezaehlt und im
   Winterblock beliebige Wochen als Erholung ausgewiesen. */
export function isRecoveryWeek(plan, week){
  return plan.recoveryWeeks.indexOf(week) >= 0;
}

export function isWinterBlock(plan, week){
  return week > plan.weekCount;
}

export function phaseOf(plan, week){
  if(plan.format === 2) return blockFuerWoche(plan, week).nr;
  return isWinterBlock(plan, week) ? plan.winterBlock.phase : planWeek(plan, week).phase;
}

/* Der Block einer Woche in Plan 2, aus der Blocktabelle - auch fuer Wochen,
   die noch nicht ausgearbeitet sind. */
export function blockFuerWoche(plan, week){
  const b = (plan.bloecke || []).find(x => week >= x.von && week <= x.bis);
  return b || plan.bloecke[plan.bloecke.length - 1];
}

export function phaseName(plan, week){
  return plan.phaseNames[String(phaseOf(plan, week))] || '';
}

/* Was an einem Wochentag dieser Woche steht - unter seinem Kuerzel: di, mi,
   do, sa, so. Montag und Freitag fehlen, weil an ihnen nichts von der Woche
   abhaengt.

   Im Winterblock greift dessen eigener Abschnitt, sonst rechnete die App mit
   der rohen Wochennummer weiter - was in der Einzeldatei-Fassung ein stiller
   Fehler war. Ein Tag, den der Winterblock nennt, ersetzt den der letzten
   Planwoche vollstaendig; einen, den er nicht nennt, erbt er von ihr.

   Bis Fassung 2 gab es dafuer zwei benannte Zugriffe - thursdayData und
   saturdayBlockData -, weil nur diese beiden Tage im Winterblock ueberhaupt
   eine Entsprechung hatten. Alle uebrigen las day.js roh aus plan.weeks[i],
   an der Winterlogik vorbei. */
export function tagDaten(plan, week, tag){
  if(plan.format === 2){
    const tage = planWeek(plan, week).tage[tag] || [];
    /* Eine fortgeschriebene Woche (noch nicht ausgearbeitet) traegt die
       Krafteinheiten ihrer Vorlage - in Block 3 und 4 laufen die Beine aber
       nur einmal pro Woche als Erhaltung (Trainingsplan 2, Fassung 2). Der
       Block nennt dafuer unter kraftErsatz, welches Programm wodurch ersetzt
       wird; null heisst: entfaellt. Eine ausgearbeitete Woche sagt selbst,
       was sie will, und bleibt unberuehrt. */
    if(week <= plan.weekCount) return tage;
    const block = blockFuerWoche(plan, week);
    const ersatz = block.kraftErsatz || null;
    /* Ebenso die lange Fahrt: ab Block 2 traegt sie Tempobloecke im letzten
       Drittel (Fassung 4), die Vorlage aus Block 1 ist aber reines Z2. Der
       Block nennt unter langErsatz Hinweis und Bloecke seiner Startdosis -
       nur in Belastungswochen; Erholungs- und Testwochen bleiben ohne. */
    const lang = block.langErsatz && !isRecoveryWeek(plan, week) &&
                 plan.testWeekList.indexOf(week) < 0 ? block.langErsatz : null;
    if(!ersatz && !lang) return tage;
    return tage.flatMap(u => {
      if(lang && u.kind === 'lang'){
        return [{ ...u, note: lang.note || u.note, bloecke: lang.bloecke || u.bloecke }];
      }
      if(!ersatz || u.kind !== 'kraft' || !(u.programm in ersatz)) return [u];
      const neu = ersatz[u.programm];
      return neu ? [{ ...u, programm: neu, title: null }] : [];
    });
  }
  const winter = isWinterBlock(plan, week) ? plan.winterBlock.tage : null;
  return (winter && winter[tag]) || planWeek(plan, week).tage[tag];
}

export function thursdayData(plan, week){
  if(plan.format === 2){
    /* Plan 2 hat zwei Qualitaetstage und keinen Donnerstag im Sinn von
       Plan 1. Gefragt wird hier nur noch nach dem Test - als Objekt in der
       Form, die test.js und die Wochenansicht von Plan 1 kennen. */
    return plan.testWeekList.indexOf(week) >= 0 ? { kind: 'test' } : { kind: 'plan2' };
  }
  return tagDaten(plan, week, 'do');
}

export function saturdayBlockData(plan, week){
  if(isRecoveryWeek(plan, week)) return null;
  /* In Plan 2 liegen Bloecke der langen Fahrt (ab Block 3: Z3 im letzten
     Drittel) an der Sonntagseinheit selbst. */
  if(plan.format === 2){
    const lang = tagDaten(plan, week, 'so').find(e => e.kind === 'lang');
    return (lang && lang.bloecke) || null;
  }
  return tagDaten(plan, week, 'sa').bloecke || null;
}

export function isTestWeek(plan, week){
  return thursdayData(plan, week).kind === 'test';
}

/* Abgeleitet statt als zweite Liste gefuehrt - sonst laufen die beiden
   auseinander, sobald jemand eine Testwoche verschiebt. */
export function testWeeks(plan){
  if(plan.format === 2) return plan.testWeekList.slice();
  const out = [];
  for(let w = 1; w <= plan.weekCount; w++) if(isTestWeek(plan, w)) out.push(w);
  return out;
}

/* Der Donnerstag der Trainingswoche: der erste Donnerstag ab Wochenbeginn.
   In Plan 1 beginnt die Woche am Samstag, in Plan 2 am Montag - beide Male
   ist es der Donnerstag, der in die Woche faellt.

   testDateFor ist derselbe Kalender unter dem Namen, unter dem ihn der Test
   sucht: der Testtermin ist der Donnerstag seiner Woche und kein zweites
   Datum daneben. Seit der Anlauf auch die Donnerstage ausserhalb der
   Testwochen betrifft, wird derselbe Tag auch ohne Test gebraucht. */
export function thursdayDateFor(plan, week, startDate){
  const d = toMidnight(startFuer(plan, startDate));
  d.setDate(d.getDate() + (week - 1) * 7);
  while(d.getDay() !== 4) d.setDate(d.getDate() + 1);
  return d;
}

export const testDateFor = thursdayDateFor;

/* ---- Kalenderraster ---- */

export function addDays(date, n){
  const x = toMidnight(date);
  x.setDate(x.getDate() + n);
  return x;
}

/* Abstand in ganzen Kalendertagen. Gerundet, nicht abgeschnitten: an den
   Umstellungswochenenden liegen zwischen zwei Mitternachten 23 oder 25
   Stunden, und ein Math.floor haette daraus 0 statt 1 Tag gemacht. */
export function dayOffset(date, from){
  return Math.round((toMidnight(date) - toMidnight(from)) / 86400000);
}

export function dayFromIso(iso){
  const [j, m, t] = String(iso).split('-').map(Number);
  return new Date(j, m - 1, t);
}

/* ---- Rechnen auf dem ISO-String ----

   Die Eintraege aus intervals.icu und aus dem eigenen Protokoll tragen ihren
   Tag als "2026-08-15". Daraus jedes Mal ein Date zu bauen, nur um zwei Tage
   voneinander abzuziehen, geht ueber die Zeitzone und die Sommerzeit - und
   genau dort entstehen die Fehler um einen Tag. Die Tagesnummer rechnet in
   UTC und ist damit von beidem unabhaengig.

   Stand dreimal da: als tagNummer in analysis.js, als tagNr in verlauf.js -
   zeichengleiche Rumpfe unter verschiedenen Namen - und ein drittes Mal als
   lokale Hilfsfunktion im Test. Hier ist die Stelle dafuer: der Kalender. */

export function tagNr(iso){
  const t = String(iso || '').slice(0, 10).split('-').map(Number);
  if(t.length !== 3 || t.some(v => !Number.isFinite(v))) return null;
  return Math.round(Date.UTC(t[0], t[1] - 1, t[2]) / 86400000);
}

export function tagPlus(iso, delta){
  const n = tagNr(iso);
  if(n === null) return null;
  return new Date((n + delta) * 86400000).toISOString().slice(0, 10);
}

/* "15.08." - fuer die Achsenbeschriftung, wo das Jahr keinen Platz hat und
   auch nichts entscheidet. */
export function kurzTag(iso){
  const s = String(iso || '').slice(0, 10);
  return s.length === 10 ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' : s;
}

/* ---- Datum als Text ----

   Drei Formen, und bis hierher stand jede mehrfach in der Oberflaeche:
   "15.8.2026" an neun Stellen, "Samstag, 15.8.2026" an vier, "15.08." an
   drei - jedes Mal toLocaleDateString('de-DE') von Hand, teils mit den
   Optionen daneben. Hier ist die Stelle dafuer, wie schon fuer kurzTag und
   monthLabel: der Kalender.

     datumText    15.8.2026            Wo das Datum allein steht.
     tagUndDatum  Samstag, 15.8.2026   Wo der Wochentag mitentscheidet - im
                                       Tagesueberblick und in der Analyse.
     tagUndMonat  15.08.               Wo das Jahr keinen Platz hat und auch
                                       nichts entscheidet: Wochenspanne,
                                       Tageskarte, Testtermin.

   Das Jahr ist in den ersten beiden bewusst nicht auf vier Stellen gepolstert
   und der Tag nicht auf zwei: das ist die deutsche Schreibweise, die der
   Browser liefert, und sie stand vorher schon ueberall so. */
export function datumText(d){
  return d.toLocaleDateString('de-DE');
}

export function tagUndDatum(d){
  return WEEKDAY_NAMES[d.getDay()] + ', ' + datumText(d);
}

export function tagUndMonat(d){
  return d.toLocaleDateString('de-DE', { day:'2-digit', month:'2-digit' });
}

/* Der erste Tag der Trainingswoche, in der ein Datum liegt.

   Abgeleitet aus dem Startdatum statt auf Samstag festgenagelt. Beide Wege
   liefern beim ausgelieferten Plan dasselbe, aber nur dieser bleibt mit
   weekNumberFor in einer Linie, wenn jemand den Beginn auf einen anderen
   Wochentag legt - sonst zeigte die Wochenansicht sieben Tage an, die zu zwei
   verschiedenen Wochennummern gehoeren. */
export function trainingWeekStart(date, startDate){
  return addDays(startDate, Math.floor(dayOffset(date, startDate) / 7) * 7);
}

export function trainingWeekDays(date, startDate){
  const a = trainingWeekStart(date, startDate);
  const out = [];
  for(let i = 0; i < 7; i++) out.push(addDays(a, i));
  return out;
}

/* Der erste Tag einer Wochennummer - die Umkehrung von weekNumberFor.

   Gebraucht, wo eine Regel an einer Wochennummer haengt und die Anzeige sagen
   soll, ab wann sie greift. "Ab Woche 5" beantwortet die Frage "wann denn?"
   nicht, solange man dafuer nachzaehlen muss. */
export function weekStartFor(week, startDate){
  return addDays(toMidnight(startDate), (week - 1) * 7);
}

export function startOfMonth(date){
  const x = toMidnight(date);
  x.setDate(1);
  return x;
}

/* Immer vom Monatsersten aus rechnen. setMonth() auf einem 31. liefert sonst
   fuer kurze Monate den Folgemonat - aus dem 31. Januar wird der 3. Maerz. */
export function addMonths(date, n){
  const x = startOfMonth(date);
  x.setMonth(x.getMonth() + n);
  return x;
}

export function monthLabel(date){
  return MONTH_NAMES[date.getMonth()] + ' ' + date.getFullYear();
}

/* Das Monatsraster: volle Wochen vom Wochenbeginn vor dem Monatsersten bis zum
   Wochenende nach dem Monatsletzten, damit das Gitter rechteckig bleibt.
   firstDay ist der getDay()-Wert der ersten Spalte. Die Zahl der Zeilen wird
   gerechnet und nicht auf sechs gesetzt: ein Februar, der an einem Montag
   beginnt, braucht vier - eine leere Zeile waere sichtbar. */
export function monthGrid(date, firstDay){
  const erster = startOfMonth(date);
  const vor = (((erster.getDay() - firstDay) % 7) + 7) % 7;
  const tage = dayOffset(addMonths(erster, 1), erster);
  const zellen = Math.ceil((vor + tage) / 7) * 7;
  const out = [];
  for(let i = 0; i < zellen; i++) out.push(addDays(erster, i - vor));
  return out;
}

/* Die Kopfzeile des Monatsrasters in derselben Spaltenfolge wie monthGrid. */
export function weekdayColumns(firstDay){
  const out = [];
  for(let i = 0; i < 7; i++) out.push(WEEKDAY_SHORT[(firstDay + i) % 7]);
  return out;
}
