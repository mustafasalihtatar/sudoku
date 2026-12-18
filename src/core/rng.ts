/**
 * Tohumlu sözde-rastgele sayı üreteci.
 *
 * mulberry32: 32 bit durumlu, hızlı ve yeterince iyi dağılımlı bir PRNG.
 * Kriptografik değil; amacı aynı tohumdan her ortamda aynı diziyi üretmek
 * (günün bulmacası herkese aynı gelsin diye).
 */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bir metni 32 bit tohuma çevirir (FNV-1a). Ör. "daily-2026-12-18". */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 0 ≤ n < max tamsayı. */
export function randInt(rng: Rng, max: number): number {
  return Math.floor(rng() * max);
}

/** Fisher–Yates, yerinde karıştırır ve aynı diziyi döndürür. */
export function shuffle<T>(rng: Rng, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
