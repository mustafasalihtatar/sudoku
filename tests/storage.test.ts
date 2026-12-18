import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { newGame } from '../src/core/game';
import { STORAGE_KEY, defaultSave, loadSave, sanitize, writeSave, type KeyValueStore } from '../src/storage';

function memoryStore(initial?: string): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(STORAGE_KEY, initial);
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('kayıt şeması', () => {
  const game = newGame(generate('kolay', 9));

  it('yaz/oku döngüsü oyunu korur', () => {
    const store = memoryStore();
    const save = { ...defaultSave(), game, best: { kolay: 61000 } };
    expect(writeSave(store, save)).toBe(true);
    const back = loadSave(store);
    expect(back.game).toEqual(game);
    expect(back.best.kolay).toBe(61000);
  });

  it.each([
    ['boş', ''],
    ['bozuk JSON', '{"version":1,'],
    ['null', 'null'],
    ['dizi', '[1,2,3]'],
    ['yanlış sürüm', '{"version":2,"game":null}'],
    ['sayı', '42'],
  ])('bozuk veride (%s) temiz başlar', (_, raw) => {
    expect(loadSave(memoryStore(raw))).toEqual(defaultSave());
  });

  it('bozuk oyunu atar ama geçerli ayarları korur', () => {
    const bad = { version: 1, settings: { errors: 'off' }, best: { zor: 1000, usta: -5, kolay: 'x' }, game: { ...game, values: [1, 2] } };
    const s = sanitize(bad);
    expect(s.game).toBeNull();
    expect(s.settings.errors).toBe('off');
    expect(s.best).toEqual({ zor: 1000 });
  });

  it('çözümle çelişen verilenleri reddeder', () => {
    const tampered = structuredClone(game);
    const i = tampered.puzzle.findIndex((v) => v !== 0);
    tampered.puzzle[i] = (tampered.puzzle[i] % 9) + 1;
    expect(sanitize({ version: 1, game: tampered }).game).toBeNull();
  });

  it('erişilemeyen depolamada sessizce çalışır', () => {
    const throwing: KeyValueStore = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(loadSave(throwing)).toEqual(defaultSave());
    expect(writeSave(throwing, defaultSave())).toBe(false);
    expect(loadSave(null)).toEqual(defaultSave());
  });
});
