# Aspekte Beruf Lernkarten

Eine vollständig statische Lernkarten-App für den Wortschatz aus **Aspekte Beruf B2** und **Aspekte Beruf B1/B2 – Brückenelement**.

## Inhalt

- 1.126 quellengeprüfte Lernkarten aus 2 Büchern und 14 Kapiteln
- Deutsch, Englisch und Urdu
- Wortart, Artikel, Plural, Präposition, Kasus/Hilfsverb und CEFR-Niveau
- Kollokationen und Beispielsätze
- Eigene Übersetzungsschaltflächen für Kollokationen und Beispielsätze (Deutsch → Englisch über Google Translate)
- Buch- und kapitelweises Lernen mit einklappbarer Navigation sowie Gesamtstapel
- Filter für offene, neue, zu übende, erledigte, beherrschte und favorisierte Karten
- Erledigte Wörter verschwinden automatisch aus dem normalen Lernstapel und können über „Erledigt“ wieder aufgenommen werden
- Vollständiger Testbereich mit deutscher Wortauswahl, Bedeutungsauswahl, Hörtest, Grammatik und Bedeutungsabfrage
- Flexible Bewertung mit „Richtig“, „Fast richtig“ und „Falsch“, Testverlauf, Bestwert, Fehlerwiederholung und optionaler Rückgabe fast richtiger Karten an „Noch üben“
- Getrennter, testbasierter Status „Beherrscht“: drei exakt richtige Antworten an verschiedenen Tagen, mindestens zwei Testarten, die letzten zwei Antworten richtig und bei Nomen ein bestätigter Artikel
- Fällige Wiederholungen nach einem 1-, 3-, 7-, 14- und 30-Tage-Plan; falsche Antworten setzen den Nachweis zurück und verschieben das Wort automatisch zu „Noch üben“
- Suchbare Wortliste
- Einheitliche, vorab erzeugte deutsche Aussprache mit der klaren männlichen Neuralstimme `de-DE-ConradNeural`
- Dieselbe Aussprache auf iPhone, Android und Desktop, unabhängig von installierten Systemstimmen; bereits abgespielte Dateien werden offline zwischengespeichert
- Sichtbares Fortschritts-Dashboard sowie lokale Speicherung von Lern- und Testergebnissen mit JSON-Sicherung und -Wiederherstellung
- Responsive Darstellung mit automatischem System-Farbschema (farbig/hell oder dunkel)
- Installierbare Progressive Web App (PWA) mit App-Logo und Offline-Nutzung

Die App benötigt keinen Server und keine Datenbank. Der Lernfortschritt bleibt im `localStorage` des jeweiligen Browsers.
Die Übersetzungsschaltflächen öffnen Google Translate und benötigen deshalb eine Internetverbindung.

## Lokal öffnen

Du kannst `index.html` direkt doppelklicken. Für Installation und Offline-Nutzung muss die App jedoch über HTTPS oder `localhost` geladen werden. Starte dafür im App-Ordner einen lokalen Webserver:

```bash
python3 -m http.server 8000
```

Danach öffnest du `http://localhost:8000`.

## Als App installieren

Beim ersten Start kannst du eine Sprache auswählen oder direkt weiterlernen. Die Installationshilfe erscheint auf Deutsch und in der gewählten Sprache. Die Lernkarten zeigen die Bedeutung in dieser Sprache, wenn eine Übersetzung vorhanden ist, und sonst auf Englisch. Du kannst die Sprache später über **Sprache & Installation** im Seitenmenü ändern. Die Wahl wird in diesem Browser gespeichert und ändert den Lernfortschritt nicht.

Ohne gespeicherte Kapitelauswahl startet die App mit Einheit 1 von **Fokus Deutsch C1**.
Ein einmaliger Hinweis erklärt danach, wie man im Seitenmenü Sprache, Buch und Kapitel wechselt.

Auf iPhone und iPad verwendest du in Safari **Teilen → Zum Home-Bildschirm**. Auf Android nutzt du das Installationsmenü in Chrome oder die direkte Installationsschaltfläche, sofern der Browser sie anbietet.

