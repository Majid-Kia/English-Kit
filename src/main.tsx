import '@fontsource-variable/vazirmatn';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { openDatabase } from './data/db';
import { seedIfNeeded } from './data/repo';
import { initFlags, toast, useUI } from './state/ui';

async function boot() {
  const flags = initFlags();
  const kind = await openDatabase({ forceMemory: flags.memoryStore });
  useUI.getState().setStorage(kind);
  await seedIfNeeded();
  // Ask the browser to keep this origin's data; it may still decline.
  if (kind === 'idb') void navigator.storage?.persist?.().catch(() => false);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useUI.getState().setInstallEvent(e as Parameters<ReturnType<typeof useUI.getState>['setInstallEvent']>[0]);
  });

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  if (import.meta.env.PROD) {
    const update = registerSW({
      onOfflineReady: () => toast('برنامه برای استفادهٔ بدون اینترنت آماده است.', 'success'),
      onNeedRefresh: () => {
        toast('نسخهٔ تازهٔ برنامه آماده است و با باز شدن بعدی فعال می‌شود.');
        void update(false);
      },
    });
  }
}

boot().catch((e) => {
  console.error(e);
  const root = document.getElementById('root');
  if (root) {
    root.textContent =
      'برنامه نتوانست شروع شود. صفحه را تازه کن. اگر تکرار شد، مرورگر را در حالت معمولی (نه خصوصی) باز کن یا مرورگر دیگری را امتحان کن.';
    root.setAttribute('style', 'padding:24px;font-family:Tahoma,sans-serif;line-height:2');
  }
});
