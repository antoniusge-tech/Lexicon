/* ipa.ts — Romanian broad IPA transcription by spelling rules (pure, no stress). */

import { lwNormLetters } from './reading.ts';

/* ---------------- Romanian transcription ----------------
   Romanian spelling is regular enough to derive a broad IPA transcription by
   rules (no stress marks): c/g before e/i → t͡ʃ/d͡ʒ, ch/gh → k/ɡ, ș → ʃ, ț → t͡s,
   ă → ə, â/î → ɨ, diphthongs (ea → e̯a, oa → o̯a, ia → ja, ai → aj, au → aw),
   a final i after a consonant is a palatal glide (pomi → pomʲ) except in verbs
   (citi) and one-vowel words (zi). Used when a Romanian word has no ipa. */
const LW_RO_IPA_WORDS: Record<string, string> = {
  e: 'je', ea: 'ja', el: 'jel', ei: 'jej', ele: 'jele', eu: 'jew', este: 'jeste', ești: 'jeʃtʲ',
  era: 'jera', eram: 'jeram', erau: 'jeraw', pizza: 'pit͡sa', weekend: 'wikend', mall: 'mol',
  laptop: 'leptop', taxi: 'taksi', supermarket: 'supermarket',
};
const LW_RO_IPA_SIMPLE: Record<string, string> = { ă: 'ə', â: 'ɨ', î: 'ɨ', ș: 'ʃ', ț: 't͡s', j: 'ʒ', x: 'ks', y: 'j', q: 'k', c: 'k', g: 'ɡ' };
function lwRoIpaWord(word: string, verb: boolean): string {
  const w = lwNormLetters(word);
  if (LW_RO_IPA_WORDS[w]) return LW_RO_IPA_WORDS[w];
  const isV = (ch: string | undefined): boolean => !!ch && 'aeiouăâî'.includes(ch);
  const vowels = [...w].filter(isV).length;
  const last = w.length - 1;
  let out = '';
  let glide = false; // the previous i/u became a glide (j/w), so it can't carry another
  for (let i = 0; i < w.length; i++) {
    const ch = w[i], prev = w[i - 1], n1 = w[i + 1], n2 = w[i + 2];
    const wasGlide: boolean = glide;
    glide = false;
    if ((ch === 'c' || ch === 'g') && n1 === 'h' && (n2 === 'e' || n2 === 'i')) { out += ch === 'c' ? 'k' : 'ɡ'; i++; continue; }
    if ((ch === 'c' || ch === 'g') && (n1 === 'e' || n1 === 'i')) {
      out += ch === 'c' ? 't͡ʃ' : 'd͡ʒ';
      /* ce/ci/ge/gi before another vowel: the e/i only softens the consonant (ceai, ciorbă, geantă) */
      if (isV(n2)) i++;
      continue;
    }
    if (ch === 'e' && n1 === 'a') { out += 'e̯a'; i++; continue; }
    if (ch === 'o' && n1 === 'a') { out += 'o̯a'; i++; continue; }
    if (ch === 'i') {
      let g: string;
      if (n1 === 'u' && isV(n2)) g = 'i'; // zi-ua
      else if (n1 === 'a' || n1 === 'e' || n1 === 'o') g = 'j'; // iarnă, piele
      else if (n1 === 'u' && (i === 0 || isV(prev))) g = 'j'; // iubi, iunie
      else if (isV(prev) && prev !== 'i' && !wasGlide && !isV(n1)) g = 'j'; // noi, pâine, biscuiți
      else if (i === last && prev === 'i') g = 'j'; // copii
      else if (i === last && i > 0 && !verb && vowels > 1) g = 'ʲ'; // pomi, ochi, frați
      else g = 'i';
      out += g;
      glide = g === 'j';
      continue;
    }
    if (ch === 'u') {
      const g: string = isV(prev) && !wasGlide ? 'w' : 'u'; // au, eu, nou, două, cafeaua, ziua
      out += g;
      glide = g === 'w';
      continue;
    }
    out += LW_RO_IPA_SIMPLE[ch] || ch;
  }
  return out;
}
/* a whole entry: each word separately; hyphenated clitics read as one word (scuzați-mă) */
function lwRoIpa(text: unknown, pos?: string | null): string {
  const verb = pos === 'verb';
  return String(text || '').trim().toLowerCase().split(/\s+/)
    .map((part) => part.replace(/[^a-zăâîșțşţ]/g, ''))
    .filter(Boolean).map((p) => lwRoIpaWord(p, verb)).join(' ');
}

export { lwRoIpa };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  lwRoIpa,
});
