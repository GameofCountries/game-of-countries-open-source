import { useState } from 'react';

// The Free play build omits the domain transfer marker.
const destination = 'gameofcountries.org';

export function DomainMove({ onTransfer }: { onTransfer: () => void }) {
  const [dismissed, setDismissed] = useState(false);
  const oldHost = document.querySelector<HTMLMetaElement>('meta[name="game-move-from"]')?.content;
  if (dismissed || location.hostname === destination || location.hostname !== oldHost) return null;
  return (
    <aside className="move-invite notice" aria-label="Move your statistics">
      <div className="grow">
        <strong>Game of Countries has a new address</strong>
        <p className="small13">
          Your statistics stay here. Save a copy, then go to Statistics → Back up or restore your statistics → Load from file on the new site.
        </p>
      </div>
      <button className="btn-secondary" onClick={onTransfer}>Save my statistics</button>
      <a href={`https://${destination}/`} target="_blank" rel="noopener noreferrer">Open {destination}<span className="sr"> (new tab)</span></a>
      <button className="link" onClick={() => setDismissed(true)}>Stay here</button>
    </aside>
  );
}
