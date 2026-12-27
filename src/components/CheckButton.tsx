import { Check } from 'lucide-react';

// A 48px box that picks a row in a list
export function CheckButton({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onClick} className="h-12 w-12 flex items-center justify-center flex-shrink-0">
      <span className={`h-6 w-6 rounded-md border-2 flex items-center justify-center ${
        checked ? 'bg-brand-action border-brand-action text-white' : 'border-gray-300 dark:border-gray-600'}`}>
        {checked && <Check className="h-4 w-4" />}
      </span>
    </button>
  );
}