Nach dem ersten vollständigen Online-Aufruf stehen die Lernkarten auch offline zur Verfügung. GitHub Pages liefert die App automatisch über HTTPS aus und unterstützt diese Funktionen ohne zusätzlichen Server.

## Sprachen für Kartenbedeutungen

Neben den englischen Bedeutungen enthält `data/card-meanings.js` zusätzliche Offline-Lernübersetzungen für Urdu, Hindi, Ukrainisch, Russisch, Persisch, Portugiesisch (Brasilien), vereinfachtes Chinesisch und Deutsch. Vorhandene Urdu-Texte und redaktionelle Kartenübersetzungen haben Vorrang. Wo keine geeignete Übersetzung verfügbar ist, bleibt der englische Eintrag sichtbar. Die automatische Übersetzung ist als Lernhilfe gekennzeichnet; sie ist nicht einzeln redaktionell geprüft. Die Sprache der Aufgaben und Bewertung im Test ändert sich dadurch nicht.

Die zusätzlichen Bedeutungen werden lokal aus den englischen Glossen mit [M2M100](https://huggingface.co/facebook/m2m100_418M) erstellt. Die App enthält keine Modellgewichte und übermittelt keine Texte an einen Online-Übersetzungsdienst. Zum Neuaufbau kann `scripts/build_card_meanings.py` mit einem [konvertierten CTranslate2-Modell](https://huggingface.co/jncraton/m2m100_418M-ct2-int8) und einem lokalen Cache-Ordner ausgeführt werden. Erforderliche Python-Pakete: `ctranslate2`, `sentencepiece` und `opencc-python-reimplemented`. Gezielt korrigierte Bedeutungen werden in `scripts/card-meaning-overrides.txt` gepflegt.

Zur Datenprüfung: `node scripts/audit_app_data.cjs` prüft Buch- und Kapitelzuordnungen, Karten-IDs, Beispielsätze, vorhandene Audiodateien sowie den PWA-Cache. `python3 scripts/audit_card_meanings.py` meldet die Übersetzungsabdeckung pro Sprache und prüft die englischen Fallbacks.

## Kostenlos auf GitHub Pages veröffentlichen

1. Erstelle auf [github.com/new](https://github.com/new) ein öffentliches Repository, zum Beispiel `beruf-b2-lernkarten`.
2. Lade **den Inhalt dieses Ordners** in das Stammverzeichnis des Repositorys hoch. `index.html` muss direkt im Repository liegen.
3. Öffne im Repository **Settings → Pages**.
4. Wähle unter **Build and deployment** die Option **Deploy from a branch**.
5. Wähle den Branch `main`, den Ordner `/ (root)` und klicke **Save**.
6. Nach ein bis zwei Minuten erscheint dort die kostenlose Adresse, normalerweise:

   `https://DEIN-BENUTZERNAME.github.io/beruf-b2-lernkarten/`

## Veröffentlichung mit Git im Terminal

Führe diese Befehle im App-Ordner aus, nachdem du das leere GitHub-Repository erstellt hast:

```bash
git init
git add .
git commit -m "Add Beruf B2 flashcard app"
git branch -M main
git remote add origin https://github.com/DEIN-BENUTZERNAME/beruf-b2-lernkarten.git
git push -u origin main
```

Aktiviere anschließend GitHub Pages wie oben beschrieben.

## Wortschatz aktualisieren

Die App-Daten wurden aus `Aspekte_Beruf_B2_Complete_Vocabulary.xlsx` und `Aspekte_Beruf_B1_B2_Brueckenelement_Complete_Vocabulary.xlsx` erzeugt. Nach Änderungen an den Arbeitsmappen kann im übergeordneten Projektordner das kombinierte Exportscript erneut ausgeführt werden:

```bash
/Users/lisafetzer/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node work_vocab_b1b2/export_combined_flashcard_data.mjs
```

Danach `data/vocabulary.js` und die Excel-Datei unter `assets/` erneut zu GitHub hochladen.

## Fokus Deutsch C1

`data/fokus-vocabulary.js` enthält den lokalen Import der zweiten Auflage. Die Buchnavigation zeigt zwölf Einheiten und den Bereich **Extras**, der Stationen 1–4 bündelt. Jede Fokus-Karte erscheint einmal. Die erste reguläre Einheit hat Vorrang vor den Extras. Weitere Fundstellen bleiben in den Quelldaten erhalten. Zusammengeführte Karten-IDs werden beim Laden des Lernfortschritts auf die verbleibende Karte übertragen.

Quellenhinweise stehen unter **Hilfe → Quellen zur aktuellen Karte**, nicht auf der Lernkarte. Beispiele aus dem Kurs- und Übungsbuch tragen dort die gedruckte Seitenzahl. Weitere Belege stammen aus den Cornelsen-Hörtexten und Übungsbuchlösungen der zweiten Auflage, aus Ding und aus dem [Tatoeba-Korpus](https://en.wiki.tatoeba.org/articles/show/using-the-tatoeba-corpus). Für Tatoeba nennt die App den Autor und verlinkt auf den Satz (CC BY 2.0 FR). Redaktionell erstellte und automatisch vorgeschlagene Übungssätze sind in den Quellenhinweisen gekennzeichnet. Bei Karten ohne Aufnahme steht der Hörtest für diese Karte nicht zur Verfügung.

Wörterbuchglossen und Teile der Wortverbindungen stammen aus dem deutsch-englischen Wörterbuch von Frank Richter, Ding 1.9, TU Chemnitz (GPL Version 2 oder später, siehe `data/DING-COPYING.txt`). Weitere Bedeutungen und Flexionsformen stammen aus dem englischen Wiktionary über [Kaikki/Wiktextract](https://kaikki.org/dictionary/German/) und sind mit dem jeweiligen [Wiktionary-Eintrag](https://en.wiktionary.org/wiki/Wiktionary:Copyrights) verknüpft (CC BY-SA). Redaktionelle Korrekturen stehen in `scripts/fokus-editorial.txt` und `scripts/fokus-reviewed.txt`. Automatisch vorgeschlagene englische Bedeutungen sind als Entwurf gekennzeichnet und von Bedeutungstests ausgenommen. Unbekannte CEFR-Stufen bleiben leer.

Der Import lässt sich mit `scripts/import_fokus.py` aus dem Scan-JSON, dem Originalarchiv von Ding 1.9, der PDF-Textschicht als seitenweises JSON und den deutschen Lemmatisierungsdaten wiederholen. Die anschließenden Wörterbuch- und Korpusabgleiche erfolgen mit `scripts/enrich_fokus.py`, der Import der redaktionellen Korrekturen mit `scripts/merge_fokus_review.py`. Nachgeprüfte Belege stehen in `scripts/fokus-source-examples.txt`. Die Ergänzungen zu den Einheiten 6–12 und Extras stehen in `scripts/fokus-final-review.txt`; eigens geschriebene Sätze erscheinen als Übungssätze, nicht als Buchbelege. `python3 scripts/audit_fokus.py --complete-through 13` prüft Karte, Satz und Lückenlösung und schlägt fehl, falls ein Beispielsatz fehlt oder eine englische Bedeutung noch als automatischer Entwurf vorliegt.

## Deutsche Audioaufnahmen

Die App verwendet feste MP3-Dateien unter `assets/audio/de-DE-ConradNeural/` und nicht mehr die wechselnden Stimmen des Betriebssystems. Nach neuen oder geänderten Lernkarten erzeugst du fehlende Dateien mit:

```bash
python3 -m pip install edge-tts
python3 scripts/generate_pronunciations.py
```

Das Script ist fortsetzbar: Bereits vollständig erzeugte Dateien werden übersprungen. Mit `--force` lassen sich alle Dateien bewusst neu erzeugen.
