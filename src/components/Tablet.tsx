import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight, Delete, KeyRound, Lock, LogIn, MoreHorizontal, Search, Store, TabletSmartphone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  BLOCK_MINUTES, IDLE_MS, PIN_TRIES, SAMPLE_PEOPLE, SAMPLE_PIN, WARN_MS,
  NEW_SEAT, enroll, enterPin, leaveMockup, lock, openScreen, setSeat, setStatus, signIn, startOver, unblock, useTablet, withCan,
  type EnrolledTablet, type TabletCan, type TabletLevel, type TabletSeat,
} from '../lib/tablet';

// MOCKUP: the screens of an enrolled tablet (ophub_beta docs/tablet.md). The rules are in lib/tablet.ts.

// On a button that asks for the PIN
export function PinLock() {
  const { pinLocked } = useTablet();
  return pinLocked ? <Lock role="img" aria-label="Needs a manager PIN" className="h-3.5 w-3.5 flex-shrink-0 opacity-70" /> : null;
}

// A button that puts a product on a label: left out where the tablet's level doesn't let staff
export function AddsToLabels({ children }: { children: ReactNode }) {
  return useTablet().can.days ? <>{children}</> : null;
}

interface TabletStore { id: string; name: string }

export function TabletScreens({ stores }: { stores: TabletStore[] }) {
  const { on, tablet, mode, screen } = useTablet();
  if (!on) return null;
  if (!tablet || screen === 'move') return <Enroll key={screen} stores={stores} moving={tablet ?? undefined} />;
  if (tablet.status !== 'active') return <Stopped />;
  return (
    <>
      {screen === 'manager' && <ManagerChoice />}
      {screen === 'pin' && <PinDialog />}
      {screen === 'level' && <LevelDialog />}
      {screen === 'login' && <Login onDone={signIn} onCancel={() => openScreen(null)} />}
      {mode !== 'everyday' && <IdleLock />}
    </>
  );
}

// In place of the header bar, at the top of the pages: which tablet this is, and the way in for managers
export function TabletTop() {
  const { on, mode, tablet } = useTablet();
  if (!on || mode !== 'everyday' || !tablet) return null;
  return (
    <div className="flex items-center gap-2 px-4 sm:px-6 lg:px-8 pt-3">
      <TabletName />
      <MockupMenu />
      <Button variant="outline" onClick={() => openScreen('manager')} className="h-12 gap-2">
        <KeyRound className="h-4 w-4" /> Manager
      </Button>
    </div>
  );
}

function TabletName() {
  const { tablet } = useTablet();
  return (
    <p className="flex-1 min-w-0 truncate text-sm">
      <span className="font-semibold text-gray-900 dark:text-white">{tablet?.name}</span>
      <span className="text-gray-500 dark:text-gray-400"> · {tablet?.storeName}</span>
    </p>
  );
}

// Who's using the tablet as a manager. It stays on every page, so it can be locked from anywhere.
export function TabletStrip() {
  const { on, mode, person, tablet } = useTablet();
  if (!on || mode === 'everyday' || !tablet) return null;
  const login = mode === 'login';
  return (
    <div className={`fixed inset-x-0 ${login ? 'top-16' : 'top-0'} z-[44] h-14 flex items-center gap-2 px-4 border-b border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950`}>
      <p className="flex-1 min-w-0 truncate text-sm text-gray-900 dark:text-white">
        <span className="font-semibold">{person}</span>
        <span className="text-gray-600 dark:text-gray-300">{login ? ' is signed in on ' : ' · PIN entered on '}{tablet.name}</span>
      </p>
      {login ? (
        <Button variant="outline" onClick={() => openScreen('move')} className="h-12">Move tablet</Button>
      ) : (
        <Button variant="outline" onClick={() => openScreen('login')} className="h-12">Sign in</Button>
      )}
      <Button variant="outline" onClick={lock} className="h-12 gap-2"><Lock className="h-4 w-4" /> Lock</Button>
    </div>
  );
}

