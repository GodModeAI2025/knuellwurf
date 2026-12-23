# Knüllwurf

Papier zerknüllen, zielen, werfen. Die Webcam sieht deiner Hand zu, der Ventilator pustet dazwischen, und am Ende liegt das Knäuel im Eimer oder daneben.

**[Knüllwurf spielen](https://godmodeai2025.github.io/knuellwurf/)**

![Büro mit Papierkorb und Ventilator. Vorn über dem Tisch hält eine Hand das Knäuel, eine goldene Linie zeigt die Bahn in den Eimer](docs/spiel.jpg)

## Spielen

Die Seite oben öffnen oder `index.html` herunterladen und doppelklicken. Dann „Kamera an“ drücken und die Kamera im Browser freigeben. In der Datei steckt alles, auch die Handerkennung und die Bilder, deshalb ist sie knapp 20 MB groß. Du kannst sie einzeln weitergeben. Einmal geladen, braucht sie kein Internet.

1. Zeig der Kamera deine offene Hand. Sie erscheint im Raum und bewegt sich dort wie deine echte, auch nach vorn.
2. Vor dir auf dem Tisch liegt ein Knäuel. Greif hin und schließ die Hand, locker reicht.
3. Schwing den Arm zum Eimer und öffne dabei die Hand. Wohin der Schwung zeigt, dahin fliegt das Papier, und je schneller er ist, desto weiter.

Beim ersten Mal wirfst du dreimal zur Probe. Daran merkt sich das Spiel, wie schnell und in welche Richtung dein Arm von allein schwingt, danach zählt es. Öffnest du die Hand in Ruhe, fällt das Knäuel nur auf den Tisch, ohne Fehlwurf. Auch wer den Arm mit dem Knäuel sinken lässt, wirft nicht.

Ohne Kamera nimmst du es mit Maus oder Finger, wischst mit Schwung zum Eimer und lässt los. Mit der Tastatur zielen die Pfeiltasten und die Leertaste wirft.

**Wind.** Bei jedem Wurf bläst der Ventilator anders. Die Zahl über ihm sagt, wie stark, die Bänder am Gitter zeigen die Richtung. Je höher die Zahl, desto weiter musst du dagegenhalten.

**Easy Mode.** Zeigt die Linie, die trotz Wind trifft, und zieht einen fast richtigen Wurf ein Stück zur Mitte. Er ist anfangs an. Ohne ihn zählt genau, was du wirfst.

**Räume.** Büro, Wartehalle und Keller. Der Eimer steht jedes Mal weiter weg, der Wind wird stärker. Jeder Raum führt seinen eigenen Rekord, mit und ohne Easy Mode getrennt.

**Serie.** Jeder Treffer zählt eins, ein Fehlwurf setzt auf null. Der Wurf steht mit dem Loslassen fest, Neuladen rettet ihn nicht.

### Wenn es hakt

- **Würfe gehen immer zu weit, zu kurz oder zur selben Seite:** Unter „Wurf einstellen“ neu einwerfen. Das hilft auch, wenn jemand anderes spielt oder du anders sitzt.
- **Greifen oder Werfen wird falsch erkannt:** Dort gleich danach „Handbewegung sichern“. Die Datei enthält als Zahlen die Handpunkte der letzten 20 Sekunden, die Zeiten dazu, linke oder rechte Hand und was das Spiel daraus erkannt hat. Bild und Hautton sind nicht dabei. Damit lässt sich der Fehler nachstellen.
- **Die Hand im Spiel hat den falschen Hautton:** „Auto“ schätzt ihn nur grob aus dem Kamerabild. Dunkle Haut gerät dabei oft zu hell, vor allem vor grauem oder dunklem Hintergrund, denn ohne etwas Weißes im Bild lässt sich Licht nicht von Hautfarbe trennen. Bei laufender Kamera kannst du stattdessen eine von sieben Stufen wählen.
- **Statt deiner Hand erscheint ein weißer Handschuh:** Der Browser zeichnet ohne Grafikkarte, dafür ist die Hand in 3D zu aufwendig. Werfen geht genauso, die Auswahl für den Hautton fällt weg.
- **Beim Start der Kamera stockt das Bild kurz:** Auf langsameren Rechnern probiert das Spiel einmal aus, ob die Handerkennung mit der Grafikkarte schneller läuft.
- **„Es kommen zu wenige Bilder deiner Hand an“:** Dann ist das Gerät für die Handerkennung zu langsam. Mit Maus, Finger oder Tastatur geht es besser.
- **Du willst sehen, was die Kamera sieht:** Bei laufender Kamera „Kamerabild zeigen“ anhaken. Ab Werk ist das Bild aus.
- **Der Browser gibt die Kamera für eine Datei nicht frei:** `npm start` ausführen und http://localhost:8123 öffnen.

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
| `src/flug.js` | Flug, Wind, Abprallen, Treffer |
| `src/spiel.js` | Serie, Rekord, Wind je Wurf |
| `src/bild.js` | zeichnet Tisch, Hand, Knäuel, Schatten, Ventilator und Flugbahn über die Räume |
| `src/hand.js`, `src/kamera.js` | Kamera und Handerkennung |
| `src/gesture.js` | greifen, halten, schwingen, loslassen |
| `src/gleiten.js` | wie die gezeichnete Hand der erkannten folgt |
| `src/handpose.js` | aus den 21 Handpunkten die Haltung des Handmodells |
| `src/handbild.js` | zeichnet Hand und Ärmel mit WebGL |
| `src/haut.js` | Hautton aus dem Kamerabild |
| `src/grafik.js` | ob der Browser eine Grafikkarte nutzt |
| `src/schwung.js` | vom Schwung zu Kraft und Richtung, Einwerfen |
| `src/app.js` | Oberfläche |
| `raum/` | die gerechneten Bilder |
| `modell/hand/` | Handmodell mit Texturen für Haut und Ärmel |
| `scripts/hand.mjs` | macht aus `modell/hand/hand.glb` die Module fürs Spiel |

### Die Bilder

Räume, Tische, Ventilator und Papier sind mit Blender gerechnet, alles aus eigener Geometrie und eigenen Materialien. Die Kamera benutzt die Maße aus `src/raum.js`, deshalb passt das fliegende Knäuel zum Bild.

Die Hand ist kein fertiges Bild, sie wird beim Spielen in 3D gezeichnet und nimmt die Haltung deiner echten an. Ihre Grundform ist ein freies Modell aus den WebXR Input Profiles, in Blender verfeinert und um Unterarm und Ärmel ergänzt. Auch die Texturen für Haut und Stoff kommen von dort.

Die fertigen Bilder und das Handmodell liegen bei, zum Spielen und Bauen braucht niemand Blender. Die Blender-Skripte dahinter sind nicht Teil dieses Repositories.

### Was geprüft ist und was nicht

Die Browserprüfung schwingt Handfotos aus den MediaPipe-Testdaten durch das Kamerabild, lässt die echte Erkennung mitlesen und wirft so Knäuel in den Eimer. Die Schwellen fürs Greifen und Werfen sind an Bewegungen echter Hände aus frei lizenzierten Videos abgeglichen. Auf echten Telefonen und bei schlechtem Licht ist das Spiel noch nicht ausprobiert.

Die Handerkennung bleibt bei MediaPipe 0.10.35, weil die Bibliothek ab Fassung 1.x Nutzungsdaten an Google schickt. `scripts/build.mjs` bricht ab, wenn dieser Teil auftaucht.

Fremde Bestandteile stehen in [LIZENZEN.md](LIZENZEN.md).
