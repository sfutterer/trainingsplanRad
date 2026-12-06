/* Pruefung von plan.json.

   Uebernommen aus der Einzeldatei-Fassung, in der Sache unveraendert: die
   Meldungen nennen das beanstandete Feld im Klartext. Wer den Plan bearbeitet,
   soll die Stelle finden, ohne den Code zu lesen.

   Beweglichkeit und Koordination werden mit demselben Helfer geprueft wie der
   Kraftteil, obwohl sie inhaltlich neben dem Radplan stehen: die Uebungen haben
   dieselbe Gestalt (Schluessel, Name, Bild, Schritte, Ziel), und eine zweite
   Pruefroutine daneben wuerde bei jeder Aenderung auseinanderlaufen.

   Rein: kein DOM, kein fetch. Das Laden steht in data/planSource.js. */

import { schritteAusrollen, folgeplanJson } from './plan.js';

export const PLAN_SCHEMA_VERSION = 3;

const PV_ZONE_KEYS = ['unter','z1','z2','z3','z4','z5'];

function pvNum(err, wert, feld, opt){
  opt = opt || {};
  if(typeof wert !== 'number' || !isFinite(wert)){
    err.push(feld + ' fehlt oder ist keine Zahl.');
    return false;
  }
  if(opt.min != null && wert < opt.min){
    err.push(feld + ' ist ' + wert + ', erlaubt ist mindestens ' + opt.min + '.');
    return false;
  }
  if(opt.int && Math.round(wert) !== wert){
    err.push(feld + ' muss eine ganze Zahl sein, ist aber ' + wert + '.');
    return false;
  }
  return true;
}

function pvStr(err, wert, feld){
  if(typeof wert !== 'string' || !wert.trim()){
    err.push(feld + ' fehlt oder ist kein Text.');
    return false;
  }
  return true;
}

function pvArr(err, wert, feld, minLen){
  minLen = minLen || 1;
  if(!Array.isArray(wert) || wert.length < minLen){
    err.push(feld + ' fehlt oder enthält weniger als ' + minLen + ' Einträge.');
    return false;
  }
  return true;
}

function pvObj(err, wert, feld){
  if(!wert || typeof wert !== 'object' || Array.isArray(wert)){
    err.push(feld + ' fehlt oder ist kein Objekt.');
    return false;
  }
  return true;
}

/* Pulsbaender muessen lueckenlos aufsteigen: die Obergrenze der einen Zone ist die
   Untergrenze der naechsten. Sonst faellt ein Messwert in kein Band und
   verschwindet stillschweigend aus der Zonenauswertung. */
function pvBands(err, bands, feld, minKey, maxKey){
  if(!pvArr(err, bands, feld, 2)) return;
  let prev = 0;
  bands.forEach((b, i) => {
    const f = feld + '[' + i + ']';
    if(!pvObj(err, b, f)) return;
    pvStr(err, b.key, f + '.key');
    pvStr(err, b.label, f + '.label');
    const lo = b[minKey], hi = b[maxKey];
    if(!pvNum(err, lo, f + '.' + minKey, {min:0})) return;
    const offen = hi === null;
    if(!offen && !pvNum(err, hi, f + '.' + maxKey, {min:0})) return;
    if(!offen && !(hi > lo)){
      err.push(f + '.' + maxKey + ' (' + hi + ') muss größer sein als ' + minKey + ' (' + lo + ').');
    }
    if(offen && i !== bands.length - 1){
      err.push(f + '.' + maxKey + ' darf nur in der obersten Zone offen (null) sein.');
    }
    if(lo !== prev){
      err.push(f + '.' + minKey + ' ist ' + lo + ', muss aber lückenlos an die Zone darunter anschließen (' + prev + ').');
    }
    prev = offen ? lo : hi;
  });
  const letzte = bands[bands.length - 1];
  if(letzte && letzte[maxKey] !== null){
    err.push(feld + ': die oberste Zone muss nach oben offen sein (' + maxKey + ': null).');
  }
  const da = bands.map(b => b && b.key);
  PV_ZONE_KEYS.forEach(k => {
    if(da.indexOf(k) < 0) err.push(feld + ': die Zone "' + k + '" fehlt.');
  });
}

function pvThursday(err, t, feld, zonen){
  if(!pvObj(err, t, feld)) return;
  pvStr(err, t.title, feld + '.title');
  if(zonen.indexOf(t.zone) < 0){
    err.push(feld + '.zone ist "' + t.zone + '" – erlaubt sind ' + zonen.join(', ') + '.');
  }
  if(t.kind === 'intervals'){
    pvNum(err, t.reps, feld + '.reps', {min:1, int:true});
    pvNum(err, t.workMinutes, feld + '.workMinutes', {min:0});
    pvNum(err, t.restMinutes, feld + '.restMinutes', {min:0});
    if(t.power != null && typeof t.power !== 'string'){
      err.push(feld + '.power muss ein Text oder null sein.');
    }
    pvZielwatt(err, t.zielwatt, feld + '.zielwatt');
  } else if(t.kind === 'z2' || t.kind === 'test'){
    pvNum(err, t.minutes, feld + '.minutes', {min:0});
  } else if(t.kind === 'steps'){
    pvSteps(err, t.steps, feld + '.steps', zonen);
    if(Array.isArray(t.steps) && !t.steps.some(s => s && s.type === 'work')){
      err.push(feld + '.steps enthält keinen Schritt vom Typ "work" – dann ist es kein ' +
               'Ablauf, sondern eine Fahrt, und die steht als kind "z2" da.');
    }
    if(t.steering != null) pvStr(err, t.steering, feld + '.steering');
    if(t.note != null) pvStr(err, t.note, feld + '.note');
    if(t.art != null) pvArt(err, t.art, feld + '.art');
    /* Die Dauer wird aus den Schritten gerechnet. Stuende sie daneben, waeren
       es zwei Zahlen fuer dieselbe Sache, und die Wochensumme haenge an der
       gepflegten statt an der gefahrenen. */
    if(t.minutes != null){
      err.push(feld + '.minutes steht bei kind "steps" nicht – die Dauer ergibt sich aus den Schritten.');
    }
  } else {
    err.push(feld + '.kind ist "' + t.kind +
             '" – erlaubt sind "intervals", "z2", "steps" und "test".');
  }
  if(t.variante != null) pvVariante(err, t.variante, feld + '.variante', zonen);
}

/* Die Einheitsart, unter der ein Tag in Plan und Analyse steht.

   Sie stand bis Fassung 4 fest im Code: eine Schrittfolge war immer ein
   Intervalltag. Der Donnerstag der Wochen 11 und 12 ist aber eine
   Grundlagenfahrt mit einem eingebetteten Reiz - 9 von 70 Minuten -, und ein
   rotes Intervallzeichen im Monatsraster behauptet dort einen Qualitaetstag,
   den der Trainingsplan gerade nicht vorsieht.

   Die Liste steht hier und nicht in der Anzeige: welche Arten es gibt, ist
   eine Aussage ueber den Plan. Wie sie aussehen, entscheidet
   ui/components/Einheitssymbol.jsx. */
const PV_ARTEN = ['z2', 'lang', 'intervalle', 'test'];

function pvArt(err, art, feld){
  if(PV_ARTEN.indexOf(art) < 0){
    err.push(feld + ' ist "' + art + '" – erlaubt sind ' +
             PV_ARTEN.map(a => '"' + a + '"').join(', ') + '.');
  }
}

/* Die zweite zulaessige Form eines Tages.

   Optional - die meisten Tage haben nur eine. Wo sie steht, muss sie
   vollstaendig sein: eine Variante ohne Schrittfolge waere eine Frage ohne
   Antwort, und eine ohne Kennung liesse sich nicht speichern. Die Kennung darf
   nicht "regel" heissen, denn unter diesem Wort merkt sich die App die
   ausdrueckliche Abwahl. */
