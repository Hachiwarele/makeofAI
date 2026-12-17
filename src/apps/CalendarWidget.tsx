import { useMemo } from 'react';
import { eventTimeForDay, getTodayEvents } from './calendar-model';
import { useEvents, useToday } from './calendar-state';
import './calendar-widget.css';
import './calendar-colors.css';

export default function CalendarWidget() {
  const [events] = useEvents();
  const today = useToday();
  const rows = useMemo(() => getTodayEvents(events, today), [events, today]);
  return <div className="mono-cal-widget">
    {rows.length ? <ul>{rows.slice(0, 3).map((row) => <li key={row.event.id + row.startDate}>
      <span className={'mono-cal-dot cal-color-' + row.event.color} aria-hidden="true" />
      <span className="mono-cal-widget-title">{row.event.title}</span>
      <time>{row.event.allDay ? '終日' : eventTimeForDay(row, today)}</time>
    </li>)}</ul> : <p>今日の予定はありません</p>}
    {rows.length > 3 && <small>ほか {rows.length - 3} 件</small>}
  </div>;
}
