/**
 * Worker'a bulmaca ürettirir. Worker açılamazsa (eski tarayıcı, kısıtlı ortam)
 * aynı üreticiyi ana iş parçacığında bir sonraki karede çalıştırır.
 */
import { generate, type Puzzle } from '../core/generator';
import type { Difficulty } from '../core/grader';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (p: Puzzle) => void; difficulty: Difficulty; seed: number }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e: MessageEvent<{ id: number; puzzle: Puzzle }>) => {
      const job = pending.get(e.data.id);
      if (!job) return;
      pending.delete(e.data.id);
      job.resolve(e.data.puzzle);
    });
    worker.addEventListener('error', () => {
      // Worker çalışmadıysa bekleyen işleri ana iş parçacığında bitir.
      worker = null;
      for (const [id, job] of pending) {
        pending.delete(id);
        runLocally(job.difficulty, job.seed).then(job.resolve);
      }
    });
  } catch {
    worker = null;
  }
  return worker;
}

function runLocally(difficulty: Difficulty, seed: number): Promise<Puzzle> {
  return new Promise((resolve) => setTimeout(() => resolve(generate(difficulty, seed)), 16));
}

export function requestPuzzle(difficulty: Difficulty, seed: number): Promise<Puzzle> {
  const w = getWorker();
  if (!w) return runLocally(difficulty, seed);
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, { resolve, difficulty, seed });
    w.postMessage({ id, difficulty, seed });
  });
}

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
