import { useState } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { STAGES } from '../../sim/firm';
import { money } from '../../sim/format';
import {
  MAX_LAYERS,
  MIN_SHADOW,
  MIN_STAGE,
  STASH_FEE,
  acceptOffer,
  declineOffer,
  depositStash,
  formatAmount,
  layerCost,
  layerDays,
  layerSuspicion,
  offshoreUnlocked,
  stashSuspicion,
} from '../../sim/offshore';
import type { OffshoreOffer } from '../../sim/types';
import { useGame, useStore } from '../../store';

export function Offshore() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [amount, setAmount] = useState('250000');
  const o = g.offshore;
  const n = Math.max(0, Math.floor(Number(amount) || 0));

  return (
    <div className="pad offshore">
      <h2>Offshore</h2>
      <p className="muted small">
        Anleger bitten die Kanzlei, ihr Geld außer Landes zu bringen. Das ist Geldwäsche. Die Provision ist klein, der Verdacht groß. Angebote kommen selten, etwa ein
        bis zwei im Jahr.
      </p>
      {!offshoreUnlocked(g) && (
        <p className="warn-text small">
          Solche Leute melden sich erst bei einem {STAGES[MIN_STAGE].name} mit Ruf im Hinterzimmer ab {MIN_SHADOW}. Gerade: {STAGES[g.firm.stage].name}, Hinterzimmer{' '}
          {Math.floor(g.firm.repShadow)}.
        </p>
      )}

      <h3>Angebote</h3>
      {o.offers.length === 0 ? <p className="muted small">Gerade liegt kein Angebot vor.</p> : o.offers.map((x) => <Offer key={x.id} o={x} />)}

      {o.transfers.length > 0 && (
        <>
          <h3>Transfers</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Anleger</th><th className="r">Betrag</th><th className="r">Provision</th><th>Bank</th><th>Tarnung</th><th>Stand</th></tr>
              </thead>
              <tbody>
                {o.transfers.map((t) => (
                  <tr key={t.id}>
                    <td>{t.client}</td>
                    <td className="r">{formatAmount(t.amount)}</td>
                    <td className="r">{money(t.fee)}</td>
                    <td>{t.bank}{o.leaked.includes(t.bank) && <span className="down"> · geleakt</span>}</td>
                    <td>{t.layers ? `${t.layers} Briefkastenfirma${t.layers > 1 ? 'en' : ''}` : 'direkt'}</td>
                    <td className={t.done ? 'muted' : ''}>{t.done ? 'erledigt' : `bis ${formatShortDate(t.doneDay)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h3>Eigenes Nummernkonto</h3>
      <p className="muted small">
        Geld aus deinem Fondsanteil auf ein Konto bei der {o.stashBank}. Bei einer Verurteilung kommt die Justiz nicht heran, und es ermöglicht die Flucht ins Ausland. Jede Einzahlung fällt auf.
      </p>
      <p>
        Kontostand: <strong>{money(o.stash)}</strong>
      </p>
      {offshoreUnlocked(g) || o.stash > 0 ? (
        <form className="row wrap" onSubmit={(e) => e.preventDefault()}>
          <input className="amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label="Betrag in Dollar" />
          <button
            type="button"
            className="btn small warn"
            onClick={() => {
              const r = act((g) => depositStash(g, n))!;
              toast(r.msg, r.ok);
            }}
          >
            Einzahlen
          </button>
          <span className="muted small">Gebühr {Math.round(STASH_FEE * 100)} % · Verdacht etwa +{Math.round(stashSuspicion(n))}</span>
        </form>
      ) : (
        <p className="muted small">Noch keine Verbindungen.</p>
      )}
    </div>
  );
}

function Offer({ o }: { o: OffshoreOffer }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [layers, setLayers] = useState(1);
  return (
    <article className="mandate schatten">
      <header>
        <strong>{o.client}</strong>
        <span className="muted small">antworten bis {formatShortDate(o.until)}</span>
      </header>
      <dl className="cfacts">
        <dt>Betrag</dt><dd>{formatAmount(o.amount)} zur {o.bank}</dd>
        <dt>Provision</dt><dd>{money(o.fee)} ({((o.fee / o.amount) * 100).toLocaleString('de-DE', { maximumSignificantDigits: 3 })} %)</dd>
        <dt>Tarnung</dt>
        <dd>
          <select value={layers} onChange={(e) => setLayers(Number(e.target.value))} aria-label="Briefkastenfirmen">
            {Array.from({ length: MAX_LAYERS + 1 }, (_, i) => (
              <option key={i} value={i}>{i === 0 ? 'direkt überweisen' : `über ${i} Briefkastenfirma${i > 1 ? 'en' : ''}`}</option>
            ))}
          </select>
        </dd>
        <dt>Verdacht</dt><dd className="down">+{Math.round(layerSuspicion(o, layers))}</dd>
        <dt>Kosten, Dauer</dt><dd>{money(layerCost(o, layers))} · {layerDays(layers)} Tage{layers > 0 && ` · ${layers} Mitwisser`}</dd>
      </dl>
      <p className="warn-text small">Geldwäsche. Jede Briefkastenfirma ist ein Mitwisser, der irgendwann reden kann. Datenlecks bei Offshore-Banken kommen vor.</p>
      <div className="row wrap">
        <button className="btn small warn" onClick={() => { const r = act((g) => acceptOffer(g, o.id, layers))!; toast(r.msg, r.ok); }} disabled={g.cash < layerCost(o, layers)}>
          Annehmen
        </button>
        <button className="btn small ghost" onClick={() => { const r = act((g) => declineOffer(g, o.id))!; toast(r.msg, r.ok); }}>Ablehnen</button>
      </div>
    </article>
  );
}