function pvVariante(err, v, feld, zonen){
  if(!pvObj(err, v, feld)) return;
  pvStr(err, v.id, feld + '.id');
  if(v.id === 'regel') err.push(feld + '.id darf nicht "regel" heissen – das Wort steht für die Abwahl.');
  pvStr(err, v.title, feld + '.title');
  pvStr(err, v.frage, feld + '.frage');
  if(v.ergebnis != null) pvStr(err, v.ergebnis, feld + '.ergebnis');
  if(v.steering != null) pvStr(err, v.steering, feld + '.steering');
  if(v.note != null) pvStr(err, v.note, feld + '.note');
  pvSteps(err, v.steps, feld + '.steps', zonen);
}

/* Eine Schrittfolge fuer den Timer: Schwellentest, Anlaufeinheiten und seit
   Fassung 5 jeder Tag, dessen Regelfall in der Datei als Folge steht.
   "z12" ist der Einfahrbereich Z1-Z2 und deshalb zusaetzlich erlaubt.

   "ride" kam mit dem Erhaltungsreiz der Phase 3 dazu: die Z2-Abschnitte vor
   und nach den 3 x 3 min sind weder Einfahren noch Belastung noch Pause. Als
   "warm" haetten sie in der Mitte der Einheit "Einfahren" angesagt, als
   "cool" davor "Alle Intervalle geschafft" - beides sind Saetze ueber die
   Stelle im Ablauf, und die stimmte nicht mehr. */
const PV_STEP_TYPES = ['warm', 'ride', 'work', 'rest', 'cool'];

function pvSteps(err, steps, feld, zonen){
  if(!pvArr(err, steps, feld, 1)) return;
  steps.forEach((s, i) => {
    const f = feld + '[' + i + ']';
    if(!pvObj(err, s, f)) return;
    if(PV_STEP_TYPES.indexOf(s.type) < 0){
      err.push(f + '.type ist "' + s.type + '" – erlaubt sind ' +
               PV_STEP_TYPES.map(t => '"' + t + '"').join(', ') + '.');
    }
    pvStr(err, s.label, f + '.label');
    pvStr(err, s.short, f + '.short');
    /* Was die Stimme beim Beginn des Schritts sagt. Ohne Angabe gilt der Satz
       der Schrittart. Die Ansage stand bis Fassung 4 ausschliesslich im Code,
       also entschied der Typ eines Schritts ueber seinen Wortlaut - eine
       Folge, die die Datei frei zusammensetzen darf, kann so nicht auch
       bestimmen, was zu ihr gesagt wird. */
    if(s.say != null) pvStr(err, s.say, f + '.say');
    /* effort ersetzt in der Anzeige das Pulsband. Wo die Anstrengung die
       Steuergroesse ist, waere ein bpm-Bereich als Vorgabe falsch - beim
       Schwellentest sogar zirkulaer, denn er erzeugt die LTHR erst. */
    if(s.effort != null) pvStr(err, s.effort, f + '.effort');
    /* Und wo die Steuergroesse eine Wattzahl ist, steht sie als Band da -
       dasselbe Feld wie am Tag und an den Samstagsbloecken. */
    pvZielwatt(err, s.zielwatt, f + '.zielwatt');
    const hatMin = typeof s.minutes === 'number';
    const hatSek = typeof s.seconds === 'number';
    if(hatMin === hatSek){
      err.push(f + ' braucht genau eine Dauerangabe: entweder "minutes" oder "seconds".');
    } else if(hatMin){
      pvNum(err, s.minutes, f + '.minutes', {min:0});
    } else {
      pvNum(err, s.seconds, f + '.seconds', {min:0, int:true});
    }
    if(zonen.indexOf(s.zone) < 0 && s.zone !== 'z12'){
      err.push(f + '.zone ist "' + s.zone + '" – erlaubt sind ' + zonen.join(', ') + ' und z12.');
    }
  });
}

/* Die Einheit, die ein Anlaufschritt an die Stelle des geplanten Tages setzt.

   Optional: viele Anlauftage stehen ohnehin schon so im Plan, dort genuegt der
   Hinweis. Wo sie steht, muss sie vollstaendig sein - eine halbe Einheit
   verlangt vom Nutzer, sich den Rest aus dem Fliesstext zusammenzusuchen, und
   genau das soll sie abloesen. */
function pvSession(err, sess, feld, zonen){
  if(sess === null || sess === undefined) return;
  if(!pvObj(err, sess, feld)) return;
  pvStr(err, sess.title, feld + '.title');
  if(sess.note != null) pvStr(err, sess.note, feld + '.note');
  if(sess.steering != null) pvStr(err, sess.steering, feld + '.steering');

  if(sess.kind === 'steps'){
    pvSteps(err, sess.steps, feld + '.steps', zonen);
    if(Array.isArray(sess.steps) && !sess.steps.some(s => s && s.type === 'work')){
      err.push(feld + '.steps enthält keinen Schritt vom Typ "work" – dann gibt es nichts zu treffen.');
    }
  } else if(sess.kind === 'ride'){
    /* minutes darf fehlen: dann bleibt die Dauer des geplanten Tages stehen
       und nur seine Ausfuehrung aendert sich. Ein Anlauf, der jede Testwoche
       auf dieselbe Zahl festnagelt, liefe gegen die wachsenden Wochenumfaenge. */
    if(sess.minutes != null) pvNum(err, sess.minutes, feld + '.minutes', {min:1});
    if(zonen.indexOf(sess.zone) < 0){
      err.push(feld + '.zone ist "' + sess.zone + '" – erlaubt sind ' + zonen.join(', ') + '.');
    }
  } else if(sess.kind === 'rest'){
    /* nichts weiter */
  } else if(sess.kind === 'core'){
    if(sess.rounds != null) pvNum(err, sess.rounds, feld + '.rounds', {min:1, int:true});
  } else {
    err.push(feld + '.kind ist "' + sess.kind + '" – erlaubt sind "steps", "ride", "rest" und "core".');
  }
}

function pvBlocks(err, b, feld){
  if(b === null || b === undefined) return;
  if(!pvObj(err, b, feld)) return;
  pvNum(err, b.reps, feld + '.reps', {min:1, int:true});
  pvNum(err, b.minutes, feld + '.minutes', {min:1});
  pvNum(err, b.restMinutes, feld + '.restMinutes', {min:0});
  pvZielwatt(err, b.zielwatt, feld + '.zielwatt');
}

/* Ein Zielband in Watt, direkt in der Datei statt als Prozentsatz.

   Optional, und wo es fehlt, rechnet die App den Prozentsatz gegen die
   Arbeits-FTP - das ist der Regelfall und bleibt es. Gebraucht wird das feste
   Band fuer alles, was sich als Prozentsatz der heutigen Arbeits-FTP nicht
   mehr richtig schreiben laesst; Fassung 11 des Trainingsplans brauchte es
   dreimal, die Begruendungen stehen unter documentation.zielwatt.

   herkunft ist Pflicht, wo das Band steht: eine Zahl, deren Grundlage niemand
   mehr rekonstruiert, ist dasselbe Problem wie ein Test ohne Bedingungen -
   Plan-Punkt 26. Der Prozentsatz laesst seine Grundlage mitrechnen, ein festes
   Band kann das nicht, also muss es sie mitschreiben.

   min gleich max heisst ein fester Wert und keine Spanne. */
function pvZielwatt(err, z, feld){
  if(z === null || z === undefined) return;
  if(!pvObj(err, z, feld)) return;
  const min = pvNum(err, z.min, feld + '.min', {min:1});
  const max = pvNum(err, z.max, feld + '.max', {min:1});
  if(min && max && z.max < z.min){
    err.push(feld + ': min ' + z.min + ' liegt über max ' + z.max + '.');
  }
  pvStr(err, z.herkunft, feld + '.herkunft');
}

