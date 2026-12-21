import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './identity/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/clues.css';
import './styles/compare.css';
import './styles/guesses.css';
import './styles/profile.css';
import './styles/dialogs.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
