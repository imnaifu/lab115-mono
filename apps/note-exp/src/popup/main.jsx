import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import CrashGuard from './components/CrashGuard.jsx';
import { reportUncaught } from './stats.js';
import './index.css';

reportUncaught();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CrashGuard>
      <App />
    </CrashGuard>
  </React.StrictMode>
);
