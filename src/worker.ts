/**
 * Bulmaca üretimini ana iş parçacığından ayıran Web Worker.
 * Ayrı bir dosya olarak derlenir (aynı origin; blob/inline worker yok → sıkı CSP uyumlu).
 */
import { generate } from './core/generator';
import type { Difficulty } from './core/grader';

export interface GenRequest {
  id: number;
  difficulty: Difficulty;
  seed: number;
}

self.addEventListener('message', (e: MessageEvent<GenRequest>) => {
  const { id, difficulty, seed } = e.data;
  self.postMessage({ id, puzzle: generate(difficulty, seed) });
});
