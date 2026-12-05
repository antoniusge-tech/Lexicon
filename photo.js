/* photo.js — word photos: resize a file into a JPEG data URL, and auto-lookup (Openverse, then Wikipedia) */

import { lwLangInfo } from './lang.js';

const LW_PHOTO_MAX = 640;

/* Resize/compress an image (File or Blob) into a JPEG data URL, longest side <= max.
   square: center-crop to a max×max square first (avatars). */
function lwFileToPhoto(file, max = LW_PHOTO_MAX, square = false) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        let { width, height } = img;
        const canvas = document.createElement('canvas');
        if (square) {
          const side = Math.min(width, height);
          const out = Math.min(side, max);
          canvas.width = out;
          canvas.height = out;
          canvas.getContext('2d').drawImage(img, (width - side) / 2, (height - side) / 2, side, side, 0, 0, out, out);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
          return;
        }
        if (width > max || height > max) {
          if (width >= height) {
            height = Math.round((height * max) / width);
            width = max;
          } else {
            width = Math.round((width * max) / height);
            height = max;
          }
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* Try to auto-find a photo for a word via Openverse search (no API key, CORS-enabled, broad CC image index) */
async function lwAutoFindPhotoOpenverse(term) {
  const url = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(term)
    + '&page_size=1&mature=false';
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const data = await res.json();
  const result = data && data.results && data.results[0];
  const src = result && (result.thumbnail || result.url);
  if (!src) return null;
  const imgRes = await fetch(src);
  if (!imgRes.ok) return null;
  const blob = await imgRes.blob();
  return lwFileToPhoto(blob);
}

/* Fallback: Wikipedia's REST summary API (no API key, CORS-enabled) */
async function lwAutoFindPhotoWikipedia(term) {
  const res = await fetch('https://' + lwLangInfo().wiki + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(term), {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const src = data && data.thumbnail && data.thumbnail.source;
  if (!src) return null;
  const imgRes = await fetch(src);
  if (!imgRes.ok) return null;
  const blob = await imgRes.blob();
  return lwFileToPhoto(blob);
}

async function lwAutoFindPhoto(word) {
  const term = (word || '').trim();
  if (!term) return null;
  try {
    const photo = await lwAutoFindPhotoOpenverse(term);
    if (photo) return photo;
  } catch (e) {
    /* fall through to Wikipedia */
  }
  try {
    return await lwAutoFindPhotoWikipedia(term);
  } catch (e) {
    return null;
  }
}

export { lwFileToPhoto, lwAutoFindPhoto };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  lwFileToPhoto,
  lwAutoFindPhoto,
});
