import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support for the web version (the Android app bundles its files already).
if ('serviceWorker' in navigator && location.protocol === 'https:' && !('Capacitor' in window)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
