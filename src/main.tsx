import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
    if (import.meta.env.DEV) {
      console.warn('Handled async rejection:', event.reason);
    }
  });

  window.addEventListener('error', (event) => {
    if (import.meta.env.DEV && event.error) {
      console.warn('Captured window error:', event.error);
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
