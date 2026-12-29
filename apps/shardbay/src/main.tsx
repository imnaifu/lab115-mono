import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';
import { listen } from './sound.ts';
import { startStats } from './track.ts';

startStats();
listen();
createRoot(document.getElementById('root')!).render(<App />);
