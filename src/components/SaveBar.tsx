import { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

// The bar at the bottom of a settings page (see "Editing settings" in docs/build-guide.md): what's
// wrong on the left, the SaveButton on the right. Put it after the scrolling content, never over it.
export function SaveBar({ error, children }: { error?: string | null; children: ReactNode }) {
  return (
    <div className="flex-shrink-0 flex items-center gap-3 px-4 sm:px-6 py-3 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 safe-area-bottom">
      <p role="alert" className="flex-1 min-w-0 text-sm text-red-600 dark:text-red-400">
        {error && (
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {error}
          </span>
        )}
      </p>
      {children}
    </div>
  );
}
