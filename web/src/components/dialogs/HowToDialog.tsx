import { GAME_ICONS, hosted, MAX_GUESSES } from '../../lib/config';
import { Arrow, Icon, useNarrow, type IconName } from '../common';
import { Dialog } from './Dialog';

export function HowToDialog({ onClose, comparing }: { comparing: boolean; onClose: () => void }) {
  // The same breakpoint as the games rail in App.tsx.
  const railShown = !useNarrow(1099);
  const term = (icon: IconName, name: string, text: string) => (
    <div>
      <dt>
        <Icon name={icon} size={18} />
        <span>{name}</span>
      </dt>
      <dd>{text}</dd>
    </div>
  );
  return (
    <Dialog title="How to play" onClose={onClose}>
      <div className="howto">
        {comparing ? (
          <section className="howto-sec">
            <h3 className="howto-h">Compare</h3>
            <p className="howto-lede">Pick one of the two countries. Your first choice counts. Then see both figures, the story behind them and the source.</p>
          </section>
        ) : (
          <>
            <p className="howto-lede">In Exports and Electricity mix, your task is to identify a country from a chart.</p>
            <section className="howto-sec">
              <h3 className="howto-h">A round</h3>
              <ol className="howto-steps">
                <li>
                  <span>
                    <b>Read the clue:</b> what the country sells abroad (Exports), or how it makes its electricity (Electricity mix).
                  </span>
                </li>
                <li>
                  <span>
                    <b>Guess a country.</b> You have {MAX_GUESSES} tries: type its name, or pick it on the map.
                  </span>
                </li>
                <li>
                  <span>
                    <b>Use the distance and the arrow.</b> The arrow points from your guess towards the answer. We measure the shortest distance over Earth’s surface between fixed points in the two countries. Compare the data for your guess with the clue.
                  </span>
                  {/* An illustration of a guess row, not data. */}
                  <span className="howto-row" role="img" aria-label="Example of a wrong guess: the answer is 1,240 km away, to the north-east">
                    <span className="row-no num" aria-hidden="true">1</span>
                    <span className="howto-row-name" aria-hidden="true">Your guess</span>
                    <span className="num" aria-hidden="true">1,240 km</span>
                    <span className="row-dir" aria-hidden="true">
                      <Arrow deg={45} />
                      <span className="dir">NE</span>
                    </span>
                  </span>
                </li>
              </ol>
            </section>
            <section className="howto-sec">
              <h3 className="howto-h">Good to know</h3>
              <ul className="howto-list">
                <li>Tips show a few more figures. They are free and not counted.</li>
                <li>After the round, explore the country’s economy, geography and energy use in its profile.</li>
              </ul>
            </section>
          </>
        )}
        <section className="howto-sec">
          <h3 className="howto-h">{hosted ? 'Two modes' : 'Free play'}</h3>
          <dl className="howto-terms">
            {hosted && term('daily', 'Daily', 'One puzzle per challenge for everyone, new at midnight Brussels time. Finish a Daily to keep that challenge’s streak, win or lose. Skipping a day breaks it.')}
            {term('free', 'Free play', 'As many rounds as you like, one after another.')}
          </dl>
        </section>
        <section className="howto-sec">
          <h3 className="howto-h">Three challenges</h3>
          <dl className="howto-terms">
            {term(GAME_ICONS.exports, 'Exports', 'The clue is what the country sells abroad, in boxes sized by value.')}
            {term(GAME_ICONS.power, 'Electricity mix', 'The clue is how the country makes its electricity, by source.')}
            {term(GAME_ICONS.compare, 'Compare', 'Choose between two countries. You get one pick, then see the figures and the source.')}
          </dl>
        </section>
        {/* Says where the games are on this screen: the rail from 1100 px, the menu button below. */}
        <p className="howto-switch">
          {railShown ? 'Choose an icon on the left to switch games. Open the menu at the top left for descriptions and progress.' : 'Switch between them from the menu button (three bars) at the top left.'}
        </p>
      </div>
    </Dialog>
  );
}
