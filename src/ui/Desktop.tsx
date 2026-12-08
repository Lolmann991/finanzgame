import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { engine, sfx, useSettings, type Mood } from './audio';
import { useModal } from './useModal';
import { Help } from './apps/Help';
import { Settings } from './apps/Settings';
import { exportGame } from '../save';
import { formatClock, formatDate } from '../sim/calendar';
import { bigMoney, money, pct } from '../sim/format';
import { fundReturn, stage } from '../sim/firm';
import { LEVELS } from '../sim/suspicion';
import { stocks } from '../sim/market';
import { Trial } from './Trial';
import { equity } from '../sim/trading';
import type { GameState } from '../sim/types';
import { useGame, useStore, type AppId } from '../store';
import { Contacts } from './apps/Contacts';
import { Career } from './apps/Career';
import { Deals } from './apps/Deals';
import { Life } from './apps/Life';
import { Media } from './apps/Media';
import { Offshore } from './apps/Offshore';
import { ABSTURZ, ENDINGS, KIND_LABEL, continueOpen, summary } from '../sim/career';
import { mediaUnlocked } from '../sim/media';
import { offshoreUnlocked } from '../sim/offshore';
import { away } from '../sim/life';
import { Firm } from './apps/Firm';
import { Investors } from './apps/Investors';
import { Mandates } from './apps/Mandates';
import { Staff } from './apps/Staff';
import { DialogueView } from './Dialogue';
import { Mail } from './apps/Mail';
import { Market } from './apps/Market';
import { News } from './apps/News';
import { Portfolio } from './apps/Portfolio';
import { Risk } from './apps/Risk';
import { Tutorial } from './apps/Tutorial';
import { Icon } from './Icon';
import { Skyline } from './Skyline';
import { Window } from './Window';
import { Scene, type SceneKind } from './art/Scene';

export const APPS: { id: AppId; title: string; key: string; w: number; h: number }[] = [
  { id: 'market', title: 'Börse', key: 'b', w: 900, h: 600 },
  { id: 'portfolio', title: 'Depot', key: 'd', w: 760, h: 520 },
  { id: 'contacts', title: 'Kontakte', key: 'k', w: 820, h: 560 },
  { id: 'mail', title: 'Mail', key: 'm', w: 760, h: 520 },
  { id: 'news', title: 'Nachrichten', key: 'n', w: 520, h: 540 },
  { id: 'risk', title: 'Risiko', key: 'r', w: 520, h: 540 },
  { id: 'firm', title: 'Kanzlei', key: 'f', w: 640, h: 600 },
  { id: 'staff', title: 'Personal', key: 'p', w: 760, h: 600 },
  { id: 'mandates', title: 'Mandate', key: 'a', w: 640, h: 600 },
  { id: 'investors', title: 'Investoren', key: 'i', w: 820, h: 600 },
  { id: 'deals', title: 'Beteiligungen', key: 't', w: 760, h: 640 },
  { id: 'media', title: 'Medien', key: 'g', w: 720, h: 620 },
  { id: 'offshore', title: 'Offshore', key: 'o', w: 720, h: 600 },
  { id: 'life', title: 'Privatleben', key: 'l', w: 720, h: 640 },
  { id: 'career', title: 'Karriere', key: 'c', w: 680, h: 640 },
  { id: 'tutorial', title: 'Erste Woche', key: 'e', w: 340, h: 470 },
  { id: 'settings', title: 'Einstellungen', key: 's', w: 520, h: 520 },
  { id: 'help', title: 'Hilfe', key: 'h', w: 620, h: 620 },
];

const CONTENT: Record<AppId, () => React.JSX.Element> = {
  market: Market,
  portfolio: Portfolio,
  contacts: Contacts,
  mail: Mail,
  news: News,
  risk: Risk,
  firm: Firm,
  staff: Staff,
  mandates: Mandates,
  investors: Investors,
  deals: Deals,
  career: Career,
  media: Media,
  life: Life,
  offshore: Offshore,
  tutorial: Tutorial,
  settings: Settings,
  help: Help,
};

