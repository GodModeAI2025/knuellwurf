# Projektauftrag für Knüllwurf

Wirf das Knäuel trotz Seitenwind in den Korb. Zeige beim Ausholen die Richtung und beim Loslassen den gemessenen Schwung. Erhalte Regeln, Spielstände und vorhandene Spielarten. Nutze die bestehende Darstellung und Eingabesteuerung. Zeige die nächste Aktion vor dem Auslösen und gib nach der Eingabe eine sichtbare Rückmeldung. Prüfe Handbewegung, Zeigereingabe und Tastatur getrennt. Behalte die Kalibrierung der Kamera bei.

## Bedienung

Pfeile zielen · Leertaste werfen · mit der Maus nach oben wischen

Das Knäuel greifen, nach oben wischen und in der Bewegung loslassen. Die goldenen Pfeile helfen im Easy Mode gegen den Wind.

## Was sich im Spiel gezeigt hat

Die Anzeige und der Abwurf verwenden dieselbe Auswertung der letzten Bewegung. Die Handkamera bleibt separat kalibriert. Eine abgebrochene Geste oder ein Fokusverlust löst keinen Wurf aus.

Der Korbrand fängt Licht. Beim Wischen zeigt der weiße Pfeil die Richtung. Der Ring stellt die Geschwindigkeit der goldenen Zielmarke gegenüber.

## Wiederholbare Prüfung

Mit gleicher Richtung langsam und schnell wischen, dann die seitliche Komponente ändern. Treffer und Fehlwurf prüfen. Einen Wisch abbrechen und mit der Tastatur erneut werfen.

Mit eingerichteter Testumgebung laufen `npm test`, `npm run test:ui`. Die [Architektur](docs/ARCHITEKTUR.md) nennt die verwendeten Bausteine und die Grenzen der Prüfung.

## Bildvergleich

Bild 4 von 12 im selben Ablauf. [Spielszene als GIF ansehen](bilder/spiel.gif).

| Vorher | Nachher |
| --- | --- |
| ![Knüllwurf vor der Änderung](bilder/steuerung-vorher.jpg) | ![Knüllwurf nach der Änderung](bilder/steuerung-nachher.jpg) |
