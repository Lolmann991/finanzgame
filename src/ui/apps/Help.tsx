import { APPS } from '../Desktop';

const GLOBAL: [string, string][] = [
  ['Leertaste', 'Pause an oder aus'],
  ['1, 2, 3', 'Tempo einfach, doppelt, vierfach'],
  ['W', 'Zum nächsten offenen Fenster wechseln'],
  ['Esc', 'Oberstes Fenster schließen'],
  ['Z', 'Ins Büro schauen; im Büro mit Enter, Z oder Esc zurück an den Bildschirm'],
  ['U', 'Ton an oder aus'],
  ['S', 'Einstellungen'],
  ['H', 'Diese Hilfe'],
  ['Tab, Umschalt+Tab', 'Durch Knöpfe und Felder springen, Enter oder Leertaste löst aus'],
  ['Pfeil hoch, runter', 'In der Kursliste der Börse den Wert wechseln'],
  ['1 bis 9', 'Im Gespräch und vor Gericht eine Antwort wählen'],
];

/** Alle Tastenkürzel auf einen Blick, dazu ein paar Grundregeln. */
export function Help() {
  const apps = APPS.filter((a) => a.id !== 'help' && a.id !== 'settings');
  return (
    <div className="pad help">
      <h2>Hilfe und Tastenkürzel</h2>
      <p className="muted small">Das ganze Spiel lässt sich mit der Tastatur bedienen. Kürzel wirken nicht, während du in ein Feld tippst.</p>
      <h3>Allgemein</h3>
      <dl className="keys">
        {GLOBAL.map(([k, v]) => (
          <div key={k}>
            <dt><kbd>{k}</kbd></dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>Programme</h3>
      <dl className="keys cols">
        {apps.map((a) => (
          <div key={a.id}>
            <dt><kbd>{a.key.toUpperCase()}</kbd></dt>
            <dd>{a.title}</dd>
          </div>
        ))}
      </dl>
      <h3>Grundregeln</h3>
      <ul className="small help-rules">
        <li>Ein Handelstag hat 60 Ticks. Bei Tempo 1 dauert er eine Minute.</li>
        <li>Miete, Gehälter, Medien und Honorare laufen über deinen eigenen Anteil am Fonds. Investoren tragen nur Gewinne und Verluste aus Anlagen.</li>
        <li>Ist dein eigenes Kapital aufgebraucht, hast du zehn Handelstage Zeit. Danach ist die Kanzlei bankrott.</li>
        <li>Wer kurz vor einer Meldung gezielt passend handelt, fällt der Aufsicht auf. Tipps und Mandate machen das viel verdächtiger.</li>
        <li>Das Spiel speichert automatisch im Browser. Über die Menüleiste kannst du den Stand als Datei exportieren.</li>
      </ul>
    </div>
  );
}