/** Holt ein Fenster in den Tastaturfokus, sobald es gezeichnet ist. */
function focusWindow(id: AppId | null) {
  if (!id) return;
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-win="${id}"]`)?.focus());
}

/** Musik und Klänge folgen dem Spielgeschehen. */
function useAudioDirector(g: GameState) {
  const crisis = !!g.crisis && g.day >= g.crisis.startDay && g.day < g.crisis.endDay;
  const mood: Mood = g.trial || g.gameOver || g.suspicionLevel >= 2 || crisis ? 'tense' : 'calm';
  const quiet = g.paused || !!g.dialogue;
  useEffect(() => engine.setMood(mood), [mood]);
  useEffect(() => engine.setPaused(quiet), [quiet]);
  useEffect(() => () => {
    engine.setMood('menu');
    engine.setPaused(false);
  }, []);
  const unread = g.mails.filter((m) => !m.read).length;
  const sig = { unread, level: g.suspicionLevel, stage: g.firm.stage, over: !!g.gameOver, ending: !!g.career.ending };
  const prev = useRef(sig);
  useEffect(() => {
    const p = prev.current;
    if (sig.over && !p.over) sfx('down');
    else if (sig.ending && !p.ending) sfx('up');
    else if (sig.stage > p.stage) sfx('up');
    else if (sig.level > p.level) sfx('alarm');
    else if (sig.unread > p.unread) sfx('mail');
    prev.current = sig;
  });
}

const Office3D = lazy(() => import('./office/Office3D'));

export function Desktop() {
  const g = useGame();
  const windows = useStore((s) => s.windows);
  const toasts = useStore((s) => s.toasts);
  const step = useStore((s) => s.step);
  const act = useStore((s) => s.act);
  const toggle = useStore((s) => s.toggle);
  const close = useStore((s) => s.close);
  const saveNow = useStore((s) => s.saveNow);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const deskRef = useRef<HTMLDivElement>(null);
  const [deskW, setDeskW] = useState(1200);

  // Spielschleife: speed Ticks pro Sekunde, solange nicht pausiert.
  useEffect(() => {
    if (g.paused || g.gameOver) return;
    const id = setInterval(step, 1000 / g.speed);
    return () => clearInterval(id);
  }, [g.paused, g.speed, g.gameOver, step]);

  useEffect(() => {
    const el = deskRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setDeskW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Beim Schließen oder Verlassen des Tabs sofort speichern.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') saveNow();
    };
    const onUnload = () => saveNow();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [saveNow]);

  useAudioDirector(g);

  // Wer anruft oder vor Gericht muss, holt dich an den Schreibtisch.
  const urgent = !!(g.dialogue || g.trial?.pending || (g.career.ending && !g.career.open) || g.gameOver);
  useEffect(() => {
    if (urgent && view === 'office') setView('desktop');
  }, [urgent, view, setView]);

  // Tastatursteuerung: Leertaste pausiert, 1–3 Tempo, Buchstaben öffnen Apps, Esc schließt.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Im Gespräch, vor Gericht und am Spielende gelten keine Kürzel.
      const cur = useStore.getState().game;
      if (cur?.dialogue || cur?.trial?.pending || cur?.gameOver || (cur?.career.ending && !cur.career.open)) return;
      const k = e.key.toLowerCase();
      if (e.key === ' ') {
        e.preventDefault();
        act((g) => (g.paused = !g.paused));
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        act((g) => {
          g.speed = [1, 2, 4][Number(e.key) - 1];
          g.paused = false;
        });
      } else if ((e.key === 'z' || e.key === 'Z') && useStore.getState().view === 'desktop') {
        useStore.getState().setView('office');
      } else if (e.key === 'Escape') {
        const top = [...useStore.getState().windows].sort((a, b) => b.z - a.z)[0];
        if (top) {
          close(top.id);
          const next = [...useStore.getState().windows].sort((a, b) => b.z - a.z)[0];
          focusWindow(next?.id ?? null);
        }
      } else if (k === 'w' && useStore.getState().view === 'desktop') {
        focusWindow(useStore.getState().cycle());
      } else if (k === 'u') {
        const s = useSettings.getState();
        s.set({ muted: !s.muted });
        useStore.getState().toast(s.muted ? 'Ton an.' : 'Ton aus.');
      } else {
        const app = APPS.find((a) => a.key === k);
        if (app) {
          if (useStore.getState().view === 'office') {
            useStore.getState().setView('desktop');
            useStore.getState().open(app.id);
            focusWindow(app.id);
          } else {
            toggle(app.id);
            if (useStore.getState().windows.some((w) => w.id === app.id)) focusWindow(app.id);
          }
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, toggle, close]);

  const unread = g.mails.filter((m) => !m.read).length;
  const offers = g.mandates.filter((m) => m.status === 'angebot').length;
  const prospects = g.investors.filter((i) => i.status === 'interessent' && i.retryDay <= g.day).length;
  const unhappy = g.staff.filter((e) => e.loyalty < 30).length;
  const dealNews = g.ventures.filter((v) => v.exitOffer || (v.status === 'markt' && v.dd === 'fertig')).length;
  const eq = equity(g);

  return (
    <div className="desktop-root">
      <MenuBar />
      <Ticker />
      <div className="desk" ref={deskRef}>
        <Skyline />
        {windows.map((w) => {
          const app = APPS.find((a) => a.id === w.id)!;
          const Content = CONTENT[w.id];
          return (
            <Window key={w.id} win={w} title={app.title} width={app.w} height={app.h} deskWidth={deskW}>
              <Content />
            </Window>
          );
        })}
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.ok ? '' : 'bad'}`}>
              {t.text}
            </div>
          ))}
        </div>
        {g.dialogue && !g.gameOver && <DialogueView />}
        {g.trial?.pending && !g.dialogue && !g.career.ending && <Trial />}
        {g.career.ending && !g.career.open && !g.gameOver && <EndingScreen />}
        {g.gameOver && <GameOver />}
      </div>
      <nav className="dock" aria-label="Programme">
        {APPS.filter((a) => visible(g, a.id)).map((a) => (
          <button
            key={a.id}
            className={`dock-item ${windows.some((w) => w.id === a.id) ? 'open' : ''}`}
            onClick={() => toggle(a.id)}
            title={`${a.title} (Taste ${a.key.toUpperCase()})`}
          >
            <Icon name={a.id} />
            <span>{a.title}</span>
            {a.id === 'mail' && unread > 0 && <b className="badge">{unread}</b>}
            {a.id === 'risk' && g.suspicionLevel > 0 && <b className="badge warn">{Math.round(g.suspicion)}</b>}
            {a.id === 'mandates' && offers > 0 && <b className="badge">{offers}</b>}
            {a.id === 'investors' && prospects > 0 && <b className="badge">{prospects}</b>}
            {a.id === 'deals' && dealNews > 0 && <b className="badge">{dealNews}</b>}
            {a.id === 'offshore' && g.offshore.offers.length > 0 && <b className="badge">{g.offshore.offers.length}</b>}
            {a.id === 'life' && g.life.stress >= 75 && <b className="badge warn" title="Stress">!</b>}
            {a.id === 'staff' && unhappy > 0 && <b className="badge warn" title="Unzufriedene Mitarbeiter">{unhappy}</b>}
          </button>
        ))}
      </nav>
      <span className="sr-only">Eigenkapital {money(eq)}</span>
      {view === 'office' && (
        <Suspense fallback={<div className="office3d loading">Das Büro wird geladen …</div>}>
          <Office3D />
        </Suspense>
      )}
    </div>
  );
}

