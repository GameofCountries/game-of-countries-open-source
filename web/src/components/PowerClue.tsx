import { POWER_GROUP_NOTES } from '../lib/config';
import { pct, tight, twh, yrc } from '../lib/format';
import { powerShares, waffleCells } from '../lib/model';
import type { PowerClue as Clue } from '../lib/types';
import { SourceNotes } from './common';

export function PowerGroupNotes({ keys }: { keys: string[] }) {
  return Object.entries(POWER_GROUP_NOTES).map(([key, note]) => keys.includes(key) && <p key={key}>{note}</p>);
}

export function PowerClue({ clue }: { clue: Clue }) {
  const shares = powerShares(clue);
  const cells = waffleCells(shares);
  const aria = shares.map((s) => `${s.label} ${pct(s.share)}`).join(', ');
  return (
    <section className="card power" aria-label="Electricity generation by source">
      <div className="panel-head">
        <h2 className="serif h2">Electricity mix</h2>
        <span className="num total">
          {tight(twh(clue.t) + ' TWh')} <span className="yr">generated{yrc(clue.y)}</span>
        </span>
      </div>
      <div className="power-body">
        <div role="img" aria-label={aria} className="waffle">
          {cells.map((c, i) => (
            <div key={i} title={`${c.label} ${pct(c.share)}`} style={{ background: c.bg }} />
          ))}
        </div>
        <div className="power-legend">
          {shares.map((s) => (
            <div key={s.key} className="pl-row">
              <span className="sw14" style={{ background: s.bg }} />
              <span className="grow">{s.label}</span>
              <span className="num muted small13">{twh(s.twh)} TWh</span>
              <span className="num strong pl-pct">{pct(s.share)}</span>
            </div>
          ))}
        </div>
      </div>
      {clue.f === 'other_year' && (
        <div className="small warn-text">
          {clue.sk?.length ? `Latest complete year for this country: ${clue.y}. The source’s later figures are incomplete.` : `Latest year available for this country: ${clue.y}.`}
        </div>
      )}
      <SourceNotes source={<p>Ember, Yearly Electricity Data ({clue.y}).</p>}>
        <p>Each percentage shows a share of electricity generated in the country. Imports and exports can change how much electricity the country uses.</p>
        <PowerGroupNotes keys={shares.map((s) => s.key)} />
      </SourceNotes>
    </section>
  );
}
