import { lazy, Suspense, useState } from 'react';
import { createHashRouter, NavLink, Outlet, RouterProvider } from 'react-router-dom';
import { Loading, StorageBanner, Toasts } from './components/ui';
import { useRecallQueue } from './data/hooks';
import { fa } from './lib/dates';
import { isSignedIn } from './lib/auth';
import LessonPage from './features/lesson/LessonPage';
import LoginPage from './features/login/LoginPage';
import ReviewPage from './features/review/ReviewPage';
import RoadmapPage from './features/roadmap/RoadmapPage';
import SettingsPage from './features/settings/SettingsPage';
import SpeakPage from './features/speak/SpeakPage';
import TodayPage from './features/today/TodayPage';

const EvidencePage = lazy(() => import('./features/evidence/EvidencePage'));

const ICONS: Record<string, string> = {
  today: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  roadmap: 'M4 6h16M4 12h16M4 18h10',
  speak: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  review: 'M4 12a8 8 0 1 1 3 6.2M4 12V7m0 5h5',
  evidence: 'M5 20V10m7 10V4m7 16v-7',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6',
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

const NAV = [
  { to: '/', label: 'امروز', icon: 'today' },
  { to: '/roadmap', label: 'مسیر', icon: 'roadmap' },
  { to: '/speak', label: 'گفتگو', icon: 'speak' },
  { to: '/review', label: 'مرور', icon: 'review' },
  { to: '/evidence', label: 'شواهد', icon: 'evidence' },
  { to: '/settings', label: 'تنظیمات', icon: 'settings' },
] as const;

function Shell() {
  const rq = useRecallQueue();
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-white focus:p-2">
        پرش به محتوا
      </a>
      <nav
        aria-label="بخش‌های برنامه"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:static md:order-first md:border-b md:border-t-0 md:bg-transparent"
      >
        <ul className="mx-auto flex max-w-3xl">
          {NAV.map((n) => (
            <li key={n.to} className="flex-1">
              <NavLink
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[0.7rem] font-semibold md:flex-row md:gap-2 md:text-sm ${
                    isActive ? 'text-brand-dark' : 'text-stone-600 hover:text-brand-dark'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`rounded-full px-3 py-0.5 ${isActive ? 'bg-brand-soft' : ''}`}>
                      <Icon name={n.icon} />
                    </span>
                    <span>{n.label}</span>
                    {n.to === '/review' && rq.queue.length > 0 && (
                      <span className="absolute end-[18%] top-1 rounded-full bg-amber-600 px-1.5 text-[0.65rem] leading-5 text-white md:static">
                        <span className="sr-only">موارد سررسید: </span>
                        {fa(rq.queue.length)}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" className="flex-1 px-3 pb-28 pt-4 sm:px-4 md:pb-10">
        <div className="mb-3">
          <StorageBanner />
        </div>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

const router = createHashRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <TodayPage /> },
      { path: '/roadmap', element: <RoadmapPage /> },
      { path: '/speak', element: <SpeakPage /> },
      { path: '/review', element: <ReviewPage /> },
      { path: '/evidence', element: <EvidencePage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
  { path: '/lesson/:dayId', element: <LessonPage /> },
  { path: '*', element: <Shell /> },
]);

export default function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn);
  return (
    <>
      <Toasts />
      {signedIn ? <RouterProvider router={router} /> : <LoginPage onSignedIn={() => setSignedIn(true)} />}
    </>
  );
}
