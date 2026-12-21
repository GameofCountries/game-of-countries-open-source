import { useEffect, useRef, useState } from 'react';
import { hosted, SOURCE_URL } from '../../lib/config';
import type { GameData, GameId } from '../../lib/types';
import { listAnd } from '../../lib/format';
import { Caret, scrollBehavior, SourceCodeLink, TradleLink } from '../common';
import { Dialog } from './Dialog';

/** A build time (ISO, UTC) as "12 December 2026", the format of the site's own update date. */
const fmtUtcDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
/** A source's credit as stored, without a leading "Source:" or a closing full stop, so the list can add consistent punctuation. */
const creditText = (c: string) => c.replace(/^Source:\s*/, '').replace(/\.\s*$/, '');

/** The Information dialog's title; links that open it use the same words. */
export const INFO_TITLE = 'About, data, sources and privacy';
export type InfoSectionId = 'about' | 'data' | 'sources' | 'privacy';

/** A section of the Information dialog: its title is a toggle, and the text shows only when opened. */
function InfoSection({ id, title, open: initial, children }: { id: InfoSectionId; title: string; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!initial);
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (initial) ref.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
  }, [initial]);
  return (
    <section className={'info-sec' + (open ? ' open' : '')} ref={ref}>
      <h3>
        <button type="button" className="info-tog" aria-expanded={open} aria-controls={`info-${id}`} onClick={() => setOpen(!open)}>
          <span>{title}</span>
          <Caret open={open} />
        </button>
      </h3>
      {open && (
        <div className="info-body" id={`info-${id}`}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Where each licence named in the Sources list can be read (CC BY 4.0 asks for a link to the licence). */
function licenceUrl(licence: string): string | null {
  if (licence.startsWith('CC BY 4.0')) return 'https://creativecommons.org/licenses/by/4.0/';
  if (licence.startsWith('CC BY 3.0 IGO')) return 'https://creativecommons.org/licenses/by/3.0/igo/';
  if (licence.startsWith('Etalab Open Licence 2.0')) return 'https://github.com/etalab/licence-ouverte/blob/master/open-licence.md';
  if (licence.startsWith('ODC-PDDL')) return 'https://opendatacommons.org/licenses/pddl/1-0/';
  if (licence === 'Reuse with attribution to UNdata' || licence === 'UN data terms of use') {
    return 'https://data.un.org/legacy/Host.aspx?Content=UNdataUse';
  }
  if (licence === 'Open Government Data License, version 1.0 (Taiwan)') return 'https://data.gov.tw/en/license';
  return null;
}

export function AboutDialog({ data, onClose, at }: { data: GameData; onClose: () => void; at?: InfoSectionId }) {
  // Compare also uses services trade and national accounts in its explanations.
  const order = ['baci', 'hs', 'ilo_modelled', 'worldbank', 'dgbas', 'wpp2024', 'ember',
    'eia', 'unsd_energy', 'gcb', 'esmap_solargis', 'faostat_lc', 'natural_earth'];
  // Countries that can be guessed but are never the answer in a game: the game has no data for them.
  const isAnswer = (c: GameData['countries'][number], g: GameId) => !!(c.pools?.[g] && (g === 'exports' ? data.exports[c.id]?.g : data.power[c.id]));
  const missingData = (g: GameId) =>
    data.countries
      .filter((c) => !isAnswer(c, g))
      .map((c) => c.name)
      .sort((x, y) => x.localeCompare(y));
  const missingExports = missingData('exports');
  const missingPower = missingData('power');
  const proxy = data.exports.TWN?.g?.proxy;
  const vesselHeavy = Object.values(data.exports).filter((e) => e.g?.vs != null).length;
  const twnFill = data.hints.TWN?.s === 'dgbas';
  const keys = [...order.filter((k) => data.sources[k]), ...Object.keys(data.sources).filter((k) => !order.includes(k))];
  return (
    <Dialog title={INFO_TITLE} onClose={onClose}>
      <InfoSection id="about" title="About the game" open={at === 'about'}>
        <p className="small13 lh">
          In <strong>Exports</strong> and <strong>Electricity mix</strong>, you have six guesses to identify a country from a chart.
          Then explore its economy, geography and energy use in the country profile.
        </p>
        <p className="small13 lh">
          In <strong>Compare</strong>, you get one pick between two countries. See both figures, the story behind them and the source.
          Check Statistics for your accuracy.
        </p>
        <ul className="small13 lh">
          <li><strong>Free play.</strong> Play as many rounds as you like at your own pace.</li>
        </ul>
        <h4 className="info-h">Free and open source</h4>
        <p className="small13 lh">
          This is an early version of Game of Countries, a non-commercial project. You can play all three challenges locally in Free play.
        </p>
        <p className="small13 lh"><SourceCodeLink /> · <a href={SOURCE_URL + '#run-locally'} target="_blank" rel="noreferrer">Setup instructions</a></p>
        <p className="small13 lh">
          <TradleLink /> by the Observatory of Economic Complexity inspired the exports challenge.
          We built the game with help from AI (Anthropic’s Claude). The figures come from the open and public data listed under Sources.
        </p>
        <p className="small muted">Data prepared on {fmtUtcDate(data.builtAt)}. Site updated on {__BUILD_DATE__}.</p>
      </InfoSection>
      <InfoSection id="data" title="Data and limitations" open={at === 'data'}>
        <h4 className="info-h">Reading the figures</h4>
        <ul className="small13 lh">
          <li>We take no position on the legal status of any country or territory we name or show.</li>
          <li>These figures are for learning. Errors can occur in the original data or our calculations. Avoid relying on them for decisions.</li>
          <li>We use {data.year} figures where available. Years can vary by country and by measure. Look for dates beside the figures, under Source and under About these figures.</li>
          <li>
            Of {data.countries.length} countries, {Object.keys(data.exports).length} have export data, {Object.keys(data.power).length} have electricity data
            and {Object.keys(data.jobs).length} have jobs data.
          </li>
          <li>
            “No data” or “–” means a figure is missing. Rankings and summary statistics exclude missing figures.
          </li>
        </ul>
        <h4 className="info-h">Countries</h4>
        <ul className="small13 lh">
          <li>
            The game covers UN member and observer states, Taiwan and Kosovo. We show each country’s main territory and do not count overseas territories separately.
          </li>
          {(missingExports.length > 0 || missingPower.length > 0) && (
            <li>
              In Exports and Electricity mix, you can guess any country on the list. Only countries with data can be answers.
              {missingExports.length > 0 && <div><strong>Missing export data</strong> · {listAnd(missingExports)}.</div>}
              {missingPower.length > 0 && <div><strong>Missing electricity data</strong> · {listAnd(missingPower)}.</div>}
            </li>
          )}
          <li>Distance clues use fixed points inside each country, based on Natural Earth’s map label positions.</li>
          {(proxy || twnFill) && (
            <li>
              {proxy && (
                <>
                  The UN does not publish Taiwan’s trade separately. Following CEPII’s guidance, we use BACI code 490 (“Other Asia, not elsewhere specified”).
                  Most of that trade is Taiwan’s.{' '}
                </>
              )}
              {twnFill && <>Taiwan’s statistics agency (DGBAS) supplies its average population and GDP because the World Bank does not list Taiwan.</>}
            </li>
          )}
        </ul>
        <h4 className="info-h">Exports and jobs</h4>
        <ul className="small13 lh">
          <li>The exports chart covers goods only. The trade and balance figures under Context also include services such as tourism and finance.</li>
          <li>Exports include the cost of imported parts. GDP counts only the value added in the country. The ratio of exports to GDP measures the scale of trade, but it cannot tell you how much GDP comes from exports.</li>
          <li>
            A ship, boat or aircraft can count as an export when ownership moves abroad, even if it was only registered in the country.
            {vesselHeavy > 0 &&
              ` A few sales can change the yearly totals. Clues and profiles flag the ${vesselHeavy} ${vesselHeavy === 1 ? 'country' : 'countries'} where ships, boats and aircraft together account for at least a fifth of goods exports.`}
          </li>
          <li>We flag aircraft parts separately when they make up at least a fifth of goods exports. Export figures alone can’t tell us where the parts were made.</li>
          <li>We shorten product names for readability. The Harmonized System (HS) gives more detailed descriptions.</li>
          <li>The ILO estimates jobs by activity using models. Estimates are less reliable where labour surveys are scarce.</li>
        </ul>
        <h4 className="info-h">Electricity, energy and CO₂</h4>
        <ul className="small13 lh">
          <li>The electricity mix shows what a country generates. Imports and exports can change what it consumes.</li>
          <li>Primary energy combines fuels at different stages and may undercount wood, charcoal and other traditional biomass.</li>
          <li>The Global Carbon Budget counts CO₂ from fossil fuels and cement within each country. These figures exclude land use and emissions from making goods abroad.</li>
          <li>“Sun for solar panels” estimates how much power panels could produce. Land figures use different sources and years from the electricity mix.</li>
        </ul>
      </InfoSection>
      <InfoSection id="sources" title="Sources" open={at === 'sources'}>
        <p className="small13 lh">
          We combine, recalculate and label figures for the game, so they may differ from the original tables.
          The providers do not endorse the game.
        </p>
        <h4 className="info-h">Using the code and data</h4>
        <ul className="small13 lh">
          <li>The public code uses the <a href="/data/LICENSE.txt" target="_blank" rel="noreferrer">MIT licence</a>.</li>
          <li>The <a href="/data/DATA-NOTICE.txt" target="_blank" rel="noreferrer">data notice</a> lists credits and reuse terms for the public dataset.</li>
          <li>See the <a href="/THIRD_PARTY_NOTICES.txt" target="_blank" rel="noreferrer">third-party notices</a> for flags, fonts and software libraries.</li>
        </ul>
        <h4 className="info-h">Sources and credits</h4>
        <ul className="src-list">
          <li>Compare · Services exports from the <a href="https://unctadstat.unctad.org/EN/About.html#TERMS_OF_USE" target="_blank" rel="noreferrer">United Nations Trade and Development Data Hub</a> (CC BY 3.0 IGO).
            Industry value added from <a href="https://data.un.org/Data.aspx?d=SNAAMA" target="_blank" rel="noreferrer">UNdata, National Accounts</a> (attribution required).</li>
          {keys.map((k) => {
            const s = data.sources[k];
            return (
              <li key={k}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.name}
                </a>
                <div className="small muted">
                  {licenceUrl(s.licence) ? (
                    <a href={licenceUrl(s.licence)!} target="_blank" rel="noreferrer">
                      {s.licence}
                    </a>
                  ) : (
                    s.licence
                  )}
                </div>
                <div className="small muted">
                  {creditText(s.credit)}.
                  {k === 'worldbank' && <> If you share these figures, credit the World Bank, the dataset and its <a
                    href={SOURCE_URL + '/blob/main/docs/DATA-NOTICE.md#world-bank-indicator-credits'} target="_blank" rel="noreferrer">data providers</a>.</>}
                </div>
              </li>
            );
          })}
          <li>
            <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">
              flag-icons
            </a>
            <div className="small muted">MIT licence.</div>
          </li>
          <li>
            <a href="https://fontsource.org/" target="_blank" rel="noreferrer">
              Pathway Extreme and Martian Mono fonts (Fontsource)
            </a>
            <div className="small muted">SIL Open Font License 1.1.</div>
          </li>
        </ul>
      </InfoSection>
      <InfoSection id="privacy" title="Privacy" open={at === 'privacy'}>
        {!hosted ? <p>Progress and settings stay in this browser. You can save a copy in Statistics. Clearing site data removes local progress.</p> : (
          <ul className="small13 lh">
            <li>This site is run by the Game of Countries project, as a non-commercial hobby. You can contact us through the Feedback form.</li>
            <li>
              Your game progress, statistics and settings are stored only in your browser (local storage). Clearing this site’s data in your browser removes them. You can save them as a file to
              export them through the Statistics button.
            </li>
            <li>
              When you finish a daily, the server adds one to an anonymous count (game, day, guesses needed). Feedback notes are stored with the time and the game and mode you had open, and kept
              for up to 12 months.
            </li>
            <li>To stop abuse, sending is rate-limited by IP address. This site uses the address only for that check and does not store it.</li>
            <li>The site is hosted by Cloudflare, which processes connection data (such as IP addresses and error reports) to deliver and protect it, possibly outside the EU, under its data processing terms.</li>
            <li>
              The legal basis is a legitimate interest in running and protecting a free game (GDPR Art. 6(1)(f)). You can ask for access to, or deletion of, any data about you through the Feedback
              form, and complain to the{' '}
              <a href="https://www.dataprotectionauthority.be/" target="_blank" rel="noreferrer">
                Belgian Data Protection Authority
              </a>
              .
            </li>
          </ul>
        )}
      </InfoSection>
    </Dialog>
  );
}
