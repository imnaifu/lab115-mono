// First: it brings over what the old address had saved, before anything reads it.
import { leaving } from './moved.ts';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';
import { listen } from './sound.ts';

if (!leaving) {
  listen();
  createRoot(document.getElementById('root')!).render(<App />);
}
