import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  let swRefreshing = false;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swRefreshing) return;
      swRefreshing = true;
      window.location.reload();
    });
  }

  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkForUpdate = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      };
      // Check immediately when online so installed PWAs pick up new features right away
      checkForUpdate();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      });
      window.addEventListener('online', checkForUpdate);
      window.setInterval(checkForUpdate, 15 * 60 * 1000);
    },
    onNeedRefresh() {
      void updateSW(true);
    },
  });
}

if (typeof window !== 'undefined') {
  const isEditableField = (el: EventTarget | null): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (el as HTMLInputElement).type.toLowerCase();
      return !['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'hidden'].includes(type);
    }
    return false;
  };

  let scrollTimer: number | undefined;
  const ensureVisibleAboveKeyboard = (target: HTMLElement) => {
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      if (document.activeElement !== target) return;
      const vv = window.visualViewport;
      const visibleTop = (vv?.offsetTop ?? 0) + 72;
      const visibleBottom = (vv?.offsetTop ?? 0) + (vv?.height ?? window.innerHeight) - 32;
      const rect = target.getBoundingClientRect();
      if (rect.top < visibleTop || rect.bottom > visibleBottom) {
        target.scrollIntoView({behavior: 'smooth', block: 'center', inline: 'nearest'});
      }
    }, 240);
  };

  document.addEventListener('focusin', (e) => {
    if (isEditableField(e.target)) {
      ensureVisibleAboveKeyboard(e.target);
    }
  });

  window.visualViewport?.addEventListener('resize', () => {
    if (isEditableField(document.activeElement)) {
      ensureVisibleAboveKeyboard(document.activeElement);
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
