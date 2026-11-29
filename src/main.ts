import './styles.css';
import { App } from './ui/app';

new App(document.getElementById('app')!);

// Stop iOS pinch-zoom and double-tap zoom from moving the board around.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// Cache the app for offline play. Skipped when opened straight from a file.
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline caching is a bonus; the game still works without it */
    });
  });
}
