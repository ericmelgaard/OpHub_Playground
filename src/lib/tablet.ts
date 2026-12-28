import { useSyncExternalStore } from 'react';

// MOCKUP: Operator Hub on an enrolled tablet (ophub_beta docs/tablet.md). It's kept in this browser
// only, and nothing here is secure: the real checks belong on the server. What needs a PIN or a sign-in
// follows admin_beta docs/seat-actions.md.

// Everyday: nobody signed in. PIN: a manager's PIN was entered. Login: a manager signed in.
export type TabletMode = 'everyday' | 'pin' | 'login';
export type TabletStatus = 'active' | 'suspended' | 'lost';

// What staff can do on it without a PIN: the tablet's seat. Full is everything here, Free only looks, and
// Limited is Free plus what's switched on.
export type TabletLevel = 'full' | 'limited' | 'free';
export interface TabletCan {
  // Products on and off. Included in `days`
  toggle: boolean;
  // One day of a label. Included in `weeks`
  days: boolean;
  // Every day at once, the Core Menu, and what reaches a label's whole week (order, removing)
  weeks: boolean;
  substitute: boolean;
  // The Products page
  products: boolean;
}
export interface TabletSeat { level: TabletLevel; can: TabletCan }
const ALL: TabletCan = { toggle: true, days: true, weeks: true, substitute: true, products: true };
const NOTHING: TabletCan = { toggle: false, days: false, weeks: false, substitute: false, products: false };
// Where a new tablet starts
export const NEW_SEAT: TabletSeat = { level: 'limited', can: { ...ALL, products: false } };
// What a manager does on a tablet: always there, and it asks for the PIN. In Operator Hub a person's seat can
// leave each of them out, so the screens ask for them by name.
export interface ManagerCan {
  // Setting it up, not choosing its products
  autoFill: boolean;
  image: boolean;
  // Stations that left the menu: keep, remove, rename
  stations: boolean;
  // Copy, repeat, empty or reset a week for all labels
  allLabels: boolean;
}
const managerCan = (can: TabletCan): ManagerCan => ({ autoFill: true, image: true, stations: true, allLabels: can.weeks });
const allowed = (seat: TabletSeat): TabletCan => (seat.level === 'full' ? ALL : seat.level === 'free' ? NOTHING : seat.can);

// Turning one on brings what it includes; turning one off takes what includes it
export function withCan(can: TabletCan, key: keyof TabletCan, on: boolean): TabletCan {
  const next = { ...can, [key]: on };
  if (on && key === 'weeks') next.days = true;
  if (on && (key === 'weeks' || key === 'days')) next.toggle = true;
  if (!on && key === 'toggle') next.days = false;
  if (!on && (key === 'toggle' || key === 'days')) next.weeks = false;
  return next;
}

export interface EnrolledTablet { name: string; storeId: string; storeName: string; status: TabletStatus; seat: TabletSeat }

// What else Save can do when only some of the changes need the PIN
export interface PinAlternative { label: string; run: () => void }

interface Snapshot {
  on: boolean;
  // None until it's enrolled
  tablet: EnrolledTablet | null;
  mode: TabletMode;
  person: string | null;
  screen: 'manager' | 'pin' | 'login' | 'move' | 'level' | null;
  other: PinAlternative | null;
  // Wrong PINs in a row, and when it can be tried again
  wrong: number;
  blockedUntil: number;
}

export const SAMPLE_PIN = '123456';
export const SAMPLE_PEOPLE = ['Sample Manager', 'Sample Shift Lead'];
export const PIN_TRIES = 5;
export const BLOCK_MINUTES = 15;
export const IDLE_MS = 5 * 60_000;
export const WARN_MS = 30_000;

const KEY = 'tabletMockup';
const EVERYDAY = { mode: 'everyday', person: null, screen: null, other: null } as const;

