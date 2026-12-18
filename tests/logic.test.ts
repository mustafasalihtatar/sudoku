import { describe, expect, it } from 'vitest';
import { PEERS, UNITS, bit, candidatesAt, parseGrid } from '../src/core/board';
import { generate } from '../src/core/generator';
import { DIFFICULTIES, grade } from '../src/core/grader';
import { applyStep, createState, findStep, getHint, solveLogically } from '../src/core/logic';

const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const EASY_SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

describe('mantıksal çözücü', () => {
  it('kolay bulmacayı yalnızca tekli tekniklerle çözer', () => {
    const r = solveLogically(parseGrid(EASY));
    expect(r.solved).toBe(true);
    expect(r.level).toBe(1);
    expect(r.grid.join('')).toBe(EASY_SOL);
    expect(grade(parseGrid(EASY))).toBe('kolay');
  });

  it('açık ikili adımını bulur', () => {
    // Elle kurulmuş aday durumu: 1. satırda iki hücre {1,2}, üçüncü hücre {1,2,3}.
    const st = createState(new Array(81).fill(0));
    st.cand[0] = bit(1) | bit(2);
    st.cand[1] = bit(1) | bit(2);
    st.cand[2] = bit(1) | bit(2) | bit(3);
    for (let i = 3; i < 81; i++) st.cand[i] = i < 9 ? 0x1ff & ~(bit(1) | bit(2)) : 0x1ff;
    const s = findStep(st, 2)!;
    expect(s.technique).toBe('nakedPair');
    expect(s.eliminate).toContainEqual({ cell: 2, digit: 1 });
    expect(s.eliminate).toContainEqual({ cell: 2, digit: 2 });
    applyStep(st, s);
    expect(st.cand[2]).toBe(bit(3));
  });
});

describe('ipucu', () => {
  it('verilen hamle uygulanabilir ve doğrudur (her zorlukta oyunu sonuna kadar oynar)', () => {
    for (const d of DIFFICULTIES) {
      for (let seed = 1; seed <= 4; seed++) {
        const p = generate(d, seed);
        const grid = p.puzzle.slice();
        let guard = 0;
        while (grid.includes(0) && guard++ < 81) {
          const h = getHint(grid, p.solution)!;
          expect(h).not.toBeNull();
          expect(h.kind).not.toBe('wrong');
          expect(grid[h.cell]).toBe(0);
          expect(h.digit).toBe(p.solution[h.cell]);
          expect(h.explanation.length).toBeGreaterThan(10);
          // Rakam hücrenin mevcut adayları arasında olmalı (kurala aykırı değil).
          expect(candidatesAt(grid, h.cell) & bit(h.digit)).toBeTruthy();
          if (h.via.length === 0 && h.technique === 'nakedSingle') {
            expect(candidatesAt(grid, h.cell)).toBe(bit(h.digit));
          }
          if (h.via.length === 0 && h.technique === 'hiddenSingle') {
            // Hücreyi içeren birimlerden en az birinde rakamın başka yeri olmamalı.
            const ok = UNITS.filter((u) => u.cells.includes(h.cell)).some((u) =>
              u.cells.every((c) => c === h.cell || grid[c] !== 0 || !(candidatesAt(grid, c) & bit(h.digit))),
            );
            expect(ok).toBe(true);
          }
          grid[h.cell] = h.digit;
        }
        expect(grid).toEqual(p.solution);
      }
    }
  });

  it('yanlış rakamı işaret eder ama doğru değeri vermez', () => {
    const p = generate('kolay', 5);
    const grid = p.puzzle.slice();
    const empty = grid.indexOf(0);
    // Komşularla çakışmayan ama yanlış bir rakam bul.
    const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(
      (x) => x !== p.solution[empty] && PEERS[empty].every((q) => grid[q] !== x),
    );
    grid[empty] = wrong ?? (p.solution[empty] % 9) + 1;
    const h = getHint(grid, p.solution)!;
    expect(h.kind).toBe('wrong');
    expect(h.cell).toBe(empty);
    expect(h.digit).toBe(0);
  });

  it('tamamlanmış tahtada ipucu yok', () => {
    expect(getHint(parseGrid(EASY_SOL), parseGrid(EASY_SOL))).toBeNull();
  });
});