function MenuBar() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const quit = useStore((s) => s.quit);
  const open = useStore((s) => s.open);
  const saveNow = useStore((s) => s.saveNow);
  const setView = useStore((s) => s.setView);
  const view = useStore((s) => s.view);
  const lastSaved = useStore((s) => s.lastSaved);
  const muted = useSettings((s) => s.muted);
  const setSound = useSettings((s) => s.set);
  const [menu, setMenu] = useState(false);
  const eq = equity(g);
  const change = fundReturn(g);
  const level = LEVELS[g.suspicionLevel];

  return (
    <header className="menubar">
      <div className="mb-left">
        <button className="mb-brand" onClick={() => setMenu(!menu)} aria-expanded={menu}>
          Finanzkanzlei
        </button>
        {menu && (
          <div className="mb-menu" onMouseLeave={() => setMenu(false)}>
            <button onClick={() => { saveNow(); exportGame(g); setMenu(false); }}>Spielstand als Datei exportieren</button>
            <button onClick={() => { open('tutorial'); setMenu(false); }}>Aufgaben der ersten Woche</button>
            <button onClick={() => { open('settings'); setMenu(false); }}>Einstellungen (S)</button>
            <button onClick={() => { open('help'); setMenu(false); }}>Hilfe und Tastenkürzel (H)</button>
            <button onClick={() => { setMenu(false); quit(); }}>Speichern und zum Startbildschirm</button>
          </div>
        )}
        <span className="mb-date">{formatDate(g.day)}</span>
        <span className="mb-clock">{formatClock(g.tick)}</span>
        {g.crisis && g.day >= g.crisis.startDay && (
          <button className={`mb-crisis ${g.day < g.crisis.endDay ? '' : 'calm'}`} onClick={() => open('news')} title={g.day < g.crisis.endDay ? 'Eine Krise bewegt die Märkte.' : 'Die Krise ist vorbei, die Märkte erholen sich.'}>
            {g.day < g.crisis.endDay ? g.crisis.name : `Nach: ${g.crisis.name}`}
          </button>
        )}
        {away(g) && <button className="mb-crisis calm" onClick={() => open('life')}>Nicht im Büro</button>}
        {g.life.stress >= 60 && !away(g) && (
          <button className="mb-crisis trial" onClick={() => open('life')} title="Stress: ab 75 weniger Termine, bei 100 Zusammenbruch">Stress {Math.round(g.life.stress)}</button>
        )}
        {g.trial && g.trial.verdict === 'offen' && (
          <span className="mb-crisis trial" title="Der Prozess läuft">Prozess · Tag {g.trial.hearing + 1} von 3</span>
        )}
      </div>
      <div className="mb-mid">
        <span className="mb-label">{stage(g).name} · Kapital</span>
        <strong>{bigMoney(eq)}</strong>
        <span className={change >= 0 ? 'up' : 'down'}>{pct(change)}</span>
      </div>
      <div className="mb-right">
        <button className="mb-btn icon" onClick={() => setSound({ muted: !muted })} aria-pressed={!muted} aria-label={muted ? 'Ton einschalten (Taste U)' : 'Ton ausschalten (Taste U)'} title={muted ? 'Ton ist aus (Taste U)' : 'Ton ist an (Taste U)'}>
          {muted ? '🔇' : '🔊'}
        </button>
        <button className="mb-btn icon" onClick={() => open('help')} aria-label="Hilfe und Tastenkürzel (Taste H)" title="Hilfe und Tastenkürzel (Taste H)">
          ?
        </button>
        <button className={`mb-btn keep ${view === 'office' ? 'on' : ''}`} onClick={() => setView(view === 'office' ? 'desktop' : 'office')} title="Zwischen Büro und Bildschirm wechseln (Taste Z)">
          {view === 'office' ? 'Bildschirm' : 'Büro'}
        </button>
        <button className="mb-btn" onClick={() => saveNow(false)} title={lastSaved ? `Automatisch gespeichert um ${new Date(lastSaved).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Im Browser speichern'}>
          Speichern
        </button>
        <button className="mb-btn" onClick={() => { saveNow(); exportGame(g); }} title="Spielstand als Datei herunterladen">
          Exportieren
        </button>
        <button className={`mb-risk lvl${g.suspicionLevel}`} onClick={() => open('risk')} title="Verdachtswert der Finanzaufsicht">
          {level.name} · {Math.round(g.suspicion)}
        </button>
        <div className="speed" role="group" aria-label="Tempo">
          <button className={g.paused ? 'on' : ''} onClick={() => act((g) => (g.paused = true))} aria-label="Pause">
            ❚❚
          </button>
          {[1, 2, 4].map((s, i) => (
            <button
              key={s}
              className={!g.paused && g.speed === s ? 'on' : ''}
              onClick={() => act((g) => { g.speed = s; g.paused = false; })}
              aria-label={`Tempo ${s}x (Taste ${i + 1})`}
            >
              {'▶'.repeat(i + 1)}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function Ticker() {
  const g = useGame();
  const items = g.news.slice(0, 8);
  return (
    <div className="ticker" aria-label="Nachrichtenticker">
      <div className="ticker-track">
        {[...items, ...items].map((n, i) => (
          <span key={i} className={`tk tone${n.tone}`}>
            {n.text}
          </span>
        ))}
        {items.length === 0 && <span className="tk">Ruhiger Handelsbeginn an der Wall Street.</span>}
      </div>
      <div className="ticker-quotes">
        {stocks(g).map((c) => {
          const ch = c.open ? c.price / c.open - 1 : 0;
          return (
            <span key={c.id} className={ch >= 0 ? 'up' : 'down'}>
              {c.ticker} {pct(ch)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Welche Programme im Dock erscheinen */
function visible(g: GameState, id: AppId): boolean {
  if (id === 'tutorial') return g.tutorial.active && !g.tutorial.finished;
  if (id === 'settings' || id === 'help') return false;
  if (id === 'media') return mediaUnlocked(g);
  if (id === 'offshore') return offshoreUnlocked(g) || g.offshore.offers.length > 0 || g.offshore.transfers.length > 0 || g.offshore.stash > 0;
  return true;
}

function Summary() {
  const g = useGame();
  const s = summary(g);
  return (
    <dl className="cfacts ending-sum">
      <dt>Durchgehalten</dt><dd>{s.days} Handelstage, bis {formatDate(g.gameOver?.day ?? g.career.ending?.day ?? g.day)}</dd>
      <dt>Erreicht</dt><dd>{stage(g).name}, Kapitel {s.chapter} von 5</dd>
      <dt>Privatvermögen</dt><dd>{bigMoney(s.wealth)}</dd>
      <dt>Ruf</dt><dd>öffentlich {Math.round(s.repPublic)}, Hinterzimmer {Math.round(s.repShadow)}</dd>
      <dt>Mandate, Turnarounds</dt><dd>{s.mandates} erfolgreich, {s.turnarounds} mit Gewinn verkauft</dd>
      {s.bosses > 1 && (<><dt>Chefs</dt><dd>{s.bosses}, Verurteilungen {s.convictions}</dd></>)}
    </dl>
  );
}

function EndingScreen() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const newGame = useStore((s) => s.newGame);
  const quit = useStore((s) => s.quit);
  const e = ENDINGS.find((x) => x.id === g.career.ending!.id)!;
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, [e.id]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="end-title" ref={ref}>
      <div className={`overlay-card ending-card ${e.kind}`}>
        <Scene kind={e.id as SceneKind} />
        <p className={`kind ${e.kind}`}>{KIND_LABEL[e.kind]}</p>
        <h2 id="end-title">{e.title}</h2>
        <p>{e.text}</p>
        <Summary />
        <div className="row wrap">
          {e.canContinue && (
            <button className="btn primary" onClick={() => act(continueOpen)}>Im offenen Spiel weitermachen</button>
          )}
          <button className={`btn ${e.canContinue ? '' : 'primary'}`} onClick={() => newGame(g.difficulty)}>Neues Spiel</button>
          <button className="btn ghost" onClick={quit}>Zum Startbildschirm</button>
        </div>
      </div>
    </div>
  );
}

function GameOver() {
  const g = useGame();
  const newGame = useStore((s) => s.newGame);
  const quit = useStore((s) => s.quit);
  const a = ABSTURZ[g.gameOver?.reason ?? 'bankrott'];
  const text = g.gameOver?.reason === 'anklage' ? `${g.trial?.accused ?? g.boss.name} ist verurteilt. ${a.text}` : a.text;
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, [a.title]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="go-title" ref={ref}>
      <div className="overlay-card ending-card absturz">
        <Scene kind={g.gameOver?.reason === 'anklage' ? 'gericht' : 'absturz'} />
        <p className="kind absturz">{KIND_LABEL.absturz}</p>
        <h2 id="go-title">{a.title}</h2>
        <p>{text}</p>
        {g.trial && g.trial.log.length > 0 && g.gameOver?.reason === 'anklage' && (
          <ul className="trial-log small">{g.trial.log.map((l, i) => <li key={i}>{l}</li>)}</ul>
        )}
        <Summary />
        <div className="row">
          <button className="btn primary" onClick={() => newGame(g.difficulty)}>Neues Spiel</button>
          <button className="btn ghost" onClick={quit}>Zum Startbildschirm</button>
        </div>
      </div>
    </div>
  );
}
