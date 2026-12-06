/* youtube.ts — pure helpers for video clips (no React): YouTube links and times. */

/** a parsed YouTube link: the video id and the start time in seconds (null if none) */
export interface YouTubeRef { videoId: string; t: number | null }

/* "https://youtu.be/ID?t=42", "watch?v=ID&t=1m2s", "shorts/ID", "embed/ID" or
   a bare 11-character id → { videoId, t } (t in seconds or null) */
function lwParseYouTube(input: unknown): YouTubeRef | null {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return { videoId: s, t: null };
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  if (!m) return null;
  const tm = s.match(/[?&#](?:t|start)=([\dhms.]+)/);
  let t: number | null = null;
  if (tm) {
    const v = tm[1];
    if (/^\d+(\.\d+)?$/.test(v)) t = Number(v);
    else {
      const p = v.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/)!;
      t = (Number(p[1] || 0) * 3600) + (Number(p[2] || 0) * 60) + Number(p[3] || 0);
    }
  }
  return { videoId: m[1], t };
}
/* "1:04.5" / "64.5" / "1:02:03" → seconds (null if not a time) */
function lwParseTime(str: unknown): number | null {
  const s = String(str == null ? '' : str).trim();
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s)) return null;
  return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}
/* 64.5 → "1:04.5", 4 → "0:04" */
function lwFormatTime(sec: unknown): string {
  /* round to tenths first, so 59.96 carries over to 1:00 */
  const tenths = Math.round(Math.max(0, Number(sec) || 0) * 10);
  const m = Math.floor(tenths / 600);
  const whole = Math.floor((tenths % 600) / 10);
  const tenth = tenths % 10;
  return m + ':' + String(whole).padStart(2, '0') + (tenth ? '.' + tenth : '');
}

export { lwParseYouTube, lwParseTime, lwFormatTime };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  lwParseYouTube,
  lwParseTime,
  lwFormatTime,
});
