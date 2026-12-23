# Fremde Bestandteile

| Teil | Fassung | Lizenz | Quelle |
|---|---|---|---|
| MediaPipe Tasks Vision | 0.10.35 | Apache 2.0 | https://www.npmjs.com/package/@mediapipe/tasks-vision |
| Hand Landmarker, Modell | float16/1 | Apache 2.0 laut Modellkarte | https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task |
| Handmodell „generic-hand“ aus @webxr-input-profiles/assets | 1.0.20 | MIT, Copyright 2019 Amazon | https://www.npmjs.com/package/@webxr-input-profiles/assets |

Tasks Vision und Hand Landmarker stammen von „The MediaPipe Authors“ und stecken in `index.html`: WebAssembly-Teil und Modell unverändert, das JavaScript beim Bau mit esbuild zusammengefasst und verkleinert.

Im WebAssembly-Teil stecken weitere Bibliotheken, die das npm-Paket nicht auflistet. Erkennbar an ihren Spuren in der Datei sind TensorFlow Lite, ML Drift, Abseil, ruy, gemmlowp, FlatBuffers, SentencePiece, OpenCV, Protocol Buffers, XNNPACK, Eigen und die Emscripten-Laufzeit. Deren Hinweise und die ihrer üblichen Unterbauten stehen in `modell/HINWEISE.txt`, der Apache-Text in `modell/LICENSE-2.0.txt`. Beides ist auch im Spiel unter „Datenschutz und Lizenzen“ zu lesen.

SHA-256 des Modells: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Der Bau bricht bei einer anderen Datei ab.

Die Hand im Raum beruht auf der rechten Hand aus dem Paket von Amazon (`right.glb`, SHA-256 `291790c14f7f88a7f9bd35330c47392ed8e8d395ae6728f4bb7089f1bc1f2b96`). Sie wurde in Blender feiner unterteilt und umgeformt, ein Unterarm mit Hemdsärmel kam dazu, die Texturen für Haut und Stoff sind dort gerechnet. Das Ergebnis liegt in `modell/hand/` und steckt in `index.html`. Der MIT-Text steht in `modell/HINWEISE.txt`. Die unveränderte Vorlage liegt nicht bei.

Nur für die Prüfung lädt `tests/ui.mjs` zwei Handfotos aus den MediaPipe-Testdaten nach `tests/bilder/`. Sie gehören nicht zum Projekt und werden nicht mitgegeben.

Die Raumbilder und Tischbilder in `raum/` sind mit Blender 5.3.1 gerechnet. Fremde Modelle oder Texturen stecken in keinem davon. Blender selbst (GPL 3) und die Skripte für die Bilder liegen nicht bei. Gerechnete Bilder gehören laut blender.org dem, der sie macht.

Papier in einen Eimer zu werfen ist ein altes Bürospiel. Code, Raumbilder und Texte sind hier neu entstanden, die Hand auf der genannten Grundlage.