/* Ein an einen Tag angehaengter kurzer Reiz - in Fassung 3 der Erhaltungsreiz
   am Mittwoch der Wochen 11 und 12. Bewusst ohne Zone: der Plan schreibt hier
   keine Zone vor, sondern eine Anstrengung ("zuegig"), und eine erfundene Zone
   waere eine Zahl, die niemand gemessen hat. */
function pvExtra(err, x, feld){
  if(x === null || x === undefined) return;
  if(!pvObj(err, x, feld)) return;
  pvStr(err, x.label, feld + '.label');
  pvNum(err, x.reps, feld + '.reps', {min:1, int:true});
  pvNum(err, x.workSeconds, feld + '.workSeconds', {min:1, int:true});
  pvNum(err, x.restSeconds, feld + '.restSeconds', {min:0, int:true});
  pvStr(err, x.effort, feld + '.effort');
  pvStr(err, x.restEffort, feld + '.restEffort');
  pvStr(err, x.note, feld + '.note');
}

/* Die Taktung des Rumpfzirkels in dieser Woche.

   Ein eigener Abschnitt und keine drei Zahlen zwischen den Tagen: sie
   gehoeren zusammen und zu keinem einzelnen Tag - der Zirkel laeuft am
   Mittwoch verkuerzt und am Sonntag voll, mit derselben Taktung. */
function pvZirkelWoche(err, z, feld){
  if(!pvObj(err, z, feld)) return;
  pvNum(err, z.workSeconds, feld + '.workSeconds', {min:0, int:true});
  pvNum(err, z.restSeconds, feld + '.restSeconds', {min:0, int:true});
  pvNum(err, z.rounds, feld + '.rounds', {min:1, int:true});
}

/* Die Tage einer Woche.

   Bis Fassung 2 stand der Wochentag im Feldnamen - tuesdayMinutes,
   wednesdayExtra, saturdayBlocks - und daneben der Donnerstag als
   vollwertiges Objekt. Ein Tag war damit entweder eine Zahl mit einem
   Wochentag davor oder ein Objekt, je nachdem, welchen man erwischte.

   Fassung 3 gibt jedem Tag ein Objekt unter seinem Kuerzel. Montag und
   Freitag fehlen: an ihnen haengt nichts von der Woche ab, der Montag ist
   frei und der Freitag steht in fridayOptional. Ein Kuerzel zu viel ist
   deshalb ein Fehler und kein stiller Zusatz - sonst schriebe jemand "mo"
   hin und wunderte sich, dass der Montag sich nicht ruehrt. */
const PV_TAGE = ['di', 'mi', 'do', 'sa', 'so'];

function pvTage(err, t, feld, zonen){
  if(!pvObj(err, t, feld)) return;

  for(const k of Object.keys(t)){
    if(PV_TAGE.indexOf(k) < 0){
      err.push(feld + '.' + k + ' kennt diese Fassung nicht – erlaubt sind ' +
               PV_TAGE.join(', ') + '. Montag und Freitag hängen an keiner Woche.');
    }
  }
  for(const k of PV_TAGE){
    if(!t[k]) err.push(feld + '.' + k + ' fehlt.');
  }
  if(PV_TAGE.some(k => !t[k])) return;

  /* Dienstag: Z2-Fahrt, ab Phase 3 abends der Beinblock. */
  pvNum(err, t.di.minutes, feld + '.di.minutes', {min:0, int:true});
  pvNum(err, t.di.legRounds, feld + '.di.legRounds', {min:0, int:true});

  /* Mittwoch: kurze Fahrt, daran ein Reiz. Der Reiz haengt an der Fahrt -
     ohne sie gibt es nichts, woran er haengen koennte. */
  pvNum(err, t.mi.minutes, feld + '.mi.minutes', {min:0, int:true});
  pvExtra(err, t.mi.extra, feld + '.mi.extra');
  if(t.mi.extra && !(t.mi.minutes > 0)){
    err.push(feld + '.mi.extra hängt an einer Mittwochsfahrt, aber mi.minutes ist 0.');
  }

  pvThursday(err, t.do, feld + '.do', zonen);

  /* Samstag: die lange Ausfahrt und die Z3-Bloecke darin. */
  pvNum(err, t.sa.minutes, feld + '.sa.minutes', {min:0, int:true});
  /* Hoehenmeter sind freiwillig: ein eigener Plan von vor dem 13.09.2026
     kennt sie nicht und soll deshalb nicht abgelehnt werden. Steht das Feld
     aber da, muss es ein Band sein, das unten nicht hoeher liegt als oben. */
  if(t.sa.hoehenmeter !== undefined && pvObj(err, t.sa.hoehenmeter, feld + '.sa.hoehenmeter')){
    const hm = t.sa.hoehenmeter;
    const von = pvNum(err, hm.von, feld + '.sa.hoehenmeter.von', {min:0, int:true});
    const bis = pvNum(err, hm.bis, feld + '.sa.hoehenmeter.bis', {min:0, int:true});
    if(von && bis && hm.von > hm.bis){
      err.push(feld + '.sa.hoehenmeter: von ' + hm.von + ' liegt über bis ' + hm.bis + '.');
    }
  }
  pvBlocks(err, t.sa.bloecke, feld + '.sa.bloecke');

  /* Sonntag: Zirkel und Beinblock, davor optional eine Fahrt. Der Beinblock
     heisst hier legRounds wie am Dienstag - in Fassung 2 hiess er am Sonntag
     legRounds und am Dienstag tuesdayLegRounds, zweimal dasselbe unter zwei
     Namen. */
  pvNum(err, t.so.optionalMinutes, feld + '.so.optionalMinutes', {min:0, int:true});
  pvNum(err, t.so.legRounds, feld + '.so.legRounds', {min:0, int:true});
}

/* Beweglichkeit und Koordination: gleiche Uebungsgestalt wie im Kraftteil, nur
   ohne Dosierung je Phase - die Dosierung steht als Text an der Uebung, weil
   diese Bloecke an keiner Trainingswoche haengen. Die Schluessel muessen trotzdem
   eindeutig sein, sonst ueberschreiben sich zwei Uebungen in jeder Liste, die
   nach key sucht. */
/* Eine Uebung zeigt seit dem 15.11.2026 ein Video ("video": Kennung eines
   YouTube-Videos) statt eines Bildes. Ein eigener Plan von davor traegt noch
   "image" und bleibt gueltig - eines von beiden muss dastehen. */
function pvMedium(err, ex, f){
  if(ex.video != null){
    if(typeof ex.video !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(ex.video)){
      err.push(f + '.video ist ' + JSON.stringify(ex.video) + ' – erwartet ist die elfstellige Kennung eines YouTube-Videos.');
    }
    return;
  }
  if(ex.image == null){
    err.push(f + ' braucht "video" (YouTube-Kennung) oder "image".');
    return;
  }
  pvStr(err, ex.image, f + '.image');
}

function pvBodyBlock(err, b, feld){
  if(!pvObj(err, b, feld)) return;
  pvStr(err, b.durationHint, feld + '.durationHint');
  pvStr(err, b.placement, feld + '.placement');
  pvStr(err, b.scope, feld + '.scope');
  const keys = [];
  if(!pvArr(err, b.exercises, feld + '.exercises', 1)) return;
  b.exercises.forEach((ex, i) => {
    const f = feld + '.exercises[' + i + ']';
    if(!pvObj(err, ex, f)) return;
    pvStr(err, ex.key, f + '.key');
    pvStr(err, ex.name, f + '.name');
    pvStr(err, ex.dosage, f + '.dosage');
    pvStr(err, ex.focus, f + '.focus');
    pvMedium(err, ex, f);
    pvStr(err, ex.goal, f + '.goal');
    if(pvArr(err, ex.steps, f + '.steps', 1)){
      ex.steps.forEach((s, k) => pvStr(err, s, f + '.steps[' + k + ']'));
    }
    if(keys.indexOf(ex.key) >= 0) err.push(f + '.key "' + ex.key + '" kommt doppelt vor.');
    keys.push(ex.key);
  });
}

