/**
 * Uygulama denetleyicisi: durum, olaylar, süre sayacı ve kayıt.
 * Oyun kuralları ve çözüm mantığı src/core'da; burası yalnızca bağlar.
 */
import { findConflicts } from '../core/board';
import {
  History,
  completedUnitsAt,
  digitCounts,
  erase,
  isWon,
  newGame,
  setDigit,
  toggleNote,
  type Action,
  type GameState,
} from '../core/game';
import { dailyConfig } from '../core/generator';
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from '../core/grader';
import { getHint } from '../core/logic';
import { getBrowserStorage, loadSave, writeSave, type SaveData } from '../storage';
import { BoardView } from './board-view';
import { formatTime } from './format';
import { randomSeed, requestPuzzle } from './generate-client';

type Mode = Difficulty | 'daily';

const byId = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} bulunamadı`);
  return el as T;
};

export function startApp(): void {
  const store = getBrowserStorage();
  const save: SaveData = loadSave(store);
  let game: GameState | null = null;
  const history = new History();
  let selected = -1;
  let noteMode = false;
  let generating = false;
  let requestId = 0;
  let armed: Mode | null = null;
  let hintCell = -1;
  let hintArea = new Set<number>();

  const els = {
    timer: byId('timer'),
    modeLabel: byId('mode-label'),
    status: byId('status'),
    loading: byId('loading'),
    undo: byId<HTMLButtonElement>('undo'),
    redo: byId<HTMLButtonElement>('redo'),
    erase: byId<HTMLButtonElement>('erase'),
    notes: byId<HTMLButtonElement>('notes'),
    hint: byId<HTMLButtonElement>('hint'),
    hintCount: byId('hint-count'),
    pad: byId('pad'),
    errors: byId<HTMLButtonElement>('errors'),
    dialog: byId<HTMLDialogElement>('done'),
    modes: [...document.querySelectorAll<HTMLButtonElement>('.modes [data-mode]')],
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const board = new BoardView(byId('board'), (i) => {
    if (selected === i) return;
    selected = i;
    render();
  });

  /* ---------------------------- rakam tuşları ---------------------------- */
  const padKeys: HTMLButtonElement[] = [];
  for (let d = 1; d <= 9; d++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'key';
    b.dataset.digit = String(d);
    const num = document.createElement('span');
    num.className = 'key-num';
    num.textContent = String(d);
    const left = document.createElement('span');
    left.className = 'key-left';
    left.setAttribute('aria-hidden', 'true');
    b.append(num, left);
    b.addEventListener('click', () => input(d, false));
    els.pad.append(b);
    padKeys.push(b);
  }

  /* ------------------------------ kayıt ------------------------------ */
  function persist(): void {
    save.game = game;
    writeSave(store, save);
  }

  /* --------------------------- süre sayacı --------------------------- */
  let ticking = false;
  let lastTick = 0;
  let tickCount = 0;
  const shouldRun = () =>
    !!game && !game.finished && !generating && document.visibilityState === 'visible' && !els.dialog.open;

  function accumulate(): void {
    const now = performance.now();
    if (ticking && game) game.elapsedMs += now - lastTick;
    lastTick = now;
  }
  function syncTimer(): void {
    const run = shouldRun();
    if (run && !ticking) {
      ticking = true;
      lastTick = performance.now();
    } else if (!run && ticking) {
      accumulate();
      ticking = false;
    }
    renderTimer();
  }
  function renderTimer(): void {
    els.timer.textContent = formatTime(game?.elapsedMs ?? 0);
  }
  setInterval(() => {
    if (!ticking) return;
    accumulate();
    renderTimer();
    if (++tickCount % 20 === 0) persist(); // ~5 sn'de bir
  }, 250);
  document.addEventListener('visibilitychange', () => {
    syncTimer();
    if (document.visibilityState === 'hidden') persist();
  });
  window.addEventListener('pagehide', () => {
    accumulate();
    persist();
  });

  /* ----------------------------- render ----------------------------- */
  function setStatus(text: string): void {
    els.status.textContent = text;
  }

  function render(): void {
    const g = game;
    const empty = new Array<number>(81).fill(0);
    board.render({
      values: g?.values ?? empty,
      givens: g?.puzzle ?? empty,
      notes: g?.notes ?? empty,
      selected,
      conflicts: g && save.settings.errors === 'conflicts' ? findConflicts(g.values) : new Set(),
      hintCell,
      hintArea,
      finished: !!g?.finished,
    });

    const counts = g ? digitCounts(g) : new Array<number>(10).fill(0);
    padKeys.forEach((b, k) => {
      const d = k + 1;
      const left = Math.max(0, 9 - counts[d]);
      // 'done' adı bitiş penceresinin .done stiliyle çakışır.
      b.classList.toggle('is-complete', left === 0);
      (b.lastElementChild as HTMLElement).textContent = String(left);
      b.setAttribute('aria-label', left === 0 ? `${d}, tamamlandı` : `${d}, ${left} kaldı`);
      b.disabled = !g || g.finished || left === 0;
    });

    const playing = !!g && !g.finished;
    els.undo.disabled = !playing || !history.canUndo;
    els.redo.disabled = !playing || !history.canRedo;
    els.erase.disabled = !playing;
    els.hint.disabled = !playing;
    els.notes.setAttribute('aria-pressed', String(noteMode));
    els.hintCount.textContent = g && g.hints > 0 ? String(g.hints) : '';
    els.hint.setAttribute('aria-label', g && g.hints > 0 ? `İpucu, ${g.hints} kullanıldı` : 'İpucu');

    const errorsOn = save.settings.errors === 'conflicts';
    els.errors.setAttribute('aria-pressed', String(errorsOn));
    els.errors.textContent = errorsOn ? 'Çakışma: göster' : 'Çakışma: kapalı';

    const current: Mode | null = g ? (g.daily ? 'daily' : g.difficulty) : null;
    for (const b of els.modes) {
      const m = b.dataset.mode as Mode;
      b.setAttribute('aria-pressed', String(m === current));
      b.classList.toggle('armed', m === armed);
    }
    els.modeLabel.textContent = g ? (g.daily ? `Günün · ${DIFFICULTY_LABEL[g.difficulty]}` : DIFFICULTY_LABEL[g.difficulty]) : '';
    els.loading.hidden = !generating;
    renderTimer();
  }

  /* ----------------------------- oyun ----------------------------- */
  function clearHint(): void {
    hintCell = -1;
    hintArea = new Set();
  }

  function commit(action: Action | null): void {
    if (!action) return;
    history.push(action);
    armed = null;
    clearHint();
  }

  function afterPlacement(cell: number): void {
    if (!game) return;
    board.pop(cell);
    const units = completedUnitsAt(game, cell);
    if (units.length) board.flash([...new Set(units.flatMap((u) => u.cells))]);
    if (isWon(game)) finish();
  }

  function input(d: number, asNote: boolean): void {
    if (!game || game.finished || selected < 0) return;
    if (noteMode || asNote) {
      commit(toggleNote(game, selected, d));
    } else {
      const a = setDigit(game, selected, d);
      commit(a);
      if (a && game.values[selected] === d) afterPlacement(selected);
    }
    render();
    persist();
  }

  function eraseSelected(): void {
    if (!game || game.finished || selected < 0) return;
    commit(erase(game, selected));
    render();
    persist();
  }

  function undo(): void {
    if (!game || game.finished) return;
    const a = history.undo(game);
    if (a) {
      selected = a[0].cell;
      clearHint();
    }
    render();
    persist();
  }

  function redo(): void {
    if (!game || game.finished) return;
    const a = history.redo(game);
    if (a) {
      selected = a[0].cell;
      clearHint();
    }
    render();
    persist();
    if (a && isWon(game)) finish();
  }

  function hint(): void {
    if (!game || game.finished) return;
    const h = getHint(game.values, game.solution);
    if (!h) return;
    game.hints++;
    selected = h.cell;
    if (h.kind === 'wrong') {
      hintCell = h.cell;
      hintArea = new Set();
    } else {
      const a = setDigit(game, h.cell, h.digit);
      commit(a);
      hintCell = h.cell;
      hintArea = new Set(h.cells);
      if (a) afterPlacement(h.cell);
    }
    setStatus(h.explanation);
    render();
    if (board.hasFocus()) board.focus(selected);
    persist();
  }

  function finish(): void {
    if (!game) return;
    accumulate();
    game.finished = true;
    ticking = false;
    const d = game.difficulty;
    const prevBest = save.best[d];
    let note = '';
    if (game.hints === 0 && (!prevBest || game.elapsedMs < prevBest)) {
      save.best[d] = Math.round(game.elapsedMs);
      note = prevBest ? 'Yeni rekor.' : 'İlk kayıt.';
    } else if (game.hints > 0) {
      note = 'İpucu kullanıldığı için en iyi süreye sayılmadı.';
    }
    persist();
    setStatus('Çözüldü.');
    render();

    byId('done-diff').textContent = (game.daily ? 'Günün · ' : '') + DIFFICULTY_LABEL[d];
    byId('done-time').textContent = formatTime(game.elapsedMs);
    byId('done-hints').textContent = String(game.hints);
    byId('done-best').textContent = save.best[d] ? formatTime(save.best[d]!) : '—';
    byId('done-note').textContent = note;
    // Tamamlanma vurgusu görünsün diye kısa bir bekleme (azaltılmış harekette yok).
    setTimeout(() => {
      if (!els.dialog.open) els.dialog.showModal();
    }, reducedMotion.matches ? 0 : 650);
  }

  function startNew(mode: Mode): void {
    const today = dailyConfig(new Date());
    const difficulty = mode === 'daily' ? today.difficulty : mode;
    const seed = mode === 'daily' ? today.seed : randomSeed();
    const id = ++requestId;
    generating = true;
    armed = null;
    clearHint();
    setStatus(mode === 'daily' ? `Günün bulmacası (${today.key}) hazırlanıyor…` : 'Yeni bulmaca hazırlanıyor…');
    syncTimer();
    render();
    requestPuzzle(difficulty, seed).then((p) => {
      if (id !== requestId) return; // daha yeni bir istek var
      generating = false;
      game = newGame(p, mode === 'daily' ? today.key : null);
      history.clear();
      noteMode = false;
      selected = game.puzzle.indexOf(0);
      setStatus(
        mode === 'daily'
          ? `Günün bulmacası · ${today.key}. Herkes bugün aynı tahtayı çözüyor.`
          : `${DIFFICULTY_LABEL[game.difficulty]} bulmaca hazır.`,
      );
      persist();
      syncTimer();
      render();
    });
  }

  function hasProgress(g: GameState): boolean {
    return g.values.some((v, i) => v !== g.puzzle[i]) || g.notes.some((n) => n !== 0);
  }

  function onModeClick(mode: Mode): void {
    if (generating) return;
    const today = dailyConfig(new Date()).key;
    if (mode === 'daily' && game?.daily === today && !game.finished) {
      setStatus('Zaten günün bulmacasındasın.');
      return;
    }
    if (game && !game.finished && hasProgress(game) && armed !== mode) {
      armed = mode;
      setStatus('Bu oyun silinecek. Onaylamak için aynı düğmeye tekrar bas.');
      render();
      return;
    }
    startNew(mode);
  }

  /* ----------------------------- olaylar ----------------------------- */
  for (const b of els.modes) b.addEventListener('click', () => onModeClick(b.dataset.mode as Mode));
  els.undo.addEventListener('click', undo);
  els.redo.addEventListener('click', redo);
  els.erase.addEventListener('click', eraseSelected);
  els.hint.addEventListener('click', hint);
  els.notes.addEventListener('click', () => {
    noteMode = !noteMode;
    render();
  });
  els.errors.addEventListener('click', () => {
    save.settings.errors = save.settings.errors === 'conflicts' ? 'off' : 'conflicts';
    persist();
    render();
  });
  byId('done-close').addEventListener('click', () => els.dialog.close());
  byId('done-again').addEventListener('click', () => {
    els.dialog.close();
    if (game) startNew(game.daily ? DIFFICULTIES[1] : game.difficulty);
  });
  els.dialog.addEventListener('close', () => syncTimer());

  function move(dr: number, dc: number): void {
    const cur = selected < 0 ? 40 : selected;
    const r = (((cur / 9) | 0) + dr + 9) % 9;
    const c = ((cur % 9) + dc + 9) % 9;
    const focusInBoard = board.hasFocus();
    selected = r * 9 + c;
    render();
    if (focusInBoard) board.focus(selected);
  }

  document.addEventListener('keydown', (e) => {
    if (els.dialog.open) return;
    const target = e.target as HTMLElement;
    const onButton = target.tagName === 'BUTTON';
    const mod = e.ctrlKey || e.metaKey;

    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
      return;
    }
    if (e.altKey) return;

    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) {
      e.preventDefault();
      input(Number(m[1]), e.shiftKey);
      return;
    }
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        move(-1, 0);
        return;
      case 'ArrowDown':
        e.preventDefault();
        move(1, 0);
        return;
      case 'ArrowLeft':
        e.preventDefault();
        move(0, -1);
        return;
      case 'ArrowRight':
        e.preventDefault();
        move(0, 1);
        return;
      case 'Backspace':
      case 'Delete':
      case '0':
        e.preventDefault();
        eraseSelected();
        return;
      case 'n':
      case 'N':
        noteMode = !noteMode;
        render();
        return;
      case 'Escape':
        if (!onButton) {
          clearHint();
          render();
        }
        return;
    }
  });

  /* ----------------------------- açılış ----------------------------- */
  if (save.game && !save.game.finished) {
    game = save.game;
    selected = game.values.indexOf(0);
    setStatus(game.daily ? `Günün bulmacasına kaldığın yerden devam.` : 'Kaldığın yerden devam.');
    syncTimer();
    render();
  } else {
    const today = dailyConfig(new Date()).key;
    startNew(save.game?.daily === today ? 'orta' : 'daily');
  }
}

