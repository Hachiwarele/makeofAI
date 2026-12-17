import { useEffect, useMemo, useState } from 'react';
import { useStored } from '../state';
import { CALENDAR_KEY, isCalendarState, localDateKey } from './calendar-model';
import type { CalendarEvent } from './calendar-model';

export const emptyEvents: CalendarEvent[] = [];

export function useToday() {
  const [today, setToday] = useState(localDateKey);
  useEffect(() => {
    const update = () => setToday(localDateKey());
    const interval = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}

export function useEvents() {
  const [stored, setStored] = useStored<CalendarEvent[]>(CALENDAR_KEY, emptyEvents);
  const validated = useMemo(() => isCalendarState(stored) ? stored : emptyEvents, [stored]);
  return [validated, setStored] as const;
}