/* Pflichttexte. Ein fehlender Textbaustein wuerde sonst als "undefined" in einer
   Tageskarte landen - unauffaellig genug, um lange uebersehen zu werden.

   Pflicht heisst: die App liest ihn. Am 04.09.2026 standen drei Schluessel in
   dieser Liste, die niemand las - erzwungene Pflege ohne Leser, das
   Schlechteste aus beiden Welten. Zwei davon sind jetzt angeschlossen
   (legWednesdayNote am Mittwochszirkel, cadencePyramid am Einfahren der
   Mittwochsfahrt), der dritte ist aus der Datei geflogen: mobilityScope sagte
   dasselbe wie mobilityFlow.scope und boneStimulus.placement zusammen.

   Wer hier einen Schluessel ergaenzt, muss ihn auch lesen. Der Test
   "jeder Pflichttext hat einen Leser" in test/domain.test.js haelt das fest. */
const PV_TEXT_KEYS = ['wellnessRule','mondayRest','tuesdayCommute','wednesdayMinimum',
  'wednesdayEasyDefault','wednesdayEasyPhase3','wednesdayNoRide','thursdayTest',
  'thursdayBaseDay','thursdayNoTimer','thursdayIntervalTail','saturdayRecovery','saturdayPureZ2',
  'sundayLegOrder','sundayRideFirst','legNoTimer','legTempo','legTempoPlain',
  'legPerSideNote','legAbortSigns',
  'legProgression','legWednesdayNote','legTuesdayNote','coreAbortRule','zoneNoteTransition',
  'zoneNoteCoggan','thresholdTestSummary','intervalRollingStart','intervalRecoveryWeek',
  'elevationShort','cadencePyramid','volumeCap','timerFesteFolge'];

export { PV_TEXT_KEYS };

/* Die Schluessel der obersten Ebene, die es geben darf.

   documentation steht mit in der Liste: die App liest den Block nicht, aber er
   gehoert in die Datei, und ohne diesen Eintrag waere er ein Verstoss. */
const PV_TOP_KEYS = [
  'schemaVersion', 'planName', 'documentation',
  'recoveryWeeks', 'weeklyVolumeCapPercent', 'phaseNames', 'weeks', 'winterBlock',
  'heartRateZones', 'powerZones', 'arbeits_ftp', 'cadenceTargets', 'speedEstimate',
  'saturdayRide', 'fridayOptional', 'intervalTimer', 'thresholdTest', 'testTaper',
  'coreCircuit', 'legBlock', 'mobilityFlow', 'coordination', 'boneStimulus', 'texts',
  'folgeplan'
];

