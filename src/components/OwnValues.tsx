import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { VariantField } from '../types';
import { plainText, sameText } from '../lib/richText';
import { RichTextEditor } from './RichTextEditor';
import { money } from './ProductVariants';

// The values a station (or one of a custom product's dayparts) can have of its own: name, portion, price
// and description. Each says where it comes from, with a way back once it's changed.

export type OwnField = VariantField;
export type OwnText = Partial<Record<OwnField, string>>;
// What a field is without a value of its own, and whose that is
export type Inherited = (f: OwnField) => { value: string; from: string };

const norm = (f: OwnField, v: string) =>
  f === 'price' ? (v.trim() ? (parseFloat(v) || 0).toFixed(2) : '')
  : f === 'description' ? (plainText(v).trim() ? v.trim() : '')
  : v.trim();
export const fill = (fields: readonly OwnField[], local: OwnText, inherited: Inherited): OwnText =>
  Object.fromEntries(fields.map(f => [f, local[f] ?? norm(f, inherited(f).value)]));
// Only what differs from what it inherits; blank = inherited
export const localOf = (fields: readonly OwnField[], values: OwnText, inherited: Inherited): OwnText =>
  Object.fromEntries(fields
    .map(f => [f, norm(f, values[f] ?? '')] as const)
    .filter(([f, v]) => v !== '' && !(f === 'description' ? sameText(v, inherited(f).value) : v === norm(f, inherited(f).value))));

export function ValueFields({ fields, values, onChange, inherited }: {
  fields: readonly OwnField[];
  values: OwnText;
  onChange: (next: OwnText) => void;
  inherited: Inherited;
}) {
  const set = (f: OwnField, v: string) => onChange({ ...values, [f]: v });
  const base = (f: OwnField) => norm(f, inherited(f).value);
  const local = localOf(fields, values, inherited);
  const mark = (f: OwnField) => local[f] !== undefined && (
    <span className="inline-flex items-center gap-1.5 ml-2 text-xs font-normal">
      <span title="Set only here" className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">Local</span>
      <button type="button" onClick={() => set(f, base(f))} className="text-sky-700 dark:text-sky-400 hover:underline">
        Use {inherited(f).from === 'the product' ? 'product' : inherited(f).from}
      </button>
    </span>
  );
  const hint = (f: OwnField) => (
    <p className="text-xs text-gray-500 dark:text-gray-400">
      From {inherited(f).from}{local[f] !== undefined && f !== 'description' ? `: ${f === 'price' ? money(base(f)) : base(f) || 'none'}` : ''}
    </p>
  );
  const portion = fields.includes('portion');
  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center min-h-5"><Label htmlFor="own-name">Name</Label>{mark('name')}</div>
        <Input id="own-name" value={values.name ?? ''} onChange={e => set('name', e.target.value)} placeholder={base('name')} />
        {hint('name')}
      </div>
      <div className={portion ? 'grid grid-cols-2 gap-3' : undefined}>
        <div className="space-y-1.5">
          <div className="flex items-center min-h-5"><Label htmlFor="own-price">Price</Label>{mark('price')}</div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
            <Input id="own-price" value={values.price ?? ''} onChange={e => set('price', e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" placeholder={base('price')} className="pl-6 tabular-nums" />
          </div>
          {hint('price')}
        </div>
        {portion && (
          <div className="space-y-1.5">
            <div className="flex items-center min-h-5"><Label htmlFor="own-portion">Portion</Label>{mark('portion')}</div>
            <Input id="own-portion" value={values.portion ?? ''} onChange={e => set('portion', e.target.value)} placeholder={base('portion') || 'e.g. slice'} />
            {hint('portion')}
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center min-h-5"><Label htmlFor="own-description">Description</Label>{mark('description')}</div>
        <RichTextEditor id="own-description" value={values.description ?? ''} onChange={v => set('description', v)} placeholder="Same as the product" ariaLabel="Description" />
        {hint('description')}
      </div>
    </>
  );
}

// One station's, saved with the page as they're typed. Give it a key per station: it keeps what's being
// typed, so a field can be cleared on the way to a new value.
export function OwnValues({ fields, local, onChange, inherited }: {
  fields: readonly OwnField[];
  local: OwnText;
  onChange: (local: OwnText) => void;
  inherited: Inherited;
}) {
  const [values, setValues] = useState(() => fill(fields, local, inherited));
  return (
    <ValueFields
      fields={fields}
      values={values}
      inherited={inherited}
      onChange={next => { setValues(next); onChange(localOf(fields, next, inherited)); }}
    />
  );
}
