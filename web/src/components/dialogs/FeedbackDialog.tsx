import { useState } from 'react';
import type { Challenge, Mode } from '../../lib/types';
import { sendFeedback, type FeedbackResult } from '../../lib/shared';
import { Dialog } from './Dialog';

export function FeedbackDialog({ game, mode, onClose }: { game: Challenge; mode: Mode; onClose: () => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'empty' | FeedbackResult>('idle');
  const send = async () => {
    // Send stays pressable when the box is empty and says why, like the Guess button.
    if (!text.trim()) return setState('empty');
    setState('sending');
    setState(await sendFeedback(text.trim(), game, mode));
  };
  // One message per cause, in the framed red notice used elsewhere.
  const problem: Partial<Record<typeof state, string>> = {
    empty: 'Write a note first.',
    offline: 'It could not be sent: no connection. Check the connection and try again.',
    busy: 'Too many notes from this connection just now. Try again in a few minutes.',
    server: 'The server could not store it just now. Your text is still here: try again later.',
  };
  return (
    <Dialog title="Feedback" onClose={onClose}>
      {state === 'sent' ? (
        <div className="feedback">
          <p className="small">Thank you. Your note was sent.</p>
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <form
          className="feedback"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor="fb-text" className="small">
            What worked, what didn’t, what was confusing? Anonymous: the note is kept with the time and the game and mode you had open, for up to 12 months.
          </label>
          <textarea
            id="fb-text"
            rows={5}
            maxLength={2000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (state === 'empty') setState('idle');
            }}
            autoFocus
          />
          <div className="feedback-row">
            <span className="tiny muted">{text.length}/2000</span>
            <button type="submit" className="btn-primary" aria-disabled={!text.trim()} disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Send'}
            </button>
          </div>
          <p className="small save-error" role="alert">
            {problem[state] ?? ''}
          </p>
        </form>
      )}
    </Dialog>
  );
}
