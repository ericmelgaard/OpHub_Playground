import { NO_AUTO_FILL, type AutoFillData, type AutoFillEntry, type PastChoice } from '../lib/autoFill';
import { supabase } from '../lib/supabase';

// Reads and writes Auto Fill's two tables (20261226210000_auto_fill.sql)

// Without the script the tables aren't there: `ready` is false and the button works as before
let ready = false;

async function all(table: string, order: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let query = supabase.from(table).select('*');
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return out;
  }
}

export async function loadAutoFill(): Promise<AutoFillData> {
  try {
    const [entries, choices] = await Promise.all([
      all('auto_fill_entries', ['schedule_id', 'daypart', 'day_of_week', 'station_key']),
      all('auto_fill_choices', ['device_id', 'daypart', 'day_of_week', 'station_key', 'mrn', 'week_start']),
    ]);
    ready = true;
    return {
      ready: true,
      entries: entries.map(e => ({
        scheduleId: e.schedule_id, daypart: e.daypart, dayOfWeek: e.day_of_week, stationKey: e.station_key,
        stationName: e.station_name, sourceDaypart: e.source_daypart, sortOrder: e.sort_order, usePast: e.use_past,
      })),
      choices: choices.map(c => ({
        deviceId: c.device_id, daypart: c.daypart, dayOfWeek: c.day_of_week, stationKey: c.station_key,
        mrn: c.mrn, weekStart: c.week_start, shown: c.shown, sortOrder: c.sort_order,
      })),
    };
  } catch (err) {
    // Only a missing table means "not set up". Anything else must not look like nothing is on Auto Fill
    const code = (err as { code?: string }).code;
    if (code === 'PGRST205' || code === '42P01') { ready = false; return NO_AUTO_FILL; }
    throw err;
  }
}

const row = (scheduleId: string, e: AutoFillEntry) => ({
  schedule_id: scheduleId, daypart: e.daypart, day_of_week: e.dayOfWeek, station_key: e.stationKey,
  station_name: e.stationName, source_daypart: e.sourceDaypart, sort_order: e.sortOrder, use_past: e.usePast,
});

// Replaces a schedule's entries, on one page or (no daypart) all of them. Rows that stay are updated and
// only the ones that went are deleted, so a failure part way never empties the page.
export async function replaceEntries(scheduleId: string, all: AutoFillEntry[], daypart?: string): Promise<void> {
  if (!ready) return;
  const entries = all.filter(e => !e.sample);
  if (entries.length) {
    const { error } = await supabase.from('auto_fill_entries')
      .upsert(entries.map(e => row(scheduleId, e)), { onConflict: 'schedule_id,daypart,day_of_week,station_key' });
    if (error) throw new Error(`Auto Fill didn't save: ${error.message}`);
  }
  let query = supabase.from('auto_fill_entries').select('daypart, day_of_week, station_key').eq('schedule_id', scheduleId);
  if (daypart) query = query.eq('daypart', daypart);
  const { data, error } = await query;
  if (error) throw new Error(`Auto Fill didn't save: ${error.message}`);
  const keep = new Set(entries.map(e => `${e.daypart}|${e.dayOfWeek}|${e.stationKey}`));
  for (const r of data ?? []) {
    if (keep.has(`${r.daypart}|${r.day_of_week}|${r.station_key}`)) continue;
    const { error: gone } = await supabase.from('auto_fill_entries').delete().match({
      schedule_id: scheduleId, daypart: r.daypart, day_of_week: r.day_of_week, station_key: r.station_key,
    });
    if (gone) throw new Error(`Auto Fill didn't save: ${gone.message}`);
  }
}

export async function saveChoices(choices: PastChoice[]): Promise<void> {
  if (choices.length === 0) return;
  const { error } = await supabase.from('auto_fill_choices').upsert(choices.map(c => ({
    device_id: c.deviceId, daypart: c.daypart, day_of_week: c.dayOfWeek, station_key: c.stationKey,
    mrn: c.mrn, week_start: c.weekStart, shown: c.shown, sort_order: c.sortOrder, updated_at: new Date().toISOString(),
  })), { onConflict: 'device_id,daypart,day_of_week,station_key,mrn,week_start' });
  if (error) throw new Error(`Those choices didn't save: ${error.message}`);
}

export async function clearChoices(deviceId: string, daypart: string, stationKey: string): Promise<void> {
  const { error } = await supabase.from('auto_fill_choices').delete()
    .match({ device_id: deviceId, daypart, station_key: stationKey });
  if (error) throw new Error(`Past choices weren't cleared: ${error.message}`);
}
