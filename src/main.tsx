import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installOverflowTitles } from './lib/overflowTitles';

// Cut-off names show their full text on hover and focus
installOverflowTitles();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Dev only: `await seedShowcaseWeek()` in the console rebuilds this week (or the week starting on
// the Sunday given) so every label state shows. See src/lib/showcaseWeek.ts.
if (import.meta.env.DEV) {
  (window as unknown as { seedShowcaseWeek: (weekStart?: string) => Promise<string> }).seedShowcaseWeek = async (weekStart?: string) => {
    const [{ api }, { buildShowcaseWeek }, { getWeekStartString }] = await Promise.all([
      import('./services/api'), import('./lib/showcaseWeek'), import('./lib/weekSchedule'),
    ]);
    const week = weekStart ?? getWeekStartString(0);
    const [devices, items] = await Promise.all([api.getDevices(), api.getMenuItems()]);
    const schedules = buildShowcaseWeek(devices, items, week);
    await api.pasteWeekSchedule(week, schedules);
    return `Saved the showcase week of ${week} for ${schedules.length} labels. Reload to see it.`;
  };
}
