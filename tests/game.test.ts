import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { History, digitCounts, erase, isWon, newGame, setDigit, toggleNote } from '../src/core/game';
import { PEERS, bit } from '../src/core/board';

describe('oyun durumu', () => {
  it('rakam girince komşu notlar silinir; geri al hepsini geri getirir', () => {
    const s = newGame(generate('kolay', 3));
    const h = new History();
    const cell = s.puzzle.indexOf(0);
    const peer = PEERS[cell].find((p) => s.values[p] === 0)!;
    const d = s.solution[cell];
    h.push(toggleNote(s, peer, d)!);
    expect(s.notes[peer] & bit(d)).toBeTruthy();
    h.push(setDigit(s, cell, d)!);
    expect(s.values[cell]).toBe(d);
    expect(s.notes[peer] & bit(d)).toBe(0);
    h.undo(s);
    expect(s.values[cell]).toBe(0);
    expect(s.notes[peer] & bit(d)).toBeTruthy();
    h.redo(s);
    expect(s.values[cell]).toBe(d);
    h.push(erase(s, cell)!);
    expect(s.values[cell]).toBe(0);
  });

  it('verilen hücre değiştirilemez', () => {
    const s = newGame(generate('kolay', 3));
    const given = s.puzzle.findIndex((v) => v !== 0);
    expect(setDigit(s, given, 1)).toBeNull();
    expect(erase(s, given)).toBeNull();
  });

  it('çözüm girilince kazanılır, sayaçlar 9 olur', () => {
    const s = newGame(generate('kolay', 4));
    for (let i = 0; i < 81; i++) if (!s.puzzle[i]) setDigit(s, i, s.solution[i]);
    expect(isWon(s)).toBe(true);
    expect(digitCounts(s).slice(1)).toEqual([9, 9, 9, 9, 9, 9, 9, 9, 9]);
  });
});