export function planValidate(p){
  const err = [];
  if(!pvObj(err, p, 'plan.json')) return err;

  if(p.schemaVersion !== PLAN_SCHEMA_VERSION){
    err.push('schemaVersion ist ' + JSON.stringify(p.schemaVersion) +
             ', diese App liest Fassung ' + PLAN_SCHEMA_VERSION + '.');
    return err;
  }

  /* Ein Schluessel zu viel ist fast immer ein Tippfehler in einem, den es
     geben sollte. Vorher fiel er stillschweigend durch: "saturdayBlock" statt
     "saturdayBlocks" wurde verworfen, und die App rechnete mit dem
     Standardwert weiter - genau das, was der Grundsatz "lieber gar keine Zahl
     als eine falsche" ausschliessen soll.

     Gemeldet wird nur die oberste Ebene. Tiefer wuerde die Pruefung zu einem
     zweiten Schema neben diesem hier, und dort faengt die Pflichtfeldpruefung
     einen Tippfehler ohnehin: wer "minutes" falsch schreibt, dem fehlt
     "minutes". */
  for(const k of Object.keys(p)){
    if(PV_TOP_KEYS.indexOf(k) < 0){
      err.push('„' + k + '" kennt diese Fassung der App nicht – Tippfehler? ' +
               'Erlaubt sind: ' + PV_TOP_KEYS.join(', ') + '.');
    }
  }

  /* planName stand bis zum 04.09.2026 in der Liste der erlaubten Schluessel
     und wurde nicht geprueft - erlaubt, aber egal. Er steht jetzt unter
     "Aktiver Plan" in den Einstellungen und ist damit Pflicht: ein Plan ohne
     Namen liesse sich dort nicht von einem anderen unterscheiden. */
  pvStr(err, p.planName, 'planName');

  /* Bis Fassung 2 stand hier recoveryEveryNthWeek und die App rechnete
     week % n === 0. Der 2:1-Rhythmus ab Woche 5 laesst sich so nicht abbilden -
     die Erholungswochen stehen deshalb einzeln da. Aufsteigend und ohne
     Dopplung, sonst waere die Reihenfolge Zufall und eine Woche zweimal
     genannt. */
  if(pvArr(err, p.recoveryWeeks, 'recoveryWeeks', 1)){
    let vorige = 0;
    p.recoveryWeeks.forEach((w, i) => {
      const f = 'recoveryWeeks[' + i + ']';
      if(!pvNum(err, w, f, {min:1, int:true})) return;
      if(w <= vorige){
        err.push(f + ' ist ' + w + ' – die Erholungswochen müssen aufsteigen und dürfen sich nicht wiederholen.');
      }
      if(Array.isArray(p.weeks) && w > p.weeks.length){
        err.push(f + ' ist ' + w + ', der Plan hat aber nur ' + p.weeks.length + ' Wochen.');
      }
      vorige = w;
    });
  }
  pvNum(err, p.weeklyVolumeCapPercent, 'weeklyVolumeCapPercent', {min:0});
  pvObj(err, p.phaseNames, 'phaseNames');

  /* Zonen zuerst: die Wochen verweisen mit ihren Zonenschluesseln darauf. */
  if(pvObj(err, p.heartRateZones, 'heartRateZones')){
    pvNum(err, p.heartRateZones.cogganFromWeek, 'heartRateZones.cogganFromWeek', {min:1, int:true});
    pvBands(err, p.heartRateZones.transitionBands, 'heartRateZones.transitionBands', 'min', 'max');
    pvBands(err, p.heartRateZones.cogganBands, 'heartRateZones.cogganBands', 'minFactor', 'maxFactor');
  }

  /* Leistungszonen sind nach Coggan bewusst nicht lueckenlos (Z1 bis 55 %,
     Z2 ab 56 %). Geprueft wird deshalb nur, dass sie aufsteigen. */
  if(pvObj(err, p.powerZones, 'powerZones')){
    let voriges = -1;
    ['z1','z2','z3','z4','z5'].forEach(k => {
      const f = 'powerZones.' + k;
      const z = p.powerZones[k];
      if(!pvObj(err, z, f)) return;
      if(!pvNum(err, z.minFactor, f + '.minFactor', {min:0})) return;
      if(!pvNum(err, z.maxFactor, f + '.maxFactor', {min:0})) return;
      if(!(z.maxFactor > z.minFactor)){
        err.push(f + '.maxFactor (' + z.maxFactor + ') muss größer sein als minFactor (' + z.minFactor + ').');
      }
      if(z.minFactor < voriges){
        err.push(f + '.minFactor (' + z.minFactor + ') liegt unter der Obergrenze der Zone darunter (' + voriges + ').');
      }
      voriges = z.maxFactor;
    });
  }

  const zonen = PV_ZONE_KEYS.slice();

  /* Wochen: fortlaufend ab 1, ohne Luecke, jede mit allen Pflichtfeldern.
     Weil alles zu einer Woche in einem Objekt steht, kann sich nichts
     gegeneinander verschieben - der fruehere Fehlerfall ungleich langer
     Reihen ist damit strukturell ausgeschlossen. */
  if(pvArr(err, p.weeks, 'weeks', 1)){
    p.weeks.forEach((w, i) => {
      const f = 'weeks[' + i + ']';
      if(!pvObj(err, w, f)) return;
      if(w.week !== i + 1){
        err.push(f + '.week ist ' + JSON.stringify(w.week) + ', erwartet ' + (i + 1) +
                 ' – die Wochen müssen lückenlos ab 1 aufsteigen.');
      }
      const name = f + ' (Woche ' + (i + 1) + ')';
      if(pvNum(err, w.phase, name + '.phase', {min:1, int:true})){
        if(p.phaseNames && !p.phaseNames[String(w.phase)]){
          err.push(name + '.phase ist ' + w.phase + ', dazu fehlt ein Eintrag in phaseNames.');
        }
      }
      pvZirkelWoche(err, w.zirkel, name + '.zirkel');
      pvTage(err, w.tage, name + '.tage', zonen);
    });
  }

  /* Der Winterblock traegt dieselbe Tagesform wie eine Woche, nur mit den
     beiden Tagen, die er ueberhaupt vorgibt: Donnerstag und Samstag. Die
     uebrigen Werte bleiben auf der letzten Planwoche stehen. */
  if(pvObj(err, p.winterBlock, 'winterBlock')){
    pvNum(err, p.winterBlock.phase, 'winterBlock.phase', {min:1, int:true});
    pvStr(err, p.winterBlock.name, 'winterBlock.name');
    pvStr(err, p.winterBlock.note, 'winterBlock.note');
    if(pvObj(err, p.winterBlock.tage, 'winterBlock.tage')){
      pvThursday(err, p.winterBlock.tage.do, 'winterBlock.tage.do', zonen);
      if(pvObj(err, p.winterBlock.tage.sa, 'winterBlock.tage.sa')){
        pvBlocks(err, p.winterBlock.tage.sa.bloecke, 'winterBlock.tage.sa.bloecke');
      }
    }
  }

  if(pvObj(err, p.cadenceTargets, 'cadenceTargets')){
    pvNum(err, p.cadenceTargets.fromWeek, 'cadenceTargets.fromWeek', {min:1, int:true});
    pvObj(err, p.cadenceTargets.byZone, 'cadenceTargets.byZone');
    /* Fassung 8: Z2 auf dem Trekkingrad hat ein eigenes Kadenzziel. Optional -
       fehlt es, gilt byZone auch dort. */
    if(p.cadenceTargets.trekkingrad != null){
      pvObj(err, p.cadenceTargets.trekkingrad, 'cadenceTargets.trekkingrad');
    }
  }

  /* Die Arbeits-FTP aus Fassung 7. Optional: fehlt sie, gilt die Test-FTP, und
     die App zeigt die alten Zahlen statt keiner. Steht sie da, dann mit Datum
     und Herkunft - eine Zielwattangabe ohne ihre Grundlage ist in vier Wochen
     nicht mehr nachzuvollziehen. */
  if(p.arbeits_ftp != null && pvObj(err, p.arbeits_ftp, 'arbeits_ftp')){
    pvNum(err, p.arbeits_ftp.watt, 'arbeits_ftp.watt', {min:1});
    pvStr(err, p.arbeits_ftp.seit, 'arbeits_ftp.seit');
    pvStr(err, p.arbeits_ftp.herkunft, 'arbeits_ftp.herkunft');
  }

  if(pvObj(err, p.speedEstimate, 'speedEstimate')){
    pvNum(err, p.speedEstimate.showUntilWeek, 'speedEstimate.showUntilWeek', {min:0, int:true});
    pvNum(err, p.speedEstimate.baseKmh, 'speedEstimate.baseKmh', {min:1});
    pvNum(err, p.speedEstimate.perWeekKmh, 'speedEstimate.perWeekKmh', {min:0});
    pvNum(err, p.speedEstimate.maxKmh, 'speedEstimate.maxKmh', {min:1});
  }

  if(pvObj(err, p.saturdayRide, 'saturdayRide')){
    pvNum(err, p.saturdayRide.warmupMinutes, 'saturdayRide.warmupMinutes', {min:0});
    pvNum(err, p.saturdayRide.cooldownMinutes, 'saturdayRide.cooldownMinutes', {min:0});
    const bp = p.saturdayRide.blockPower;
    if(bp != null && pvObj(err, bp, 'saturdayRide.blockPower')){
      pvNum(err, bp.minFactor, 'saturdayRide.blockPower.minFactor', {min:0});
      pvNum(err, bp.maxFactor, 'saturdayRide.blockPower.maxFactor', {min:0});
      if(bp.maxFactor < bp.minFactor){
        err.push('saturdayRide.blockPower: maxFactor liegt unter minFactor.');
      }
    }
    if(p.saturdayRide.blockCadence != null) pvStr(err, p.saturdayRide.blockCadence, 'saturdayRide.blockCadence');
  }

  if(pvObj(err, p.fridayOptional, 'fridayOptional')){
    pvNum(err, p.fridayOptional.minMinutes, 'fridayOptional.minMinutes', {min:0, int:true});
    pvNum(err, p.fridayOptional.maxMinutes, 'fridayOptional.maxMinutes', {min:0, int:true});
    pvNum(err, p.fridayOptional.targetMinutes, 'fridayOptional.targetMinutes', {min:0, int:true});
    if(zonen.indexOf(p.fridayOptional.zone) < 0){
      err.push('fridayOptional.zone ist "' + p.fridayOptional.zone + '" – erlaubt sind ' + zonen.join(', ') + '.');
    }
  }

  if(pvObj(err, p.intervalTimer, 'intervalTimer')){
    pvNum(err, p.intervalTimer.prepSeconds, 'intervalTimer.prepSeconds', {min:0, int:true});
    pvNum(err, p.intervalTimer.warmupMinutes, 'intervalTimer.warmupMinutes', {min:0});
    pvNum(err, p.intervalTimer.cooldownMinutes, 'intervalTimer.cooldownMinutes', {min:0});
  }

  /* Der Schwellentest ist eine feste Schrittfolge. Dieselbe Gestalt tragen
     die Anlaufeinheiten weiter unten - geprueft wird beides mit pvSteps. */
  if(pvObj(err, p.thresholdTest, 'thresholdTest')){
    if(p.thresholdTest.steering != null) pvStr(err, p.thresholdTest.steering, 'thresholdTest.steering');
    /* Kennung und Fassung des Protokolls. Sie wandern in jeden Testeintrag,
       damit spaeter feststellbar bleibt, welche Werte miteinander vergleichbar
       sind - der Trainingsplan verlangt einen identischen Ablauf ueber alle
       Termine, und ohne Kennung waere diese Regel nicht pruefbar. */
    pvStr(err, p.thresholdTest.id, 'thresholdTest.id');
    pvNum(err, p.thresholdTest.fassung, 'thresholdTest.fassung', {min:1, int:true});
    if(p.thresholdTest.label != null) pvStr(err, p.thresholdTest.label, 'thresholdTest.label');
    if(p.thresholdTest.seit != null) pvStr(err, p.thresholdTest.seit, 'thresholdTest.seit');
    pvSteps(err, p.thresholdTest.steps, 'thresholdTest.steps', zonen);
  }

  /* Der Testanlauf. Die Schritte haengen als Tagesabstand am Testtermin, nicht
     an Wochentagen: welcher Wochentag ein Abstand ist, ergibt sich aus dem
     Startdatum, und ein zweites Mal hingeschriebener Wochentag liefe davon
     weg, sobald jemand den Planbeginn verschiebt. */
  if(pvObj(err, p.testTaper, 'testTaper')){
    pvNum(err, p.testTaper.leadDays, 'testTaper.leadDays', {min:1, int:true});
    pvStr(err, p.testTaper.intro, 'testTaper.intro');
    pvStr(err, p.testTaper.goNoGoTitel, 'testTaper.goNoGoTitel');
    pvStr(err, p.testTaper.goNoGoNote, 'testTaper.goNoGoNote');
    pvStr(err, p.testTaper.shiftRule, 'testTaper.shiftRule');
    if(pvArr(err, p.testTaper.goNoGo, 'testTaper.goNoGo', 1)){
      p.testTaper.goNoGo.forEach((s, i) => pvStr(err, s, 'testTaper.goNoGo[' + i + ']'));
    }
    const gesehen = [];
    if(pvArr(err, p.testTaper.steps, 'testTaper.steps', 1)){
      p.testTaper.steps.forEach((s, i) => {
        const f = 'testTaper.steps[' + i + ']';
        if(!pvObj(err, s, f)) return;
        if(!pvNum(err, s.offsetDays, f + '.offsetDays', {int:true})) return;
        pvStr(err, s.label, f + '.label');
        pvStr(err, s.text, f + '.text');
        /* Seit Fassung 13 darf ein Abstand zweimal vorkommen, wenn die beiden
           Schritte fuer verschiedene Testwochen gelten ("wochen"): vor dem
           03.12. steht am Donnerstag der Vorwoche kein Tempotest mehr, vor
           den beiden Tests davor schon. Fuer dieselbe Woche bleibt es bei
           genau einer Vorgabe je Tag. */
        if(s.wochen != null && pvArr(err, s.wochen, f + '.wochen', 1)){
          s.wochen.forEach((w, k) => pvNum(err, w, f + '.wochen[' + k + ']', {min:1, int:true}));
        }
        const wochen = Array.isArray(s.wochen) ? s.wochen : null;
        const kollision = gesehen.some(g => g.off === s.offsetDays &&
          (!g.wochen || !wochen || g.wochen.some(w => wochen.indexOf(w) >= 0)));
        if(kollision){
          err.push(f + '.offsetDays ' + s.offsetDays + ' kommt doppelt vor – je Tag gibt es genau eine Vorgabe.');
        }
        gesehen.push({ off: s.offsetDays, wochen });
        pvSession(err, s.session, f + '.session', zonen);
        if(Math.abs(s.offsetDays) > p.testTaper.leadDays + 7){
          err.push(f + '.offsetDays ist ' + s.offsetDays + ' und liegt damit weit außerhalb des Anlaufs.');
        }
      });
    }
  }

  if(p.boneStimulus !== undefined && pvObj(err, p.boneStimulus, 'boneStimulus')){
    ['label','dosage','frequency','placement','note','progression'].forEach(k => {
      pvStr(err, p.boneStimulus[k], 'boneStimulus.' + k);
    });
    if(p.boneStimulus.skipWeekdays !== undefined){
      if(!Array.isArray(p.boneStimulus.skipWeekdays)){
        err.push('boneStimulus.skipWeekdays muss eine Liste von Wochentagen sein (0 = Sonntag).');
      } else {
        p.boneStimulus.skipWeekdays.forEach((d, i) => {
          const f = 'boneStimulus.skipWeekdays[' + i + ']';
          if(pvNum(err, d, f, {min:0, int:true}) && d > 6){
            err.push(f + ' ist ' + d + ' – erlaubt sind 0 (Sonntag) bis 6 (Samstag).');
          }
        });
      }
    }
  }

  if(pvObj(err, p.coreCircuit, 'coreCircuit')){
    pvNum(err, p.coreCircuit.prepSeconds, 'coreCircuit.prepSeconds', {min:0, int:true});
    pvNum(err, p.coreCircuit.roundRestSeconds, 'coreCircuit.roundRestSeconds', {min:0, int:true});
    pvNum(err, p.coreCircuit.wednesdayRounds, 'coreCircuit.wednesdayRounds', {min:1, int:true});
    if(pvArr(err, p.coreCircuit.exercises, 'coreCircuit.exercises', 1)){
      p.coreCircuit.exercises.forEach((ex, i) => {
        const f = 'coreCircuit.exercises[' + i + ']';
        if(!pvObj(err, ex, f)) return;
        pvStr(err, ex.name, f + '.name');
        pvStr(err, ex.goal, f + '.goal');
        pvMedium(err, ex, f);
        pvArr(err, ex.steps, f + '.steps', 1);
        if(ex.mode === 'reps'){
          pvNum(err, ex.tempoSeconds, f + '.tempoSeconds', {min:1, int:true});
        } else if(ex.mode !== 'hold'){
          err.push(f + '.mode ist "' + ex.mode + '" – erlaubt sind "reps" und "hold".');
        }
      });
    }
  }

  if(pvObj(err, p.legBlock, 'legBlock')){
    pvNum(err, p.legBlock.restBetweenExercisesSeconds, 'legBlock.restBetweenExercisesSeconds', {min:0, int:true});
    pvNum(err, p.legBlock.restBetweenRoundsSeconds, 'legBlock.restBetweenRoundsSeconds', {min:0, int:true});
    pvStr(err, p.legBlock.durationHint, 'legBlock.durationHint');
    pvStr(err, p.legBlock.shortList, 'legBlock.shortList');
    pvStr(err, p.legBlock.sorenessNote, 'legBlock.sorenessNote');
    pvStr(err, p.legBlock.sorenessWarning, 'legBlock.sorenessWarning');

    /* Die Muskelkater-Stufen. Die erste ist die Voreinstellung und muss
       deshalb die volle Dosis tragen - stuende dort "low", waere der
       Regelfall stillschweigend die reduzierte Spanne. */
    const dosen = ['full','low','skip'];
    if(pvArr(err, p.legBlock.sorenessLevels, 'legBlock.sorenessLevels', 2)){
      const sk = [];
      p.legBlock.sorenessLevels.forEach((lv, i) => {
        const f = 'legBlock.sorenessLevels[' + i + ']';
        if(!pvObj(err, lv, f)) return;
        pvStr(err, lv.key, f + '.key');
        pvStr(err, lv.label, f + '.label');
        pvStr(err, lv.text, f + '.text');
        if(dosen.indexOf(lv.dose) < 0){
          err.push(f + '.dose ist ' + JSON.stringify(lv.dose) + ' – erlaubt sind ' + dosen.join(', ') + '.');
        }
        if(i === 0 && lv.dose !== 'full'){
          err.push(f + '.dose ist "' + lv.dose + '" – die erste Stufe ist die Voreinstellung und muss "full" sein.');
        }
        if(sk.indexOf(lv.key) >= 0) err.push(f + '.key "' + lv.key + '" kommt doppelt vor.');
        sk.push(lv.key);
      });
    }

    const keys = [];
    if(pvArr(err, p.legBlock.exercises, 'legBlock.exercises', 1)){
      p.legBlock.exercises.forEach((ex, i) => {
        const f = 'legBlock.exercises[' + i + ']';
        if(!pvObj(err, ex, f)) return;
        pvStr(err, ex.key, f + '.key');
        pvStr(err, ex.name, f + '.name');
        pvStr(err, ex.why, f + '.why');
        pvStr(err, ex.progression, f + '.progression');
        pvStr(err, ex.goal, f + '.goal');
        pvMedium(err, ex, f);
        pvArr(err, ex.steps, f + '.steps', 1);
        if(keys.indexOf(ex.key) >= 0) err.push(f + '.key "' + ex.key + '" kommt doppelt vor.');
        keys.push(ex.key);
      });
    }
    /* Fuer jede Phase muss zu jeder Uebung eine Spanne stehen, sonst zeigt der
       Beinblock in genau einer Phase kein Wiederholungsziel. */
    if(pvObj(err, p.legBlock.doseByPhase, 'legBlock.doseByPhase') && p.phaseNames){
      Object.keys(p.phaseNames).forEach(phase => {
        const f = 'legBlock.doseByPhase["' + phase + '"]';
        const d = p.legBlock.doseByPhase[phase];
        if(!pvObj(err, d, f)) return;
        keys.forEach(k => {
          const s = d[k];
          if(!Array.isArray(s) || s.length !== 2 ||
             typeof s[0] !== 'number' || typeof s[1] !== 'number'){
            err.push(f + '.' + k + ' fehlt oder ist keine Spanne aus zwei Zahlen, z. B. [8, 10].');
          } else if(s[0] > s[1]){
            err.push(f + '.' + k + ': der untere Wert (' + s[0] + ') liegt über dem oberen (' + s[1] + ').');
          }
        });
      });
    }
  }

  pvBodyBlock(err, p.mobilityFlow, 'mobilityFlow');
  if(p.mobilityFlow) pvStr(err, p.mobilityFlow.note, 'mobilityFlow.note');

  pvBodyBlock(err, p.coordination, 'coordination');
  if(p.coordination){
    pvNum(err, p.coordination.everyNthDay, 'coordination.everyNthDay', {min:1, int:true});
    if(pvArr(err, p.coordination.progression, 'coordination.progression', 1)){
      p.coordination.progression.forEach((s, i) => {
        pvStr(err, s, 'coordination.progression[' + i + ']');
      });
    }
  }

  if(pvObj(err, p.texts, 'texts')){
    PV_TEXT_KEYS.forEach(k => pvStr(err, p.texts[k], 'texts.' + k));
  }

  if(p.folgeplan != null) pvFolgeplan(err, p, p.folgeplan);

  return err;
}

