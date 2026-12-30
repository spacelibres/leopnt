export const researchSchedule = {timezone: 'Asia/Shanghai', time: '09:00', calendar: '*-*-* 09:00:00 Asia/Shanghai'} as const;

export function retryDelay(attempt: number, retryAfter?: string | null, now = Date.now()) {
  const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : NaN;
  const until = retryAfter ? Date.parse(retryAfter) - now : NaN;
  const requested = Number.isFinite(seconds) ? seconds : Number.isFinite(until) ? until : 0;
  return Math.min(300000, Math.max(5000 * 2 ** attempt, requested));
}

export function collectionOutcome(sourceFailures: number, pdfFailures: number, translationFailures: number) {
  return sourceFailures + pdfFailures + translationFailures > 0 ? 'partial' : 'complete';
}
