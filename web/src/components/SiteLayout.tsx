import { hosted } from '../lib/config';
import { useEffect, useState } from 'react';
import { GAME_NAMES } from '../lib/config';
import { loadPref, savePref } from '../lib/storage';
import type { Challenge, Mode } from '../lib/types';
import { INFO_TITLE, type InfoSectionId } from './dialogs/AboutDialog';
import { Caret, SourceCodeLink, TradleLink } from './common';
import { MenuButton, THEME_LABEL, type Theme } from './GameMenu';

/** The browser bar's colour follows the theme: the page ground, light or dark. */
const THEME_COLOUR = { light: '#FFFFFF', dark: '#121212' };
function setThemeColour(theme: 'system' | 'light' | 'dark') {
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const dark = m.media.includes('dark');
    m.content = theme === 'system' ? THEME_COLOUR[dark ? 'dark' : 'light'] : THEME_COLOUR[theme];
  });
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const t = loadPref<string>('theme', 'system');
    return t === 'light' || t === 'dark' ? t : 'system';
  });
  useEffect(() => {
    const el = document.documentElement;
    if (theme === 'system') delete el.dataset.theme;
    else el.dataset.theme = theme;
    savePref('theme', theme);
    setThemeColour(theme);
  }, [theme]);
  const cycleTheme = () => setTheme((t) => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system'));
  return { theme, setTheme, cycleTheme };
}

interface Menu {
  game: Challenge;
  mode: Mode;
  dailyNo: number;
  wide: boolean;
  theme: Theme;
  cycleTheme: () => void;
  onGames: () => void;
  onHome: () => void;
}

interface SiteActionsProps {
  ready: boolean;
  onStats: () => void;
  openAbout: () => void;
  onFeedback: () => void;
}

export function SiteActions({ ready, onStats, openAbout, onFeedback }: SiteActionsProps) {
  return (
    <>
      {ready && (
        <>
          <button className="menu-btn" onClick={onStats}>Statistics</button>
          <button className="menu-btn" onClick={openAbout} aria-label={'Information: ' + INFO_TITLE.toLowerCase()}>Information</button>
        </>
      )}
      {hosted && <button className="menu-btn fb-top" onClick={onFeedback}>Feedback</button>}
    </>
  );
}

export function Header({ menu, actions }: { menu?: Menu; actions: React.ReactNode }) {
  const mode = menu?.mode === 'daily' ? 'Daily' : 'Free play';
  return (
    <header className={menu ? (menu.wide ? 'top wide' : 'top compact') : 'top starting'}>
      {menu && (
        <MenuButton wide={menu.wide} dailyNo={menu.dailyNo} now={`${mode}, ${GAME_NAMES[menu.game]}`} onOpen={menu.onGames} />
      )}
      <a
        className="brand brand-home"
        href="./"
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          if (menu) {
            e.preventDefault();
            menu.onHome();
          } else {
            savePref('mode', hosted ? 'daily' : 'free');
            savePref('game', 'exports');
          }
        }}
      >
        <span className="serif brand-name">Game of Countries</span>
      </a>
      {menu && !menu.wide && (
        <button className="mode-word" onClick={menu.onGames} aria-haspopup="dialog" aria-label={`${mode}, open games menu`}>
          {mode}<Caret open={false} />
        </button>
      )}
      {(!menu || menu.wide) && (
        <nav className="menus" aria-label="Menus">
          {actions}
        </nav>
      )}
      {menu?.wide && (
        <button className="theme-btn" onClick={menu.cycleTheme} title="Colour theme: Auto follows the device; then Light, then Dark" aria-label={`Colour theme: ${THEME_LABEL[menu.theme]}. Change`}>
          Theme: {THEME_LABEL[menu.theme]}
        </button>
      )}
    </header>
  );
}

export function Footer({ openAbout, onFeedback, onStats }: {
  openAbout: (at?: InfoSectionId) => void;
  onFeedback: () => void;
  onStats: () => void;
}) {
  return (
    <footer className="site-foot small13 muted">
      <section className="foot-col">
        <h2 className="foot-h">About</h2>
        <p>
          Guess a country from its exports or electricity mix, or pick between two countries in Compare.
          Play as many rounds as you like.
        </p>
        <p>
          This free, open source, non-commercial game was inspired by <TradleLink />.
          We used open and public data and built the game with help from AI. <SourceCodeLink />
        </p>
      </section>
      <section className="foot-col">
        <h2 className="foot-h">Privacy</h2>
        <p>
          {hosted ? 'The server keeps only anonymous daily results and any feedback you send.' : 'Progress stays in your browser.'}{' '}
          <button className="link inline-link" onClick={() => openAbout('privacy')}>
            The full privacy notice
          </button>{' '}
          is in {INFO_TITLE}.
        </p>
      </section>
      <section className="foot-col">
        <h2 className="foot-h">Statistics</h2>
        <p>
          Your statistics stay in this browser.{' '}
          <button className="link inline-link" onClick={onStats}>
            Open Statistics
          </button>{' '}
          to back them up or move them to a new device. If past results are missing, you can edit a copy of your save file and load it back into the game.
        </p>
      </section>
      <section className="foot-col">
        <h2 className="foot-h">More</h2>
        <p>
          Details in{' '}
          <button className="link inline-link" onClick={() => openAbout()}>
            {INFO_TITLE}
          </button>
          .{hosted && <> Comments are welcome through <button className="link inline-link" onClick={onFeedback}>Feedback</button>.</>}
        </p>
        <p className="num">Last updated {__BUILD_DATE__}.</p>
      </section>
    </footer>
  );
}