/* ---- Plan 2 (folgeplan) ----

   Der Nachfolgeplan steht in derselben Datei, damit eigener Plan, Export und
   Sicherung beide Plaene in einem Stueck tragen. Er erbt Zonen, Kadenz,
   Timer, Test und Koerperbloecke von Plan 1, solange er sie nicht selbst
   nennt; was er nennt, wird hier wie dort geprueft.

   Seine Tage sind Listen von Einheiten (siehe day.js, "Plan 2"). Geprueft
   wird, dass jede Einheit eine bekannte Art traegt und die Felder hat, ohne
   die sie keine Vorgabe machen kann. */
const PV_TAGE2 = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const PV_ARTEN2 = ['ruhe', 'optional', 'fahrt', 'lang', 'steps', 'test', 'kraft', 'zirkel'];
const PV_ISO = /^\d{4}-\d{2}-\d{2}$/;

function pvIsoTag(err, wert, feld){
  if(typeof wert !== 'string' || !PV_ISO.test(wert)){
    err.push(feld + ' ist ' + JSON.stringify(wert) + ' – erwartet ist ein Datum JJJJ-MM-TT.');
    return null;
  }
  const [j, m, t] = wert.split('-').map(Number);
  return new Date(j, m - 1, t);
}

function pvEinheit2(err, u, f, zonen, kraft){
  if(!pvObj(err, u, f)) return;
  if(PV_ARTEN2.indexOf(u.kind) < 0){
    err.push(f + '.kind ist ' + JSON.stringify(u.kind) + ' – erlaubt sind ' + PV_ARTEN2.join(', ') + '.');
    return;
  }
  const zone = z => {
    if(zonen.indexOf(z) < 0) err.push(f + '.zone ist ' + JSON.stringify(z) + ' – erlaubt sind ' + zonen.join(', ') + '.');
  };
  if(u.kind === 'fahrt'){
    pvStr(err, u.title, f + '.title');
    pvNum(err, u.minutes, f + '.minutes', {min:1});
    zone(u.zone);
  } else if(u.kind === 'lang'){
    pvNum(err, u.minutes, f + '.minutes', {min:1});
    if(u.hoehenmeter != null && pvObj(err, u.hoehenmeter, f + '.hoehenmeter')){
      pvNum(err, u.hoehenmeter.von, f + '.hoehenmeter.von', {min:0});
      pvNum(err, u.hoehenmeter.bis, f + '.hoehenmeter.bis', {min:0});
    }
    if(u.verpflegung != null && pvObj(err, u.verpflegung, f + '.verpflegung')){
      pvStr(err, u.verpflegung.gProStunde, f + '.verpflegung.gProStunde');
      pvNum(err, u.verpflegung.abMinuten, f + '.verpflegung.abMinuten', {min:0});
    }
    pvBlocks(err, u.bloecke, f + '.bloecke');
  } else if(u.kind === 'optional'){
    pvNum(err, u.minMinutes, f + '.minMinutes', {min:0});
    pvNum(err, u.maxMinutes, f + '.maxMinutes', {min:0});
    zone(u.zone);
  } else if(u.kind === 'steps'){
    pvStr(err, u.title, f + '.title');
    if(u.art != null) pvArt(err, u.art, f + '.art');
    const flach = Array.isArray(u.steps) ? schritteAusrollen(u.steps) : u.steps;
    pvSteps(err, flach, f + '.steps', zonen);
    if(Array.isArray(flach) && !flach.some(x => x && x.type === 'work')){
      err.push(f + '.steps enthält keinen Schritt vom Typ "work".');
    }
  } else if(u.kind === 'kraft'){
    const progs = kraft && kraft.programme ? kraft.programme : {};
    if(!progs[u.programm]){
      err.push(f + '.programm ist ' + JSON.stringify(u.programm) + ' – erlaubt sind ' +
               Object.keys(progs).join(', ') + ' (folgeplan.kraft.programme).');
    }
    if(u.saetze != null) pvNum(err, u.saetze, f + '.saetze', {min:1, int:true});
  } else if(u.kind === 'zirkel'){
    if(u.rounds != null) pvNum(err, u.rounds, f + '.rounds', {min:1, int:true});
  }
}

