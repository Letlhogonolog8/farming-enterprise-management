import { supabase } from './supabase';

let opened = 0;

/**
 * Calls `onChange` whenever a row in `table` that matches `filter` changes. Returns the function that stops it.
 *
 * Every call gets its own channel name. A closed channel takes a moment to go away, and a page can be open twice,
 * so a shared name would hand back the old channel and crash the page.
 */
export function watchTable(table: string, filter: string, onChange: () => void) {
  opened += 1;
  const channel = supabase
    .channel(`${table}-changes-${opened}`)
    .on('postgres_changes', { event: '*', schema: 'public', table, filter }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
