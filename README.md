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

Auf unterstützten Browsern erscheint oben die Schaltfläche **Installieren**. Alternativ findest du im Browsermenü **App installieren** oder **Zum Home-Bildschirm**. Auf iPhone und iPad verwendest du in Safari **Teilen → Zum Home-Bildschirm**.

Nach dem ersten vollständigen Online-Aufruf stehen die Lernkarten auch offline zur Verfügung. GitHub Pages liefert die App automatisch über HTTPS aus und unterstützt diese Funktionen ohne zusätzlichen Server.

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

## Aussprache-Dateien aktualisieren

Die App verwendet feste MP3-Dateien unter `assets/audio/de-DE-ConradNeural/` und nicht mehr die wechselnden Stimmen des Betriebssystems. Nach neuen oder geänderten Lernkarten erzeugst du fehlende Dateien mit:

```bash
python3 -m pip install edge-tts
python3 scripts/generate_pronunciations.py
```

Das Script ist fortsetzbar: Bereits vollständig erzeugte Dateien werden übersprungen. Mit `--force` lassen sich alle Dateien bewusst neu erzeugen.
