import { describe, expect, it } from 'vitest';
import { lwRoIpa } from '../ipa.ts';

/* broad transcription by spelling rules, no stress (values checked by hand) */
describe('Romanian IPA', () => {
  it.each([
    ['casă', 'kasə'],
    ['țară', 't͡sarə'],
    ['ceai', 't͡ʃaj'], // ce + vowel: the e only softens the c
    ['ciorbă', 't͡ʃorbə'],
    ['geantă', 'd͡ʒantə'],
    ['chec', 'kek'],
    ['ghid', 'ɡid'],
    ['școală', 'ʃko̯alə'],
    ['iarnă', 'jarnə'],
    ['piele', 'pjele'],
    ['noi', 'noj'],
    ['pâine', 'pɨjne'],
    ['câine', 'kɨjne'],
    ['copii', 'kopij'],
    ['pomi', 'pomʲ'], // final i after a consonant: palatal glide
    ['ochi', 'okʲ'],
    ['frați', 'frat͡sʲ'],
    ['zi', 'zi'], // one vowel: a real i
    ['ziua', 'ziwa'],
    ['două', 'dowə'],
    ['cafeaua', 'kafe̯awa'],
    ['eu', 'jew'], // irregular words from the list
    ['taxi', 'taksi'],
  ])('%s → %s', (word, ipa) => {
    expect(lwRoIpa(word)).toBe(ipa);
  });

  it('verbs keep a final i', () => {
    expect(lwRoIpa('citi', 'verb')).toBe('t͡ʃiti');
    expect(lwRoIpa('iubi', 'verb')).toBe('jubi');
  });

  it('reads each word of a phrase, hyphenated clitics as one word', () => {
    expect(lwRoIpa('Bună ziua!')).toBe('bunə ziwa');
    expect(lwRoIpa('scuzați-mă')).toBe('skuzat͡simə');
  });

  it('treats the cedilla spelling like the comma one', () => {
    expect(lwRoIpa('şcoală')).toBe(lwRoIpa('școală'));
  });

  it('is empty for no text', () => {
    expect(lwRoIpa('')).toBe('');
    expect(lwRoIpa(null)).toBe('');
  });
});
