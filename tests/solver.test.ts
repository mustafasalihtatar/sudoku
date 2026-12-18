import { describe, expect, it } from 'vitest';
import { emptyGrid, findConflicts, gridToString, isSolvedGrid, parseGrid } from '../src/core/board';
import { countSolutions, randomSolution, solve } from '../src/core/solver';
import { mulberry32 } from '../src/core/rng';

const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

describe('solver', () => {
  it('bilinen bir bulmacayı doğru çözer', () => {
    const sol = solve(parseGrid(PUZZLE));
    expect(sol).not.toBeNull();
    expect(gridToString(sol!)).toBe(SOLUTION);
  });

  it('tek çözümlü bulmacada 1 sayar', () => {
    expect(countSolutions(parseGrid(PUZZLE), 2)).toBe(1);
  });

  it('çok çözümlü bulmacada limit kadar sayar', () => {
    expect(countSolutions(emptyGrid(), 2)).toBe(2);
    // Klasik "deadly pattern": iki ipucu silinince iki çözüm kalır.
    const g = parseGrid(SOLUTION);
    // 1. ve 2. satırda aynı kutu-çifti içinde yer değiştirebilen 4 hücreyi boşalt.
    // (0,0)=5 (0,1)=3 ve (?) yerine genel yaklaşım: çok sayıda hücreyi boşalt.
    for (let i = 0; i < 81; i += 1) if (i % 9 < 5 && ((i / 9) | 0) < 5) g[i] = 0;
    expect(countSolutions(g, 2)).toBe(2);
    expect(countSolutions(g, 5)).toBeGreaterThanOrEqual(2);
  });

  it('çelişkili tahtada 0 döner', () => {
    const g = parseGrid(PUZZLE);
    g[2] = 5; // aynı satırda ikinci 5
    expect(findConflicts(g).size).toBeGreaterThan(0);
    expect(countSolutions(g, 2)).toBe(0);
    expect(solve(g)).toBeNull();
  });

  it('rastgele çözüm geçerli ve tohuma göre deterministik', () => {
    const a = randomSolution(mulberry32(42));
    const b = randomSolution(mulberry32(42));
    const c = randomSolution(mulberry32(43));
    expect(isSolvedGrid(a)).toBe(true);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
});
