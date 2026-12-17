import { isPreferences } from './config';
import { parseSnapshot } from './state';

export async function validateBackup(input: unknown) {
  const snapshot = parseSnapshot(input);
  if (!snapshot) throw new Error('このバックアップの形式には対応していません。');
  const [
    { validateNotebook }, { validTimerData, validStopwatchData }, { isCalendarState }, { isWorldState },
    { validateChanceChoices, validateChanceHistory }, { validateCalculator }, { validateConversion },
  ] = await Promise.all([
    import('./apps/notebookModel'), import('./apps/time-model'), import('./apps/calendar-model'),
    import('./apps/world-model'), import('./apps/chance-model'), import('./apps/formula'), import('./apps/unitModel'),
  ]);
  const validators: Record<string, (value: unknown) => boolean> = {
    preferences: isPreferences,
    calculator: validateCalculator,
    conversion: validateConversion,
    notebook: validateNotebook,
    timers: validTimerData,
    stopwatch: validStopwatchData,
    'calendar.events': isCalendarState,
    'world.cities': isWorldState,
    'chance-choices': validateChanceChoices,
    'chance-history': validateChanceHistory,
  };
  for (const [key, value] of Object.entries(snapshot.data)) {
    if (!Object.hasOwn(validators, key) || !validators[key](value)) {
      throw new Error('バックアップ内のデータを確認できませんでした（' + key + '）。');
    }
  }
  return snapshot;
}