// Not part of the design: what Admin will do to a tablet, and the way out
function MockupMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-12 gap-2 text-gray-500 dark:text-gray-400"><MoreHorizontal className="h-4 w-4" /> Mockup</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem className="min-h-12" onSelect={() => openScreen('level')}>Change its level, as Admin would</DropdownMenuItem>
        <DropdownMenuItem className="min-h-12" onSelect={() => setStatus('suspended')}>Suspend it, as Admin would</DropdownMenuItem>
        <DropdownMenuItem className="min-h-12" onSelect={() => setStatus('lost')}>Report it lost</DropdownMenuItem>
        <DropdownMenuItem className="min-h-12" onSelect={startOver}>Enroll it again</DropdownMenuItem>
        <DropdownMenuItem className="min-h-12" onSelect={leaveMockup}>Leave tablet mockup</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---- Dialogs ----

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  // Escape closes this, not the page behind it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        className="w-full max-w-sm max-h-full overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl outline-none">
        <div className="flex items-center gap-2 pl-4 pr-1 py-1">
          <h3 className="flex-1 min-w-0 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="h-12 w-12 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
const close = () => openScreen(null);

function ManagerChoice() {
  return (
    <Dialog title="Manager" onClose={close}>
      <div className="p-4 pt-0 space-y-2">
        <Choice icon={KeyRound} title="Enter PIN" text="Every label change, Auto Fill, images, weeks for all labels, keeping and archiving" onClick={() => openScreen('pin')} />
        <Choice icon={LogIn} title="Sign in" text="Everything your seat allows: products, settings, moving this tablet" onClick={() => openScreen('login')} />
      </div>
    </Dialog>
  );
}

function Choice({ icon: Icon, title, text, onClick }: { icon: typeof Lock; title: string; text?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="w-full min-h-16 p-3 flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 text-left hover:border-sky-500">
      <Icon className="h-5 w-5 flex-shrink-0 text-gray-500 dark:text-gray-400" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-gray-900 dark:text-white">{title}</span>
        {text && <span className="block text-xs text-gray-500 dark:text-gray-400">{text}</span>}
      </span>
      <ChevronRight className="h-4 w-4 flex-shrink-0 text-gray-400" />
    </button>
  );
}

