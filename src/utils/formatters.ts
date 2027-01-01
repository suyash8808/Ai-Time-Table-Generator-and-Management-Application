import { SchoolSettings } from '@/src/types';

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';
  if (diffSeconds < 3600) {
    const mins = Math.floor(diffSeconds / 60);
    return `${mins}m ago`;
  }
  if (diffSeconds < 86400) {
    const hours = Math.floor(diffSeconds / 3600);
    return `${hours}h ago`;
  }
  if (diffSeconds < 604800) {
    const days = Math.floor(diffSeconds / 86400);
    return `${days}d ago`;
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface ComputedPeriodWindow {
  periodNumber: number;
  startLabel: string;
  endLabel: string;
  isAfterLunch: boolean;
}

function formatMinutesAsTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function computeDailyPeriodWindows(settings: SchoolSettings): ComputedPeriodWindow[] {
  const [startH, startM] = settings.schoolStartTime.split(':').map(Number);
  let cursor =
    (Number.isFinite(startH) ? startH : 8) * 60 + (Number.isFinite(startM) ? startM : 0);

  const windows: ComputedPeriodWindow[] = [];
  for (let p = 1; p <= settings.periodsPerDay; p++) {
    const isAfterShortBreak =
      Boolean(settings.shortBreakAfterPeriod) &&
      p === (settings.shortBreakAfterPeriod ?? 0) + 1;
    if (isAfterShortBreak) {
      cursor += settings.shortBreakDurationMinutes ?? 15;
    }
    const isAfterLunch = p === settings.lunchBreakAfterPeriod + 1;
    if (isAfterLunch) {
      cursor += settings.lunchDurationMinutes;
    }
    const startLabel = formatMinutesAsTime(cursor);
    cursor += settings.periodDurationMinutes;
    const endLabel = formatMinutesAsTime(cursor);
    windows.push({
      periodNumber: p,
      startLabel,
      endLabel,
      isAfterLunch,
    });
  }
  return windows;
}

export interface WeekOption {
  id: string;
  label: string;
  dateRange: string;
}

export function getUpcomingWeekOptions(count = 8): WeekOption[] {
  const today = new Date();
  const day = today.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const baseMonday = new Date(today);
  baseMonday.setDate(today.getDate() + diffToMonday);
  baseMonday.setHours(0, 0, 0, 0);

  const formatShort = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const options: WeekOption[] = [];
  for (let i = 0; i < count; i++) {
    const start = new Date(baseMonday);
    start.setDate(baseMonday.getDate() + i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 5);

    const id = start.toISOString().slice(0, 10);
    const dateRange = `${formatShort(start)} – ${formatShort(end)}`;
    options.push({
      id,
      label: i === 0 ? `Current Week (${dateRange})` : `Week +${i} (${dateRange})`,
      dateRange,
    });
  }
  return options;
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
