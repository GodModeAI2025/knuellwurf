# Architektur von Knüllwurf

## Grafik und Steuerung · 26. Dezember 2026

MediaPipe liefert bei eingeschalteter Kamera die Handpunkte. Bewegung, Auswertung und Rückmeldung bleiben getrennt. Für die automatisierte Kameraprüfung dienen reproduzierbare Bildfolgen. Ein echter Wurf vor einer Gerätekamera bleibt eine eigene Prüfung.

Die Anzeige und der Abwurf verwenden dieselbe Auswertung der letzten Bewegung. Die Handkamera bleibt separat kalibriert. Eine abgebrochene Geste oder ein Fokusverlust löst keinen Wurf aus.

Die Umsetzung liegt in [`src/schwung.js`](../src/schwung.js), [`src/app.js`](../src/app.js), [`src/grafik.js`](../src/grafik.js).

Die [Vergleichsbilder und die Prüfschritte](../PROMPT.md#bildvergleich) gehören zur Dokumentation. Das Spiel lädt das GIF nie. Die Tests öffneten die HTML-Datei lokal und über HTTP in Chromium, Firefox und WebKit. Die schmale Ansicht ist eine Simulation.

Die Hinweise aus [Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) und [GameDev Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) wurden für die Reihenfolge der Prüfung genutzt. Erst eine Spielaktion ausführen, dann Eingabe und Rückmeldung getrennt beurteilen. Die vorhandenen Browserprüfungen übernehmen die Wiederholung. Dafür braucht die Spielseite keinen zusätzlichen Dienst.