function PinDialog() {
  const { wrong, blockedUntil, other } = useTablet();
  const [person, setPerson] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const now = useNow();
  const blocked = blockedUntil > now;

  const press = (digit: string) => {
    if (!person || blocked) return;
    const next = pin + digit;
    if (next.length < SAMPLE_PIN.length) { setPin(next); return; }
    setPin('');
    enterPin(person, next);
  };
  const back = () => setPin(p => p.slice(0, -1));
  const keys = useRef({ press, back });
  keys.current = { press, back };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) keys.current.press(e.key);
      else if (e.key === 'Backspace') keys.current.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (blocked) {
    return (
      <Dialog title="Too many wrong PINs" onClose={close}>
        <div className="p-4 pt-0 space-y-3 text-sm text-gray-600 dark:text-gray-300">
          <p>Try again in {Math.min(BLOCK_MINUTES, Math.ceil((blockedUntil - now) / 60_000))} min, or sign in instead. The rest of the tablet works as usual.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-12" onClick={() => openScreen('login')}>Sign in</Button>
            <Button variant="ghost" className="h-12" onClick={unblock}>Mockup: unlock now</Button>
          </div>
        </div>
      </Dialog>
    );
  }
  if (!person) {
    return (
      <Dialog title="Who's entering a PIN?" onClose={close}>
        <div className="p-4 pt-0 space-y-2">
          {SAMPLE_PEOPLE.map(p => <Choice key={p} icon={KeyRound} title={p} onClick={() => setPerson(p)} />)}
          {other && (
            <Button variant="outline" className="w-full h-12" onClick={() => { close(); other.run(); }}>{other.label}</Button>
          )}
        </div>
      </Dialog>
    );
  }
  const left = PIN_TRIES - wrong;
  return (
    <Dialog title={`${person}'s PIN`} onClose={close}>
      <div className="p-4 pt-0">
        <div role="status" aria-label={`${pin.length} of ${SAMPLE_PIN.length} digits`} className="flex justify-center gap-3 py-3">
          {[...SAMPLE_PIN].map((_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 ${i < pin.length ? 'bg-brand-action border-brand-action' : 'border-gray-400 dark:border-gray-500'}`} />
          ))}
        </div>
        <p role="alert" className="min-h-5 text-center text-sm text-red-600 dark:text-red-400">
          {wrong > 0 && pin === '' && `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left, then it locks for ${BLOCK_MINUTES} minutes.`}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <Key key={d} label={d} onClick={() => press(d)} />)}
          <span />
          <Key label="0" onClick={() => press('0')} />
          <Key label="Delete last digit" onClick={back}><Delete className="mx-auto h-6 w-6" /></Key>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button variant="ghost" className="h-12" onClick={() => { setPerson(null); setPin(''); }}>Not you?</Button>
          <p className="flex-1 text-right text-xs text-gray-500 dark:text-gray-400">Mockup: the PIN is {SAMPLE_PIN}</p>
        </div>
      </div>
    </Dialog>
  );
}

function Key({ label, onClick, children }: { label: string; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="h-16 rounded-lg border border-gray-200 dark:border-gray-700 text-2xl font-medium text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-700 active:bg-sky-50 dark:active:bg-sky-900/30">
      {children ?? label}
    </button>
  );
}

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// Five minutes without a touch puts it back to Everyday, with a warning first
function IdleLock() {
  const { mode } = useTablet();
  const last = useRef(Date.now());
  const now = useNow();
  const left = last.current + IDLE_MS - now;
  const warning = left <= WARN_MS;
  const warned = useRef(warning);
  warned.current = warning;
  useEffect(() => {
    // Once it warns, only Stay counts
    const touched = () => { if (!warned.current) last.current = Date.now(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach(e => window.addEventListener(e, touched, true));
    return () => events.forEach(e => window.removeEventListener(e, touched, true));
  }, []);
  useEffect(() => { if (left <= 0) lock(); }, [left]);
  const [, stay] = useState(0);
  if (!warning) return null;
  const onStay = () => { last.current = Date.now(); stay(Date.now()); };
  return (
    <Dialog title="Still there?" onClose={onStay}>
      <div className="p-4 pt-0 space-y-4 text-sm text-gray-600 dark:text-gray-300">
        <p>
          The tablet locks in {Math.max(0, Math.ceil(left / 1000))} seconds. Label changes you haven't saved stay here.
          {mode === 'login' && " A product or settings page you haven't saved is closed."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-12" onClick={lock}>Lock now</Button>
          <Button className="h-12" onClick={onStay}>Stay</Button>
        </div>
      </div>
    </Dialog>
  );
}

// ---- Level ----

const LEVELS: { level: TabletLevel; title: string; text: string }[] = [
  { level: 'free', title: 'Free', text: "Only look at the labels and what's on them" },
  { level: 'limited', title: 'Limited', text: 'Free, plus what you switch on here' },
  { level: 'full', title: 'Full', text: "Change labels and weeks, substitute, and see Products" },
];
const CHOICES: { key: keyof TabletCan; title: string; text: string }[] = [
  { key: 'toggle', title: 'Turn products on and off', text: "What's already on a label" },
  { key: 'days', title: 'Change one day', text: 'Add products to a label for a day' },
  { key: 'weeks', title: 'Change whole weeks', text: 'Every day at once, the order, removing, and the Core Menu' },
  { key: 'substitute', title: 'Substitute', text: 'Another product in its place, for one day' },
  { key: 'products', title: 'Products page', text: 'Look up products and what labels they are on' },
];

function LevelPicker({ seat, onChange }: { seat: TabletSeat; onChange: (seat: TabletSeat) => void }) {
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Level" className="space-y-2">
        {LEVELS.map(({ level, title, text }) => (
          <button key={level} type="button" role="radio" aria-checked={seat.level === level} onClick={() => onChange({ ...seat, level })}
            className={`w-full min-h-14 px-3 py-2 flex items-center gap-3 rounded-lg border text-left ${seat.level === level ? 'border-brand-action bg-sky-50 dark:bg-sky-900/30' : 'border-gray-200 dark:border-gray-700 hover:border-sky-500'}`}>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-gray-900 dark:text-white">{title}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{text}</span>
            </span>
            {seat.level === level && <Check className="h-4 w-4 flex-shrink-0 text-sky-700 dark:text-sky-300" />}
          </button>
        ))}
      </div>
      {seat.level === 'limited' && (
        <div className="rounded-lg border border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
          {CHOICES.map(({ key, title, text }) => (
            <button key={key} type="button" role="switch" aria-checked={seat.can[key]} onClick={() => onChange({ ...seat, can: withCan(seat.can, key, !seat.can[key]) })}
              className="w-full min-h-14 px-3 py-2 flex items-center gap-3 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-gray-900 dark:text-white">{title}</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">{text}</span>
              </span>
              <span aria-hidden className={`h-6 w-11 flex-shrink-0 rounded-full p-0.5 transition-colors ${seat.can[key] ? 'bg-brand-action' : 'bg-gray-300 dark:bg-gray-600'}`}>
                <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${seat.can[key] ? 'translate-x-5' : ''}`} />
              </span>
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">A manager can still do more here, with a PIN or by signing in.</p>
    </div>
  );
}

function LevelDialog() {
  const { tablet } = useTablet();
  const [seat, setSeatHere] = useState(tablet!.seat);
  return (
    <Dialog title="What staff can do without a PIN" onClose={close}>
      <div className="p-4 pt-0 space-y-4">
        <LevelPicker seat={seat} onChange={setSeatHere} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-12" onClick={close}>Cancel</Button>
          <Button className="h-12" onClick={() => setSeat(seat)}>Save</Button>
        </div>
      </div>
    </Dialog>
  );
}

// ---- Full screens ----

function Full({ title, children }: { title: string; children: ReactNode }) {
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[90] overflow-y-auto bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white">
      <div className="min-h-full flex flex-col items-center justify-center p-6">
        <div className="mb-6 flex items-center gap-2">
          <img src="/wand-level.webp" alt="WAND Digital" className="h-8 w-8 object-contain" />
          <span className="text-lg font-semibold text-brand-navy dark:text-white">Operator Hub</span>
        </div>
        <div className="w-full max-w-md rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 space-y-4 shadow-sm">
          <h1 className="text-xl font-semibold">{title}</h1>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Login({ title = 'Manager login', text = 'Sign in with your WAND account. The header bar comes back, and you can do what your own seat allows.', onDone, onCancel, cancelLabel = 'Cancel' }: {
  title?: string; text?: string; onDone: (person: string) => void; onCancel: () => void; cancelLabel?: string;
}) {
  return (
    <Full title={title}>
      <p className="text-sm text-gray-600 dark:text-gray-300">{text}</p>
      <p className="rounded-lg bg-gray-100 dark:bg-gray-700 p-3 text-sm text-gray-600 dark:text-gray-300">
        Mockup: WAND's sign-in page opens here. Don't type a real password in the playground.
      </p>
      <Button className="w-full h-12" onClick={() => onDone(SAMPLE_PEOPLE[0])}>Continue as a sample manager</Button>
      <Button variant="ghost" className="w-full h-12" onClick={onCancel}>{cancelLabel}</Button>
    </Full>
  );
}

// Setting the tablet up, or moving it to another store (`moving`; its level stays)
function Enroll({ stores, moving }: { stores: TabletStore[]; moving?: EnrolledTablet }) {
  const [step, setStep] = useState<'start' | 'store' | 'name' | 'level' | 'done'>(moving ? 'store' : 'start');
  const [query, setQuery] = useState('');
  const [store, setStore] = useState<TabletStore | null>(null);
  const [name, setName] = useState(moving?.name ?? '');
  const [seat, setSeatHere] = useState(moving?.seat ?? NEW_SEAT);

  if (step === 'start') {
    return (
      <Login
        title="This tablet isn't set up yet"
        text="Sign in to add it to a store. You're signed out again when it's done, and the tablet stays on for everyone who works there."
        onDone={() => setStep('store')}
        onCancel={leaveMockup}
        cancelLabel="Leave tablet mockup"
      />
    );
  }
  if (step === 'store') {
    const found = stores.filter(s => s.name.toLowerCase().includes(query.trim().toLowerCase()));
    const shown = found.slice(0, 50);
    return (
      <Full title={moving ? `Move ${moving.name}` : 'Which store is it for?'}>
        <label className="flex items-center gap-2 h-12 px-3 rounded-lg border border-gray-300 dark:border-gray-600">
          <Search className="h-4 w-4 text-gray-400" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search stores" aria-label="Search stores" className="flex-1 min-w-0 bg-transparent text-sm outline-none" />
        </label>
        <div role="radiogroup" aria-label="Store" className="max-h-[40vh] overflow-y-auto space-y-1">
          {shown.map(s => (
            <button key={s.id} type="button" role="radio" aria-checked={store?.id === s.id} onClick={() => setStore(s)}
              className={`w-full min-h-12 px-3 flex items-center gap-3 rounded-lg text-left text-sm ${store?.id === s.id ? 'bg-sky-50 dark:bg-sky-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
              <Store className="h-4 w-4 flex-shrink-0 text-gray-400" />
              <span className="flex-1 min-w-0">{s.name}</span>
              {store?.id === s.id && <Check className="h-4 w-4 text-sky-700 dark:text-sky-300" />}
            </button>
          ))}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{stores.length ? 'No stores match.' : 'Loading stores…'}</p>}
          {found.length > shown.length && <p className="py-3 text-center text-sm text-gray-500 dark:text-gray-400">Search to see the other {(found.length - shown.length).toLocaleString()} stores.</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-12" onClick={moving ? close : () => setStep('start')}>{moving ? 'Cancel' : 'Back'}</Button>
          <Button className="h-12" disabled={!store} onClick={() => setStep('name')}>Next</Button>
        </div>
      </Full>
    );
  }
  if (step === 'name') {
    return (
      <Full title="Name this tablet">
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (name.trim()) setStep(moving ? 'done' : 'level'); }}>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Name</span>
            <input autoFocus value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Kitchen tablet" className="w-full h-12 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent outline-none focus:border-sky-500" />
            <span className="block text-xs text-gray-500 dark:text-gray-400">Where it's used. Changes made on it show this name.</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-12" onClick={() => setStep('store')}>Back</Button>
            <Button className="h-12" disabled={!name.trim()}>{moving ? 'Move it' : 'Next'}</Button>
          </div>
        </form>
      </Full>
    );
  }
  if (step === 'level') {
    return (
      <Full title="What can staff do on it without a PIN?">
        <LevelPicker seat={seat} onChange={setSeatHere} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-12" onClick={() => setStep('name')}>Back</Button>
          <Button className="h-12" onClick={() => setStep('done')}>Finish</Button>
        </div>
      </Full>
    );
  }
  return (
    <Full title={`${name.trim()} is ready`}>
      <p className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300">
        <TabletSmartphone className="h-5 w-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>It's set up for {store!.name}. You're signed out, and the tablet stays on.</span>
      </p>
      <Button className="w-full h-12" onClick={() => enroll({ name: name.trim(), storeId: store!.id, storeName: store!.name, seat })}>Start using it</Button>
    </Full>
  );
}

// Suspended or reported lost, from Admin
function Stopped() {
  const { tablet } = useTablet();
  const lost = tablet!.status === 'lost';
  return (
    <Full title={lost ? 'This tablet was reported lost' : 'This tablet is suspended'}>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        {lost ? `If you found it, please bring it back to ${tablet!.storeName}.`
          : `${tablet!.name} can't be used right now. The labels keep showing what they have. Ask your manager, or WAND support.`}
      </p>
      <Button variant="ghost" className="w-full h-12" onClick={() => setStatus('active')}>Mockup: turn it back on</Button>
    </Full>
  );
}
