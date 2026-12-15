// Everything the Dashboard shows, read from the farm's own records.
// A part that could not be loaded is null, so the page can say so instead of showing a false zero.
import { supabase } from './supabase';
import { countCropReports, listCropReports, type CropReport, type CropReportCounts } from './agrivoice';

export interface Slice {
  label: string;
  value: number;
}

export interface DashboardData {
  reportCounts: CropReportCounts | null;
  latestReports: CropReport[] | null;
  alerts: { open: number; critical: number; latest: any[] } | null;
  livestock: { total: number; underTreatment: number; byType: Slice[] } | null;
  poultry: { birds: number; flocks: number } | null;
  crops: { active: number; hectares: number } | null;
  money: { income: number; expenses: number; incomeByDay: Slice[]; expensesByCategory: Slice[] } | null;
  workflows: { pending: number; latest: any[] } | null;
}

/** YYYY-MM-DD in the phone's own time zone, as stored in transaction_date. */
export function dateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const words = (value: string | null | undefined) => {
  const text = (value || 'other').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Adds up `amount` per label, largest first. */
export function sumBy<T>(rows: T[], label: (row: T) => string | null | undefined, amount: (row: T) => number): Slice[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(words(label(row)), (totals.get(words(label(row))) ?? 0) + amount(row));
  return [...totals].map(([name, value]) => ({ label: name, value })).sort((a, b) => b.value - a.value);
}

interface Transaction {
  amount: number | string | null;
  transaction_type: string;
  category: string | null;
  transaction_date: string;
}

/** This month's totals and the last seven days' income, from transactions since the earlier of the two. */
export function summariseMoney(rows: Transaction[], today: Date) {
  const monthStart = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
  const value = (t: Transaction) => Number(t.amount) || 0;
  const total = (list: Transaction[]) => list.reduce((sum, t) => sum + value(t), 0);
  const month = rows.filter((t) => t.transaction_date >= monthStart);
  const monthExpenses = month.filter((t) => t.transaction_type === 'expense');
  const incomeByDay = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
    return {
      label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.getDay()],
      value: total(rows.filter((t) => t.transaction_type === 'income' && t.transaction_date === dateKey(day))),
    };
  });
  return {
    income: total(month.filter((t) => t.transaction_type === 'income')),
    expenses: total(monthExpenses),
    incomeByDay,
    expensesByCategory: sumBy(monthExpenses, (t) => t.category, value),
  };
}

async function loadAlerts(farmId: string) {
  const open = () => supabase
    .from('alerts')
    .select('*', { count: 'exact' })
    .eq('farm_id', farmId)
    .eq('is_resolved', false);
  const [latest, critical] = await Promise.all([
    open().order('created_at', { ascending: false }).limit(3),
    open().eq('severity', 'critical').limit(1),
  ]);
  if (latest.error) throw latest.error;
  if (critical.error) throw critical.error;
  return { open: latest.count ?? 0, critical: critical.count ?? 0, latest: latest.data ?? [] };
}

async function loadLivestock(farmId: string) {
  const [all, treated] = await Promise.all([
    supabase.from('livestock').select('animal_type', { count: 'exact' }).eq('farm_id', farmId),
    supabase
      .from('livestock')
      .select('id', { count: 'exact', head: true })
      .eq('farm_id', farmId)
      .eq('health_status', 'under_treatment'),
  ]);
  if (all.error) throw all.error;
  if (treated.error) throw treated.error;
  const rows = all.data ?? [];
  const total = all.count ?? rows.length;
  return {
    total,
    underTreatment: treated.count ?? 0,
    // Supabase returns at most 1000 rows; a mix of only some of the animals would be wrong.
    byType: rows.length === total ? sumBy(rows, (a) => a.animal_type, () => 1) : [],
  };
}

async function loadPoultry(farmId: string) {
  const { data, error } = await supabase.from('poultry_flocks').select('current_count').eq('farm_id', farmId);
  if (error) throw error;
  const rows = data ?? [];
  return { birds: rows.reduce((sum, f) => sum + (f.current_count || 0), 0), flocks: rows.length };
}

async function loadCrops(farmId: string) {
  const { data, error } = await supabase
    .from('crops')
    .select('field_size_hectares')
    .eq('farm_id', farmId)
    .eq('status', 'active');
  if (error) throw error;
  const rows = data ?? [];
  return { active: rows.length, hectares: rows.reduce((sum, c) => sum + (Number(c.field_size_hectares) || 0), 0) };
}

async function loadMoney(farmId: string) {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  const { data, error } = await supabase
    .from('transactions')
    .select('amount, transaction_type, category, transaction_date')
    .eq('farm_id', farmId)
    .gte('transaction_date', dateKey(monthStart < weekStart ? monthStart : weekStart));
  if (error) throw error;
  return summariseMoney((data ?? []) as Transaction[], today);
}

async function loadWorkflows(farmId: string) {
  const { data, count, error } = await supabase
    .from('workflows')
    .select('*', { count: 'exact' })
    .eq('farm_id', farmId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(3);
  if (error) throw error;
  return { pending: count ?? 0, latest: data ?? [] };
}

/** `withMoney` is false for people who may not see finance; `money` is then null. */
export async function loadDashboard(farmId: string, withMoney: boolean): Promise<DashboardData> {
  const orNull = async <T>(what: string, work: Promise<T>): Promise<T | null> => {
    try {
      return await work;
    } catch (e: any) {
      console.warn(`Dashboard: could not load ${what}:`, e?.message);
      return null;
    }
  };
  const [reportCounts, latestReports, alerts, livestock, poultry, crops, money, workflows] = await Promise.all([
    orNull('maize report counts', countCropReports()),
    orNull('maize reports', listCropReports(3)),
    orNull('alerts', loadAlerts(farmId)),
    orNull('livestock', loadLivestock(farmId)),
    orNull('poultry', loadPoultry(farmId)),
    orNull('crops', loadCrops(farmId)),
    withMoney ? orNull('transactions', loadMoney(farmId)) : null,
    orNull('workflows', loadWorkflows(farmId)),
  ]);
  return { reportCounts, latestReports, alerts, livestock, poultry, crops, money, workflows };
}
