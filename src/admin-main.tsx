import {createRoot} from 'react-dom/client';
import AdminDashboardApp from './AdminDashboardApp.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./admin-sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('admin-root')!).render(<AdminDashboardApp />);
