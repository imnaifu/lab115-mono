import { createRoot } from 'react-dom/client';
import { returning, SignInReturn } from './account.tsx';
import { App } from './App.tsx';
import './styles.css';
import { listen } from './sound.ts';
import { startStats } from './track.ts';

// Coming back from signing in the address holds a one-time code, which the stats must not record.
if (!returning) {
  startStats();
  listen();
}
createRoot(document.getElementById('root')!).render(returning ? <SignInReturn /> : <App />);