function pvTage2(err, tage, feld, zonen, kraft){
  if(!pvObj(err, tage, feld)) return;
  for(const k of Object.keys(tage)){
    if(PV_TAGE2.indexOf(k) < 0){
      err.push(feld + '.' + k + ' ist kein Wochentag – erlaubt sind ' + PV_TAGE2.join(', ') + '.');
      continue;
    }
    if(!pvArr(err, tage[k], feld + '.' + k, 1)) continue;
    tage[k].forEach((u, i) => pvEinheit2(err, u, feld + '.' + k + '[' + i + ']', zonen, kraft));
  }
  PV_TAGE2.forEach(k => {
    if(!tage[k]) err.push(feld + '.' + k + ' fehlt – in Plan 2 trägt jeder Tag eine Liste von Einheiten (auch "ruhe").');
  });
}

function pvKraft(err, k, feld){
  if(!pvObj(err, k, feld)) return;
  const keys = [];
  if(pvArr(err, k.uebungen, feld + '.uebungen', 1)){
    k.uebungen.forEach((ex, i) => {
      const f = feld + '.uebungen[' + i + ']';
      if(!pvObj(err, ex, f)) return;
      pvStr(err, ex.key, f + '.key');
      pvStr(err, ex.name, f + '.name');
      pvStr(err, ex.goal, f + '.goal');
      pvMedium(err, ex, f);
      pvArr(err, ex.steps, f + '.steps', 1);
      if(ex.stufenleiter != null && !(k.stufenleitern && k.stufenleitern[ex.stufenleiter])){
        err.push(f + '.stufenleiter ' + JSON.stringify(ex.stufenleiter) + ' steht nicht unter ' + feld + '.stufenleitern.');
      }
      if(keys.indexOf(ex.key) >= 0) err.push(f + '.key "' + ex.key + '" kommt doppelt vor.');
      keys.push(ex.key);
    });
  }
  const bekannt = key => {
    if(keys.indexOf(key) < 0) err.push(feld + ': die Übung ' + JSON.stringify(key) + ' steht nicht unter uebungen.');
  };
  if(pvObj(err, k.programme, feld + '.programme')){
    for(const pk of Object.keys(k.programme)){
      const pr = k.programme[pk];
      const f = feld + '.programme.' + pk;
      if(!pvObj(err, pr, f)) continue;
      pvStr(err, pr.titel, f + '.titel');
      pvNum(err, pr.pauseSekunden, f + '.pauseSekunden', {min:0, int:true});
      (pr.aufwaermUebungen || []).forEach(bekannt);
      if(pvArr(err, pr.folge, f + '.folge', 1)){
        pr.folge.forEach(x => {
          if(x && x.paar) (x.uebungen || []).forEach(u => bekannt(u && u.uebung));
          else bekannt(x && x.uebung);
        });
      }
    }
  }
  if(k.stufenleitern != null && pvObj(err, k.stufenleitern, feld + '.stufenleitern')){
    for(const lk of Object.keys(k.stufenleitern)){
      const l = k.stufenleitern[lk];
      if(!pvObj(err, l, feld + '.stufenleitern.' + lk)) continue;
      pvStr(err, l.name, feld + '.stufenleitern.' + lk + '.name');
      pvArr(err, l.stufen, feld + '.stufenleitern.' + lk + '.stufen', 2);
    }
  }
}

