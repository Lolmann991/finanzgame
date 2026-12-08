# Finanzkanzlei

Eine Wirtschaftssimulation im Browser: Du übernimmst eine kleine Finanzkanzlei in Manhattan und baust sie mit Börsenhandel, Kontakten und Informationen aus. Insidertipps bringen viel Geld, aber die Finanzaufsicht schaut zu.

Spielen: https://lolmann991.github.io/finanzgame/

## Stand: Version 1.0, alle sechs Phasen fertig

Phase 1, Kern-Schleife:

- Börse mit 12 fiktiven Firmen in 6 Branchen, Kurse aus Kennzahlen, Nachrichten und Marktstimmung
- Pausierbare Echtzeit: 1 Handelstag = 60 Sekunden bei 1x, Tempo 2x und 4x
- Handel: Kauf, Verkauf, Leerverkauf, Limit, Stop-Loss, Take-Profit, Hebel bis 2x mit Margin Call
- 20 Kontakte mit Beziehungswert, Vorlieben und Gefallen; Treffen, Tipps erbitten oder kaufen
- Insider-Tipps mit Glaubwürdigkeit und Ablaufdatum, auch falsche Tipps von Rivalen
- Verdachtswert 0–100 mit vier Stufen; bei 100 folgt die Anklage (ab Phase 3 mit Prozess)
- Geführte erste Spielwoche, Autosave im Browser, Export und Import als Datei

Phase 2, Kanzlei und Menschen:

- Fünf Stufen von der Boutique bis zum Imperium, Aufstieg mit Umzug, Miete und Platz für mehr Personal
- Zwei Rufwerte: öffentlicher Ruf und Ruf im Hinterzimmer
- Personal in sechs Rollen (Trader, Analyst, Netzwerker, Sanierer, Anwalt, Compliance) mit Können, Eigenschaften, Macken, Gehalt und Loyalität. Unzufriedene kündigen, wer zu viel weiß, redet vielleicht
- Mandate: Gutachten, Sanierungen, Übernahmeberatung und diskrete Geschäfte, mit Interessenkonflikten und Insiderwissen
- Investoren mit vier Profilen und Mindestrendite, Höchstbetrag je nach Ruf (50.000 $ bis 20 Mio. $), 20 % Erfolgsprovision über dem Höchststand, Monatsberichte, Nachschuss oder Abzug
- Gespräche als Verhandlung: drei Runden, fünf Antwortarten, Verhandlungsbalken. Übertreibungen werden als Lüge gespeichert und können später auffliegen
- Alte Spielstände aus Phase 1 werden beim Laden automatisch hochgestuft

Phase 3, Krisen, Rivalen, Justiz:

- Neue Märkte: 3 Anleihen mit täglichem Kupon, 4 Rohstoffe und 3 Währungspaare. Sie pendeln langfristig um ihren Normalwert
- 12 Marktkrisen (Bankenpanik, Ölschock, Rezession …) mit Vorwarnung, eigener Kursdynamik und anschließender Erholung
- 56 Zwischenfälle mit Entscheidung per Mail, dazu über 100 Schlagzeilen, Gerüchte und falsche Tipps (über 200 Ereignisse insgesamt)
- Krisenmarkt (Taste T): Firmen mit geschönten Zahlen, Due Diligence, Kauf oder Angebot, sieben Sanierungsmaßnahmen (eine davon illegal), Verkauf an Käufer
- Drei rivalisierende Kanzleien mit eigenem Ziel: Der Trader greift große Positionen an, die alte Schule wirbt Mandate und Leute ab, der Hai schwärzt dich an. Rangliste, Gerüchte, Abendessen, Meldung bei der Aufsicht
- Ermittlung, Anklage und Prozess mit drei Verhandlungstagen: Staranwälte, Schweigen, Kooperation, Zeugen beeinflussen, Vergleich. Nach einer Verurteilung übernimmt ein Nachfolger, nach der zweiten ist Schluss
- Balancing-Läufe mit sechs Bot-Strategien über je ein Spieljahr (`src/sim/balance.test.ts`): keine Strategie gewinnt immer

Phase 4, Karriere, Offshore, Medien:

- Karriere in fünf Kapiteln (Pearl Street bis Park Avenue) mit Zielen und Tagebuch (Taste C)
- Enden: zwei gute (Sauberer Ruhestand, Legende der Wall Street), zwei zwiespältige (Der Strippenzieher, Abgang in die Karibik) und drei Abstürze (Bankrott, Lizenz entzogen, Ausgebrannt). Nach einem guten oder zwiespältigen Ende geht es im offenen Spiel weiter
- Offshore ab dem Investmenthaus (Taste O): seltene Angebote von 50 Mio. $ bis 200 Mrd. $, Provision und Verdacht nach der Tabelle aus dem Konzept, Tarnung über Briefkastenfirmen, Datenlecks, eigenes Nummernkonto
- Eigene Medien ab der Kanzlei (Taste G): Newsletter, Social-Media-Kanal, Wirtschaftszeitung und TV-Sender mit Reichweite und Glaubwürdigkeit. Berichte bewegen Kurse, schaden Rivalen oder polieren den Ruf; Kursmanipulation fällt auf, Redakteure packen aus, Rivalen schreiben zurück
- Privatleben (Taste L): Sportwagen bis Yacht, Stress mit Zusammenbruch, Familie mit Scheidung, Presseinteresse, freie Wochenenden und Urlaub
- Schwierigkeit Leicht, Normal oder Hart beim Spielstart, später im Fenster Karriere umstellbar
- Zehn neue Zwischenfälle rund um Familie, Presse und Medien

Phase 5, 3D-Büro und neue Märkte:

