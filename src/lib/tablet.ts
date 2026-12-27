import { useSyncExternalStore } from 'react';

// MOCKUP: Operator Hub on an enrolled tablet (ophub_beta docs/tablet.md). It's kept in this browser
// only, and nothing here is secure: the real checks belong on the server. What needs a PIN or a sign-in
// follows admin_beta docs/seat-actions.md.

// Everyday: nobody signed in. PIN: a manager's PIN was entered. Login: a manager signed in.
export type TabletMode = 'everyday' | 'pin' | 'login';
export type TabletStatus = 'active' | 'suspended' | 'lost';
export interface EnrolledTablet { name: string; storeId: string; storeName: string; status: TabletStatus }

// What else Save can do when only some of the changes need the PIN
export interface PinAlternative { label: string; run: () => void }

interface Snapshot {
  on: boolean;
  // None until it's enrolled
  tablet: EnrolledTablet | null;
  mode: TabletMode;
  person: string | null;
  screen: 'manager' | 'pin' | 'login' | 'move' | null;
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

function load(): Pick<Snapshot, 'on' | 'tablet'> {
  let saved: Pick<Snapshot, 'on' | 'tablet'> = { on: false, tablet: null };
  try {
    saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    const url = new URL(window.location.href);
    if (url.searchParams.get('tablet') === '1') {
      saved.on = true;
      // Off the address, so leaving the mockup isn't undone by a refresh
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
  try { localStorage.setItem(KEY, JSON.stringify({ on: state.on, tablet: state.tablet })); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
}

export function useTablet() {
  const s = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
  return {
    ...s,
    // No header bar
    bare: s.on && s.mode !== 'login',
    // Shows a lock, and asks for the PIN
    pinLocked: s.on && s.mode === 'everyday',
    // Left out until a manager signs in
    needsLogin: s.on && s.mode !== 'login',
  };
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
export const startOver = () => set({ ...EVERYDAY, tablet: null });
export const startMockup = () => set({ ...EVERYDAY, on: true });
export const leaveMockup = () => { afterPin = null; set({ ...EVERYDAY, on: false }); };
