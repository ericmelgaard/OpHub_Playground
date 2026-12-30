import { X } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The one close button for page headers and sheets: 48px. The negative margin lines the X up with
// the header's text: `-ml-3` (default) at the start of a header, `side="end"` at its end.
export function CloseButton({ side = 'start', className, ...props }: Omit<ButtonProps, 'variant' | 'size' | 'children'> & { side?: 'start' | 'end' }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Close"
      className={cn(
        'flex-shrink-0 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200',
        side === 'start' ? '-ml-3' : '-mr-3',
        className,
      )}
      {...props}
    >
      <X className="h-5 w-5" />
    </Button>
  );
}
