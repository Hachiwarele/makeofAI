import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk/wght.css';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => {
    const worker = new URL('./sw.js', location.href);
    void navigator.serviceWorker.register(worker).catch(() => undefined);
  }, { once: true });
}