// It always opens as the desktop app: only the tablet's enrollment is remembered, not that it was showing.
function load(): Pick<Snapshot, 'on' | 'tablet'> {
  const saved: Pick<Snapshot, 'on' | 'tablet'> = { on: false, tablet: null };
  try {
    saved.tablet = JSON.parse(localStorage.getItem(KEY) ?? '{}').tablet ?? null;
    // Enrolled before there were levels
    if (saved.tablet && !saved.tablet.seat) saved.tablet = { ...saved.tablet, seat: { ...NEW_SEAT, level: 'full' } };
    const url = new URL(window.location.href);
    if (url.searchParams.get('tablet') === '1') {
      saved.on = true;
      // Off the address, so a refresh opens the desktop app
      url.searchParams.delete('tablet');
      window.history.replaceState(window.history.state, '', url);
    }
  } catch { /* storage unavailable */ }
  return saved;
}

let state: Snapshot = { ...load(), ...EVERYDAY, wrong: 0, blockedUntil: 0 };
let afterPin: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<Snapshot>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify({ tablet: state.tablet })); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
}

export function useTablet() {
  const s = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
  const can = s.on && s.mode === 'everyday' && s.tablet ? allowed(s.tablet.seat) : ALL;
  return {
    ...s,
    // No header bar
    bare: s.on && s.mode !== 'login',
    // Shows a lock, and asks for the PIN
    pinLocked: s.on && s.mode === 'everyday',
    // Left out until a manager signs in
    needsLogin: s.on && s.mode !== 'login',
    // What's there. A manager's own seat decides once they're in
    can: { ...can, ...managerCan(can) },
  };
}

// A manager is changing labels on a tablet whose staff can't: saving it after a lock needs the PIN
export function managersOnly(): boolean {
  if (!state.on || state.mode === 'everyday' || !state.tablet) return false;
  const { weeks, substitute } = allowed(state.tablet.seat);
  return !weeks || !substitute;
}

// Runs it now, or after the PIN
export function askPin(then: () => void, other: PinAlternative | null = null) {
  if (!state.on || state.mode !== 'everyday') { then(); return; }
  afterPin = then;
  set({ screen: 'pin', other });
}
export const withPin = (then: () => void) => () => askPin(then);

export function enterPin(person: string, pin: string): boolean {
  if (Date.now() < state.blockedUntil) return false;
  if (pin !== SAMPLE_PIN) {
    const wrong = state.wrong + 1;
    set(wrong >= PIN_TRIES ? { wrong: 0, blockedUntil: Date.now() + BLOCK_MINUTES * 60_000 } : { wrong });
    return false;
  }
  const then = afterPin;
  afterPin = null;
  set({ mode: 'pin', person, screen: null, other: null, wrong: 0 });
  // Straight away: picking a file only works during the tap itself
  then?.();
  return true;
}

export const signIn = (person: string) => { afterPin = null; set({ mode: 'login', person, screen: null, other: null, wrong: 0, blockedUntil: 0 }); };
export const lock = () => { afterPin = null; set(EVERYDAY); };
export const openScreen = (screen: Snapshot['screen']) => { afterPin = null; set({ screen, other: null }); };
export const enroll = (tablet: Omit<EnrolledTablet, 'status'>) => set({ ...EVERYDAY, tablet: { ...tablet, status: 'active' } });

// The mockup's own controls
export const unblock = () => set({ blockedUntil: 0, wrong: 0 });
export const setStatus = (status: TabletStatus) => { if (state.tablet) set({ ...EVERYDAY, tablet: { ...state.tablet, status } }); };
export const setSeat = (seat: TabletSeat) => { if (state.tablet) set({ ...EVERYDAY, tablet: { ...state.tablet, seat } }); };
export const startOver = () => set({ ...EVERYDAY, tablet: null });
export const startMockup = () => set({ ...EVERYDAY, on: true });
export const leaveMockup = () => { afterPin = null; set({ ...EVERYDAY, on: false }); };
