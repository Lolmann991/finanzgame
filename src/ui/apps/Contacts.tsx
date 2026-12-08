import { ACTIVITIES, ASK_COOLDOWN, BUY_MIN_RELATIONSHIP, TIP_MIN_RELATIONSHIP, askTip, buyInfo, contact, meet, relationshipLabel } from '../../sim/contacts';
import { money } from '../../sim/format';
import type { Activity } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { SECTOR_LABEL } from './Market';
import { Portrait } from '../art/Portrait';

export function Contacts() {
  const g = useGame();
  const sel = useStore((s) => s.selectedContact);
  const select = useStore((s) => s.selectContact);
  const sorted = [...g.contacts].sort((a, b) => b.relationship - a.relationship);

  return (
    <div className="contacts">
      <ul className="contact-list" role="listbox" aria-label="Kontakte">
        {sorted.map((c) => (
          <li key={c.id}>
            <button className={`contact ${c.id === sel ? 'sel' : ''}`} onClick={() => select(c.id)} role="option" aria-selected={c.id === sel}>
              <span className="c-name">{c.name}</span>
              <span className="c-role">{c.role}</span>
              <span className="rel" aria-label={`Beziehung ${Math.round(c.relationship)}`}><i style={{ width: `${c.relationship}%` }} /></span>
            </button>
          </li>
        ))}
      </ul>
      <ContactDetail key={sel} />
    </div>
  );
}

function ContactDetail() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const tutorial = useStore((s) => s.tutorial);
  const open = useStore((s) => s.open);
  const selectMail = useStore((s) => s.selectMail);
  const c = contact(g, useStore((s) => s.selectedContact));
  const metToday = c.lastMet === g.day;
  const askReady = g.day - c.lastAsked >= ASK_COOLDOWN;
  const knows = c.kinds.length ? c.kinds.length + ' Arten von Nachrichten' : 'alles';
  const sectors = c.sectors.map((s) => SECTOR_LABEL[s]).join(', ');

  function doMeet(a: Activity) {
    const r = act((g) => meet(g, c.id, a))!;
    toast(r.msg, r.ok);
    if (r.ok) tutorial('meet');
  }
  function doTip(kind: 'ask' | 'buy') {
    const r = act((g) => (kind === 'ask' ? askTip(g, c.id) : buyInfo(g, c.id)))!;
    toast(r.msg, r.ok);
    if (r.tip) {
      tutorial('tip');
      const mail = g.mails.find((m) => m.tipId === r.tip!.id);
      if (mail) {
        selectMail(mail.id);
        open('mail');
      }
    }
  }

  return (
    <div className="pad contact-detail">
      <header className="person-head">
        <Portrait name={c.name} size={64} mood={c.relationship >= 70 ? 'smile' : c.relationship < 25 ? 'serious' : 'neutral'} />
        <div>
          <h2>{c.name}</h2>
          <p className="muted">{c.role} · {c.org}</p>
        </div>
      </header>
      <p>{c.bio}</p>
      <dl className="cfacts">
        <dt>Beziehung</dt>
        <dd>
          <span className="rel big"><i style={{ width: `${c.relationship}%` }} /></span>
          {Math.round(c.relationship)} · {relationshipLabel(c.relationship)}
        </dd>
        <dt>Gefallen</dt>
        <dd>{c.favors === 0 ? 'ausgeglichen' : c.favors > 0 ? `${c.favors} schuldet dir etwas` : `Du schuldest ${-c.favors}`}</dd>
        <dt>Vorliebe</dt>
        <dd>{c.likesKnown ? ACTIVITIES[c.likes].label : <span className="muted">unbekannt, erst nach einem Treffen</span>}</dd>
        <dt>Weiß Bescheid über</dt>
        <dd>{sectors || 'keine Branche'}{sectors && ` (${knows})`}</dd>
      </dl>

      <h3>Treffen <span className="muted small">· heute noch {g.appointmentsLeft} {g.appointmentsLeft === 1 ? 'Termin' : 'Termine'} frei</span></h3>
      <div className="activities">
        {(Object.keys(ACTIVITIES) as Activity[]).map((a) => (
          <button key={a} className={`act ${c.likesKnown && c.likes === a ? 'liked' : ''}`} onClick={() => doMeet(a)} disabled={metToday || g.appointmentsLeft <= 0 || g.cash < ACTIVITIES[a].cost}>
            <strong>{ACTIVITIES[a].label}</strong>
            <span>{money(ACTIVITIES[a].cost)}</span>
          </button>
        ))}
      </div>
      {metToday && <p className="muted small">Ihr habt euch heute schon getroffen.</p>}

      <h3>Informationen</h3>
      <div className="row wrap">
        <button className="btn" onClick={() => doTip('ask')} disabled={!askReady || c.relationship < TIP_MIN_RELATIONSHIP || c.sectors.length + c.kinds.length === 0}>
          Um einen Tipp bitten
        </button>
        {c.price > 0 && (
          <button className="btn warn" onClick={() => doTip('buy')} disabled={!askReady || c.relationship < BUY_MIN_RELATIONSHIP || g.cash < c.price}>
            Information kaufen ({money(c.price)})
          </button>
        )}
      </div>
      <p className="muted small">
        {!askReady
          ? `Erst in ${ASK_COOLDOWN - (g.day - c.lastAsked)} Tagen wieder fragen.`
          : c.relationship < TIP_MIN_RELATIONSHIP
            ? `Um einen Tipp bitten geht ab Beziehung ${TIP_MIN_RELATIONSHIP}. Kaufen geht ab ${BUY_MIN_RELATIONSHIP}, hinterlässt aber eine Zahlungsspur.`
            : 'Ein Tipp kostet einen Gefallen. Gekaufte Informationen sind zuverlässiger, aber Zahlungen erhöhen den Verdacht.'}
      </p>
    </div>
  );
}
