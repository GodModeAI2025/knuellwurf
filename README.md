# Knüllwurf

Papier zerknüllen, zielen, werfen. Die Webcam sieht deiner Hand zu, der Ventilator pustet dazwischen, und am Ende liegt das Knäuel im Eimer oder daneben.

[**Spielszene als GIF** · 3,6 s](bilder/spiel.gif) · [Vorher und nachher](PROMPT.md#bildvergleich) · [Steuerung](PROMPT.md#bedienung) · [Architektur](docs/ARCHITEKTUR.md)

**[Knüllwurf spielen](https://godmodeai2025.github.io/knuellwurf/)**

![Papierknäuel vor dem Wurf im Büro. Die gelben Pfeile zeigen die empfohlene Wurfrichtung bei Seitenwind.](docs/spiel.jpg)

## Spielen

Die Seite oben öffnen oder `index.html` herunterladen und doppelklicken. Dann „Kamera an“ drücken und die Kamera im Browser freigeben. In der Datei steckt alles, auch die Handerkennung und die Bilder, deshalb ist sie knapp 20 MB groß. Du kannst sie einzeln weitergeben. Einmal geladen, braucht sie kein Internet.

1. Zeig der Kamera deine offene Hand. Sie erscheint im Raum und bewegt sich dort wie deine echte, auch nach vorn.
2. Vor dir auf dem Tisch liegt ein Knäuel. Greif hin und schließ die Hand, locker reicht.
3. Schwing den Arm nach oben und öffne dabei die Hand. Gerade hoch heißt geradeaus in den Raum, nach links geneigt heißt nach links, und je schneller du schwingst, desto weiter fliegt das Papier. Ein zu schwacher Wurf landet davor, ein zu fester dahinter.

Schwing nach oben und stoß nicht zur Kamera hin. Bewegung auf die Kamera zu misst sie viel schlechter, so ein Wurf kommt zu schwach an und bei flachem Arm auch schief.

Öffnest du die Hand in Ruhe, fällt das Knäuel nur auf den Tisch, ohne Fehlwurf. Auch wer den Arm mit dem Knäuel sinken lässt, wirft nicht, solange die Hand dabei zu bleibt. Geht sie auf, während sich der Arm noch langsam hebt oder zur Seite bewegt, hält das Spiel das manchmal für einen sanften Wurf.

Ohne Kamera nimmst du es mit Maus oder Finger, wischst mit Schwung nach oben und lässt los. Mit der Tastatur zielen die Pfeiltasten und die Leertaste wirft, immer mit passender Kraft.

**Nach dem Wurf** steht oben im Bild, was gemessen wurde und was nötig war, zum Beispiel „Schwung 1,4 m/s, nötig etwa 1,8“, dazu die Richtung in Grad. Weiß ist dein Wurf, Gold das Nötige. Bei einem Treffer wird auch dein Balken golden. Bei Maus und Finger steht der Schwung in Prozent da, 100 ist genau richtig.

**Richtung.** Gerade nach oben geschwungen heißt geradeaus in den Raum, egal wo die Hand gerade ist. Das gilt für Maus und Finger genauso. Ziel also nicht schräg auf den Eimer im Bild: Hältst du das Knäuel neben der Bildmitte, sieht der Weg dorthin viel schräger aus, als du werfen musst.

**Einwerfen.** Beim ersten Mal wirfst du dreimal zur Probe, ohne Wind und ohne Hilfe. Auch diese Würfe fliegen so, wie du sie wirfst. Das Spiel merkt sich daran deinen üblichen Schwung, danach zählt es. Waren die drei sehr verschieden schnell, sagt es das und lässt dich weiter einwerfen. Zeigen alle drei ähnlich weit zur selben Seite, etwa weil die Kamera schräg steht, rechnet es das ab da heraus, höchstens 10 Grad, und nennt dir den Winkel. Drei zaghafte Würfe kann es nicht von drei normalen unterscheiden. Landest du danach dreimal hintereinander zu kurz oder zu weit, schlägt es vor, dich neu einzuwerfen.

**Wind.** Bei jedem Wurf bläst der Ventilator anders. Die Zahl über ihm sagt, wie stark, und den Luftstrahl siehst du als helle Schlieren vor dem Eimer. Mit der Entfernung wird er breiter und schwächer. Dein Knäuel fliegt erst fast gerade, dann erfasst es der Strahl und drückt es weg, am Boden rollt es noch weiter. Halt dagegen. Weil der Ventilator schräg zu dir steht, bremst er das Papier auch, bei starkem Wind brauchst du also etwas mehr Schwung.

**Easy Mode.** Goldene Pfeile am Knäuel zeigen, in welche Richtung du schwingen musst, damit es trotz Wind trifft. Die dünne Linie zeigt den Flug, der dabei herauskommt. Schwing nicht der Linie nach: Neben der Bildmitte und bei Wind in Wartehalle und Keller zeigt sie im Bild woandershin als die Pfeile, und du wirfst daneben. Kraft und Richtung deines Wurfs zieht der Easy Mode ein Stück zum Treffer hin, nie mehr als zur Hälfte. Der Wind wirkt trotzdem voll. Er ist anfangs an. Ohne ihn hilft nichts nach.

**Räume.** Büro, Wartehalle und Keller. Der Eimer steht jedes Mal weiter weg, du brauchst mehr Schwung, und der Wind wird stärker. Jeder Raum führt seinen eigenen Rekord, mit und ohne Easy Mode getrennt.

**Serie.** Jeder Treffer zählt eins, ein Fehlwurf setzt auf null. Der Wurf steht mit dem Loslassen fest, Neuladen rettet ihn nicht. Seit Version 1.1 zählen Serie und Rekord neu, denn vorher war Treffen viel leichter. Die alten Werte bleiben im Browser liegen.

### Wenn es hakt

- **Das Knäuel fliegt seitlich vorbei:** Vergleich oben im Bild Weiß mit Gold. Steht Gold links, hättest du weiter nach links werfen müssen, meist wegen des Winds. Oder du hast schräg auf den Eimer im Bild gezielt, siehe „Richtung“.
- **Würfe gehen immer zu weit, zu kurz oder zur selben Seite:** Unter „Wurf einstellen“ neu einwerfen. Das hilft auch, wenn jemand anderes spielt oder du anders sitzt.
- **Du hast geworfen, aber das Knäuel liegt wieder auf dem Tisch:** Deine Hand war beim Loslassen nicht im Bild und kam nicht gleich offen zurück. Ob du losgelassen hast, kann das Spiel dann nicht wissen, und raten soll es nicht. Setz dich etwas weiter weg oder schwing kürzer.
- **Greifen oder Werfen wird falsch erkannt:** Dort gleich danach „Handbewegung sichern“. Die Datei enthält als Zahlen die Handpunkte der letzten 20 Sekunden, die Zeiten dazu, linke oder rechte Hand und was das Spiel daraus erkannt hat. Bild und Hautton sind nicht dabei. Damit lässt sich der Fehler nachstellen.
- **Die Hand im Spiel hat den falschen Hautton:** „Auto“ schätzt ihn nur grob aus dem Kamerabild. Dunkle Haut gerät dabei oft zu hell, vor allem vor grauem oder dunklem Hintergrund, denn ohne etwas Weißes im Bild lässt sich Licht nicht von Hautfarbe trennen. Bei laufender Kamera kannst du stattdessen eine von sieben Stufen wählen.
- **Statt deiner Hand erscheint ein weißer Handschuh:** Der Browser zeichnet ohne Grafikkarte, dafür ist die Hand in 3D zu aufwendig. Werfen geht genauso, die Auswahl für den Hautton fällt weg.
- **Beim Start der Kamera stockt das Bild kurz:** Auf langsameren Rechnern probiert das Spiel einmal aus, ob die Handerkennung mit der Grafikkarte schneller läuft.
- **„Es kommen zu wenige Bilder deiner Hand an“:** Dann ist das Gerät für die Handerkennung zu langsam. Mit Maus, Finger oder Tastatur geht es besser.
- **Du willst sehen, was die Kamera sieht:** Bei laufender Kamera „Kamerabild zeigen“ anhaken. Ab Werk ist das Bild aus.
- **Der Browser gibt die Kamera für eine Datei nicht frei:** `npm start` ausführen und http://localhost:8123 öffnen.

## Was die Kamera nicht messen kann

- **Wie steil du wirfst.** Den Winkel nach oben trifft die Messung viel zu ungenau. Darum fliegt jedes Knäuel gleich steil los, egal ob du hoch oder flach schwingst.
- **Das genaue Tempo.** In nachgebildeten Würfen schwankt es um knapp ein Fünftel, die Richtung um gut 2 Grad. Bei echten Händen auf Videos waren es bis zu 5 Grad. Ein kleiner Unterschied im Tempo zählt darum halb, ein großer ganz. Von zwei Würfen, von denen einer 30 Prozent schneller ist, landet der schnellere in knapp neun von zehn Fällen weiter hinten.
- **Wie groß deine Hand ist.** Eine kleine Hand gilt als weiter weg, ihr Schwung kommt um bis zu ein Fünftel zu stark an. Das Einwerfen gleicht es aus, darum sollte sich jede Person selbst einwerfen.
- **Was außerhalb des Bilds passiert.** Lässt du los, wenn die Kamera deine Hand nicht sieht, ist es nur ein Wurf, wenn sie binnen knapp einer Sekunde offen zurückkommt.

Auch ein guter Wurf geht deshalb öfter daneben. Durchgerechnet mit diesen Fehlern trifft jemand mit ruhigem Arm im Büro mit Easy Mode etwa vier von zehn Würfen, ohne etwa zwei. In der Wartehalle und im Keller ist es deutlich schwerer.

## Was mit dem Kamerabild passiert

Es bleibt auf dem Gerät. Die Seite wertet es im Speicher aus, sichert nichts und schickt nichts weg. Steht der Hautton auf „Auto“, liest sie ihn während des Spiels aus dem Bild und vergisst ihn, wenn die Kamera ausgeht. Nur eine Stufe, die du selbst wählst, bleibt im Browser gespeichert. Ihre Sicherheitsregel (Content Security Policy) sperrt Abrufe ins Netz, und die Browserprüfung zählt nach, dass es keine gibt. WebRTC und das Öffnen anderer Seiten kann so eine Regel nicht sperren, beides kommt im Code nicht vor. Ton wird nicht angefordert. Sobald du den Tab wechselst, geht die Kamera aus.

## Bauen und prüfen

```
npm ci --ignore-scripts
npm run build      # erzeugt index.html
npm test           # Flugbahn, Regeln, Gesten, Haltung der Hand, Hautton
npx playwright install chromium firefox webkit   # einmalig für die Browserprüfung
npm run test:ui    # Chromium, Firefox, WebKit mit nachgestellter Kamera
```

| Datei | Inhalt |
|---|---|
| `src/raum.js` | Maße der Räume, Umrechnung von Metern ins Bild |
| `src/flug.js` | Flug, Luftstrahl, Abprallen, Treffer |
| `src/spiel.js` | Serie, Rekord, Wind je Wurf |
| `src/bild.js` | zeichnet Tisch, Hand, Knäuel, Schatten, Ventilator, Luftstrahl und Flugbahn über die Räume |
| `src/hand.js`, `src/kamera.js` | Kamera und Handerkennung |
| `src/gesture.js` | greifen, halten, schwingen, loslassen |
| `src/gleiten.js` | wie die gezeichnete Hand der erkannten folgt |
| `src/handpose.js` | aus den 21 Handpunkten die Haltung des Handmodells |
| `src/handbild.js` | zeichnet Hand und Ärmel mit WebGL |
| `src/haut.js` | Hautton aus dem Kamerabild |
| `src/grafik.js` | ob der Browser eine Grafikkarte nutzt |
| `src/schwung.js` | vom Schwung zu Kraft und Richtung, Einwerfen, Rückmeldung |
| `src/app.js` | Oberfläche |
| `raum/` | die gerechneten Bilder |
| `modell/hand/` | Handmodell mit Texturen für Haut und Ärmel |
| `scripts/hand.mjs` | macht aus `modell/hand/hand.glb` die Module fürs Spiel |

### Die Bilder

Räume, Tische, Ventilator und Papier sind mit Blender gerechnet, alles aus eigener Geometrie und eigenen Materialien. Die Kamera benutzt die Maße aus `src/raum.js`, deshalb passt das fliegende Knäuel zum Bild.

Die Hand ist kein fertiges Bild, sie wird beim Spielen in 3D gezeichnet und nimmt die Haltung deiner echten an. Ihre Grundform ist ein freies Modell aus den WebXR Input Profiles, in Blender verfeinert und um Unterarm und Ärmel ergänzt. Auch die Texturen für Haut und Stoff kommen von dort.

Die fertigen Bilder und das Handmodell liegen bei, zum Spielen und Bauen braucht niemand Blender. Die Blender-Skripte dahinter sind nicht Teil dieses Repositories.

### Was geprüft ist und was nicht

Die Browserprüfung schwingt Handfotos aus den MediaPipe-Testdaten durch das Kamerabild, lässt die echte Erkennung mitlesen und wirft so Knäuel in den Eimer. Die Schwellen fürs Greifen und Werfen sind an Bewegungen echter Hände aus frei lizenzierten Videos abgeglichen. An denselben Aufnahmen ist gemessen, wie stark die erkannten Handpunkte zittern. Daraus stammen die Zahlen im Abschnitt „Was die Kamera nicht messen kann“.

Auf echten Telefonen und bei schlechtem Licht ist das Spiel noch nicht ausprobiert.

Die Handerkennung bleibt bei MediaPipe 0.10.35, weil die Bibliothek ab Fassung 1.x Nutzungsdaten an Google schickt. `scripts/build.mjs` bricht ab, wenn dieser Teil auftaucht.

Fremde Bestandteile stehen in [LIZENZEN.md](LIZENZEN.md).
