import { describe, expect, it } from 'vitest';
import { isSolvedGrid } from '../src/core/board';
import { dailyConfig, generate, localDayKey } from '../src/core/generator';
import { DIFFICULTIES, grade } from '../src/core/grader';
import { solveLogically } from '../src/core/logic';
import { countSolutions } from '../src/core/solver';

describe('üretici', () => {
  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: 20 bulmaca, hepsi tek çözümlü, geçerli ve doğru dereceli`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const p = generate(difficulty, seed * 7919);
        expect(p.difficulty).toBe(difficulty);
        expect(isSolvedGrid(p.solution)).toBe(true);
        // verilenler çözümle tutarlı
        p.puzzle.forEach((v, i) => {
          if (v) expect(v).toBe(p.solution[i]);
        });
        expect(countSolutions(p.puzzle, 2)).toBe(1);
        expect(grade(p.puzzle)).toBe(difficulty);
      }
    });
  }

  it('aynı tohum + zorluk her zaman aynı bulmacayı verir', () => {
    for (const d of DIFFICULTIES) {
      expect(generate(d, 2026).puzzle).toEqual(generate(d, 2026).puzzle);
    }
    expect(generate('orta', 1).puzzle).not.toEqual(generate('orta', 2).puzzle);
  });

  it('günün bulmacası yerel güne göre deterministik', () => {
    const morning = new Date(2026, 11, 18, 0, 5);
    const night = new Date(2026, 11, 18, 23, 55);
    const next = new Date(2026, 11, 19, 0, 5);
    expect(localDayKey(morning)).toBe('2026-12-18');
    expect(dailyConfig(morning)).toEqual(dailyConfig(night));
    expect(dailyConfig(next).seed).not.toBe(dailyConfig(morning).seed);
    const a = dailyConfig(morning);
    expect(generate(a.difficulty, a.seed).puzzle).toEqual(generate(a.difficulty, a.seed).puzzle);
  });

  it('mantıksal çözücü hiçbir zaman çözümle çelişen adım atmaz', () => {
    for (const d of DIFFICULTIES) {
      for (let seed = 100; seed < 105; seed++) {
        const p = generate(d, seed);
        const r = solveLogically(p.puzzle);
        for (const s of r.steps) {
          if (s.place) expect(s.place.digit).toBe(p.solution[s.place.cell]);
          for (const e of s.eliminate) expect(e.digit).not.toBe(p.solution[e.cell]);
        }
        if (r.solved) expect(r.grid).toEqual(p.solution);
      }
    }
  });
});