- Chefbüro in 3D (Three.js): Blick vom Schreibtisch auf die Skyline, Tageszeit und Jahreszeit bestimmen das Licht, abends gehen die Fenster der Hochhäuser an. Klick auf den Bildschirm oder Enter zoomt an den Schreibtisch, die Taste Z oder „Büro“ in der Menüleiste zurück
- Mit jeder Ausbaustufe zieht die Kanzlei höher: von der 4. Etage in der Pearl Street bis zur 78. Etage an der Park Avenue
- Erfundene Arbeitsgeräte: Lumen Book 14 (drei Programme gleichzeitig), Lumen Studio 32 (sechs) und Lumen Trading Wall (drei Bildschirme mit Kursleiste, ohne Grenze)
- Einrichtung modern oder klassisch, dazu Zimmerpflanze, Globus-Bar und Gemälde, die ein wenig Stress nehmen
- Gezeichnete Porträts für Kontakte, Bewerber, Personal, Investoren und Rivalen, aus dem Namen abgeleitet
- Standbilder für Ereignisse (Gala, Yacht, Presse, Familie, Durchsuchung, Gericht und mehr), den Prozess und alle Enden
- Krypto: Quarkcoin, Halyard und Mooncat, deutlich wilder als Aktien, mit eigenen Krisen (Kryptowinter, Kryptofieber)
- Optionen ab der Kanzlei: Calls und Puts auf Aktien mit 10, 30 oder 60 Tagen Laufzeit, bewertet nach Black-Scholes, Abrechnung in bar. Die Aufsicht wertet Optionen vor Meldungen als besonders verdächtig
- Leistung: Three.js wird erst im Büro nachgeladen, gerendert wird nur bei Bewegung oder Änderung (etwa 50 Draw-Calls, 30.000 Dreiecke)

Phase 6, Musik, Tastatur und Feinschliff:

- Musik, die live im Browser entsteht (WebAudio, keine Audiodateien): ruhiger Groove am Handelstag, gedämpft in der Pause, düster bei Ermittlungen, Prozess oder Krise, eigene Stimmung im Startbildschirm
- Klänge für Fenster, Meldungen, neue Mails, steigenden Verdacht, Aufstieg und Absturz
- Einstellungen (Taste S): Lautstärke für Musik und Klänge, Ton an oder aus (Taste U), Ansicht beim Laden. Sie gelten für den Browser und stecken nicht im Spielstand
- Hilfe (Taste H) mit allen Tastenkürzeln und den Grundregeln
- Volle Tastatursteuerung: W wechselt zwischen offenen Fenstern, Tab bleibt in Gesprächen und im Gericht, Ziffern 1–9 wählen Antworten, Pfeiltasten blättern durch die Kursliste
- Balancing: Miete, Gehälter, Medien und Honorare laufen über den eigenen Anteil am Fonds, Investoren tragen nur die Anlageergebnisse und zahlen 2 % Verwaltungsgebühr. Ist das eigene Kapital aufgebraucht, bleiben zehn Handelstage bis zum Bankrott. Ruf wächst langsamer, Investoren sind geduldiger, Mandate zahlen am Anfang mehr. Breit gestreute Käufe ohne Wissen gelten nicht mehr als Insiderhandel
- Fehlerbehebung: Wer am Tag der Mandatsannahme eine Position auflöst, gilt nicht mehr als Insider; Medienberichte über nicht vorhandene Rivalen stürzen nicht mehr ab. Ein Zufallstest spielt sechs Partien mit wilden Aktionen und prüft auf ungültige Zahlen

Tastatur: Leertaste pausiert, 1–3 ändern das Tempo, B/D/K/M/N/R/F/P/A/I/T/G/O/L/C/E öffnen die Programme, S die Einstellungen, H die Hilfe, U schaltet den Ton, W wechselt das Fenster, Esc schließt das oberste Fenster, Z wechselt zwischen Büro und Bildschirm.

## Entwickeln

```bash
npm install
npm run dev     # lokaler Server
npm test        # Tests der Simulation
npm run build   # baut nach docs/
```

Aufbau:

- `src/sim/` Simulationskern in reinem TypeScript, ohne Oberfläche und mit festem Zufallsstartwert testbar
- `src/data/` Firmen, Kontakte, Ereignisse, Personen und Gesprächstexte als JSON
- `src/ui/` Oberfläche in React: Desktop, Fenster und Programme im Monitor
- `src/ui/office/` das 3D-Büro mit Three.js
- `src/ui/art/` gezeichnete Porträts und Standbilder als SVG
- `app/index.html` Einstiegsdatei für die Entwicklung
- `docs/` das fertig gebaute Spiel, wird mit eingecheckt
- `umfrage/` die Umfrage zu Konzept und Technik

## Veröffentlichen auf GitHub Pages (ohne GitHub Actions)

1. `npm run build` baut das Spiel nach `docs/`.
2. `docs/` mit committen und nach `main` pushen.
3. Einmalig im Repo unter Settings → Pages: Source „Deploy from a branch“, Branch `main`, Ordner `/docs` oder `/ (root)`. Beides funktioniert; bei `/ (root)` leitet die `index.html` automatisch nach `docs/` weiter.

## Spielstand

Das Spiel speichert automatisch im Browser (localStorage, dazu IndexedDB als Reserve): viermal pro Spieltag, nach jeder Aktion und beim Schließen des Tabs. Der Stand gilt nur für diesen Browser auf diesem Gerät. Über „Exportieren“ in der Menüleiste oder auf dem Startbildschirm lädt man ihn als JSON-Datei herunter, über „Spielstand importieren“ wieder hoch.

Alle Firmen, Personen und Behörden im Spiel sind erfunden.
