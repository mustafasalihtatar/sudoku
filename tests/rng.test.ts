import { describe, expect, it } from 'vitest';
import { hashSeed, mulberry32, shuffle } from '../src/core/rng';

describe('rng', () => {
  it('aynı tohum aynı diziyi verir', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    const xs = Array.from({ length: 50 }, () => a());
    const ys = Array.from({ length: 50 }, () => b());
    expect(xs).toEqual(ys);
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
  });

  it('metin tohumu kararlıdır', () => {
    expect(hashSeed('sudoku-daily-2026-12-18')).toBe(hashSeed('sudoku-daily-2026-12-18'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
  });

  it('shuffle bir permütasyon üretir', () => {
    const arr = shuffle(mulberry32(1), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect([...arr].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
