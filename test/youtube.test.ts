import { describe, expect, it } from 'vitest';
import { lwFormatTime, lwParseTime, lwParseYouTube } from '../youtube.ts';

const ID = 'dQw4w9WgXcQ';

describe('YouTube links', () => {
  it('reads the id from every link form', () => {
    expect(lwParseYouTube('https://youtu.be/' + ID)).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('https://www.youtube.com/watch?v=' + ID)).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('https://www.youtube.com/watch?feature=share&v=' + ID)).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('https://youtube.com/shorts/' + ID + '?si=abc')).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('https://www.youtube.com/embed/' + ID)).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('https://www.youtube.com/live/' + ID)).toEqual({ videoId: ID, t: null });
    expect(lwParseYouTube('  ' + ID + ' ')).toEqual({ videoId: ID, t: null });
  });

  it('reads the start time', () => {
    expect(lwParseYouTube('https://youtu.be/' + ID + '?t=42')!.t).toBe(42);
    expect(lwParseYouTube('https://www.youtube.com/watch?v=' + ID + '&t=1m2s')!.t).toBe(62);
    expect(lwParseYouTube('https://www.youtube.com/watch?v=' + ID + '&t=1h0m5s')!.t).toBe(3605);
    expect(lwParseYouTube('https://www.youtube.com/embed/' + ID + '?start=90')!.t).toBe(90);
    expect(lwParseYouTube('https://youtu.be/' + ID + '#t=12.5')!.t).toBe(12.5);
  });

  it('rejects what is not a video', () => {
    expect(lwParseYouTube('')).toBeNull();
    expect(lwParseYouTube(null)).toBeNull();
    expect(lwParseYouTube('https://example.com/watch?x=1')).toBeNull();
    expect(lwParseYouTube('https://youtu.be/short')).toBeNull();
  });
});

describe('times', () => {
  it('parses m:ss, seconds and h:mm:ss', () => {
    expect(lwParseTime('1:05')).toBe(65);
    expect(lwParseTime('65')).toBe(65);
    expect(lwParseTime('1:02:03')).toBe(3723);
    expect(lwParseTime('1:04.5')).toBe(64.5);
    expect(lwParseTime(' 0:07 ')).toBe(7);
    expect(lwParseTime(30)).toBe(30);
  });

  it('rejects what is not a time', () => {
    expect(lwParseTime('')).toBeNull();
    expect(lwParseTime(null)).toBeNull();
    expect(lwParseTime('1:2:3:4')).toBeNull();
    expect(lwParseTime('1:234')).toBeNull();
    expect(lwParseTime('abc')).toBeNull();
    expect(lwParseTime('-5')).toBeNull();
  });

  it('formats seconds as m:ss with tenths', () => {
    expect(lwFormatTime(4)).toBe('0:04');
    expect(lwFormatTime(64.5)).toBe('1:04.5');
    expect(lwFormatTime(3723)).toBe('62:03');
    expect(lwFormatTime(-3)).toBe('0:00');
    expect(lwFormatTime('x')).toBe('0:00');
    expect(lwParseTime(lwFormatTime(64.5))).toBe(64.5);
    expect(lwFormatTime(59.96)).toBe('1:00');
    expect(lwFormatTime(65.3)).toBe('1:05.3');
    expect(lwFormatTime(9.94)).toBe('0:09.9');
  });
});