function pvFolgeplan(err, p, f){
  const F = 'folgeplan';
  if(!pvObj(err, f, F)) return;
  pvStr(err, f.planName, F + '.planName');
  const start = pvIsoTag(err, f.start, F + '.start');
  if(start && start.getDay() !== 1){
    err.push(F + '.start ist ' + f.start + ' – Plan 2 zählt die Woche von Montag bis Sonntag, der Beginn muss ein Montag sein.');
  }
  if(f.gueltigAb != null){
    const ab = pvIsoTag(err, f.gueltigAb, F + '.gueltigAb');
    if(ab && start && ab > start) err.push(F + '.gueltigAb liegt nach dem Beginn.');
  }
  pvNum(err, f.weeklyVolumeCapPercent, F + '.weeklyVolumeCapPercent', {min:0});

  const aufsteigend = (liste, name) => {
    if(!pvArr(err, liste, F + '.' + name, 1)) return;
    let vorige = 0;
    liste.forEach((w, i) => {
      if(!pvNum(err, w, F + '.' + name + '[' + i + ']', {min:1, int:true})) return;
      if(w <= vorige) err.push(F + '.' + name + '[' + i + '] ist ' + w + ' – die Liste muss aufsteigen.');
      vorige = w;
    });
  };
  aufsteigend(f.recoveryWeeks, 'recoveryWeeks');
  aufsteigend(f.testWeeks, 'testWeeks');

  if(pvArr(err, f.bloecke, F + '.bloecke', 1)){
    f.bloecke.forEach((b, i) => {
      const g = F + '.bloecke[' + i + ']';
      if(!pvObj(err, b, g)) return;
      pvNum(err, b.nr, g + '.nr', {min:1, int:true});
      pvStr(err, b.name, g + '.name');
      pvNum(err, b.von, g + '.von', {min:1, int:true});
      pvNum(err, b.bis, g + '.bis', {min:1, int:true});
      if(b.kraftErsatz != null && pvObj(err, b.kraftErsatz, g + '.kraftErsatz')){
        const progs = f.kraft && f.kraft.programme ? f.kraft.programme : {};
        for(const [von, nach] of Object.entries(b.kraftErsatz)){
          [von, nach].filter(x => x !== null).forEach(x => {
            if(!progs[x]) err.push(g + '.kraftErsatz nennt das Programm ' + JSON.stringify(x) + ', das unter folgeplan.kraft.programme fehlt.');
          });
        }
      }
      /* Hinweis und Tempobloecke der langen Fahrt fuer die fortgeschriebenen
         Belastungswochen des Blocks - siehe tagDaten in week.js. */
      if(b.langErsatz != null && pvObj(err, b.langErsatz, g + '.langErsatz')){
        if(b.langErsatz.note != null) pvStr(err, b.langErsatz.note, g + '.langErsatz.note');
        pvBlocks(err, b.langErsatz.bloecke, g + '.langErsatz.bloecke');
      }
    });
  }

  if(f.kraft != null) pvKraft(err, f.kraft, F + '.kraft');

  /* Kennzahl Durchhaltevermoegen an der langen Fahrt (Fassung 4). */
  if(f.durchhalten != null && pvObj(err, f.durchhalten, F + '.durchhalten')){
    pvNum(err, f.durchhalten.fensterMinuten, F + '.durchhalten.fensterMinuten', {min:1});
    pvNum(err, f.durchhalten.zielProzent, F + '.durchhalten.zielProzent', {min:1});
  }

  /* Was Plan 2 selbst nennt, wird wie in Plan 1 geprueft - die
     Uebungsabschnitte jedenfalls, weil dort das Video haengt. */
  const m = folgeplanJson(p, f);
  if(f.coreCircuit != null && pvObj(err, m.coreCircuit, F + '.coreCircuit')){
    (m.coreCircuit.exercises || []).forEach((ex, i) => {
      const g = F + '.coreCircuit.exercises[' + i + ']';
      if(!pvObj(err, ex, g)) return;
      pvStr(err, ex.name, g + '.name');
      pvMedium(err, ex, g);
      pvArr(err, ex.steps, g + '.steps', 1);
    });
  }
  if(f.heartRateZones != null && pvObj(err, f.heartRateZones, F + '.heartRateZones')){
    pvNum(err, f.heartRateZones.cogganFromWeek, F + '.heartRateZones.cogganFromWeek', {min:1, int:true});
    pvBands(err, f.heartRateZones.transitionBands, F + '.heartRateZones.transitionBands', 'min', 'max');
    pvBands(err, f.heartRateZones.cogganBands, F + '.heartRateZones.cogganBands', 'minFactor', 'maxFactor');
  }

  const zonen = PV_ZONE_KEYS.slice();
  if(pvArr(err, f.weeks, F + '.weeks', 1)){
    f.weeks.forEach((w, i) => {
      const g = F + '.weeks[' + i + ']';
      if(!pvObj(err, w, g)) return;
      if(w.week !== i + 1){
        err.push(g + '.week ist ' + JSON.stringify(w.week) + ', erwartet ' + (i + 1) + '.');
      }
      const name = g + ' (Woche ' + (i + 1) + ')';
      pvNum(err, w.block, name + '.block', {min:1, int:true});
      pvNum(err, w.soll, name + '.soll', {min:0});
      if(['K1', 'K2'].indexOf(w.kraftPhase) < 0){
        err.push(name + '.kraftPhase ist ' + JSON.stringify(w.kraftPhase) + ' – erlaubt sind K1 und K2.');
      }
      pvZirkelWoche(err, w.zirkel, name + '.zirkel');
      pvTage2(err, w.tage, name + '.tage', zonen, f.kraft);
    });
  }

  if(pvObj(err, f.fortschreibung, F + '.fortschreibung')){
    pvStr(err, f.fortschreibung.hinweis, F + '.fortschreibung.hinweis');
    const n = Array.isArray(f.weeks) ? f.weeks.length : 0;
    ['belastung', 'erholung', 'test'].forEach(k => {
      const v = f.fortschreibung[k];
      if(pvNum(err, v, F + '.fortschreibung.' + k, {min:1, int:true}) && v > n){
        err.push(F + '.fortschreibung.' + k + ' ist Woche ' + v + ', ausgearbeitet sind ' + n + '.');
      }
    });
  }

  if(f.sondertage != null && pvObj(err, f.sondertage, F + '.sondertage')){
    for(const iso of Object.keys(f.sondertage)){
      const g = F + '.sondertage["' + iso + '"]';
      pvIsoTag(err, iso, g);
      const t = f.sondertage[iso];
      if(!pvObj(err, t, g)) continue;
      if(pvArr(err, t.einheiten, g + '.einheiten', 1)){
        t.einheiten.forEach((u, i) => pvEinheit2(err, u, g + '.einheiten[' + i + ']', zonen, f.kraft));
      }
    }
  }
}
