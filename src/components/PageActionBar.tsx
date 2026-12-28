import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PinLock } from './Tablet';
import { withPin } from '../lib/tablet';

interface PageActionBarProps {
  onQuickAdd: () => void;
  // Not given when a page can't take a picture, or has one
  onAddImage?: () => void;
  onClearPage?: () => void;
  hasItems: boolean;
  canQuickAdd: boolean;
}

export function PageActionBar({ onQuickAdd, onAddImage, onClearPage, hasItems, canQuickAdd }: PageActionBarProps) {
  if (!canQuickAdd && !onAddImage && !(hasItems && onClearPage)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/50 flex-shrink-0">
      {canQuickAdd && (
        <Button
          variant="open"
          size="sm"
          onClick={onQuickAdd}
          className="flex-1 flex items-center justify-center gap-1.5 text-xs h-8"
        >
          <Plus className="h-3.5 w-3.5" />
          Quick Add
        </Button>
      )}
      {onAddImage && (
        <Button
          variant="open"
          size="sm"
          onClick={withPin(onAddImage)}
          data-guide="add-image"
          className="flex-1 flex items-center justify-center gap-1.5 text-xs h-8"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          Add image
          <PinLock />
        </Button>
      )}
      {hasItems && onClearPage && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearPage}
          className="ml-auto flex items-center gap-1.5 text-xs h-8 text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear
        </Button>
      )}
    </div>
  );
}
