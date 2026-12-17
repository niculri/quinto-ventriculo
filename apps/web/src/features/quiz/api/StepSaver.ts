// Saves a test's steps in order and in the background, in batches of a round sent in one call with a copy in this
// browser: a failure waits for «Reintentar», a refused batch is dropped, and only its student's session sends one.
import { QUIZ_STEP_MAX_ANSWERS } from '@qv/schema/user';
import { StepRefusedError, answersOf, keepaliveBody } from './repository';
import type { QuizRepository, QuizStep } from './repository';
import { sendKept } from './sendKept';
import { keepWaiting } from './waitingSteps';

const noop = (): void => undefined;
/** What a save gives back when the session is no longer the one of the student who gave the batch. */
const ANOTHER_SESSION = Symbol('another session');

interface RoundMark {
  readonly id: string;
  readonly finished?: unknown;
}

/** Whether a step leaves at once: a choice of the cover, another round (or none) and the end of one. */
export function leavesAtOnce(
  before: RoundMark | null | undefined,
  after: RoundMark | null | undefined,
  choice: boolean,
): boolean {
  return (
    choice ||
    (before?.id ?? null) !== (after?.id ?? null) ||
    (!!after?.finished && !before?.finished)
  );
}

// A batch also leaves when the page asks for it at once, as the page hides (with `keepalive`) and when the test is
// read again or left.
/** A batch leaves once it has this many answers… */
const BATCH_ANSWERS = 5;
/** …or this long after its first step. */
export const BATCH_WAIT_MS = 60_000;

export interface PushOptions {
  /** Sends the batch at once, with what waited before it. */
  now?: boolean;
}

/** How long signing out waits for what waits to be saved with the session that gave it. */
const SIGN_OUT_WAIT_MS = 3000;

interface Batch {
  step: QuizStep;
  /** The student signed in when it was given (null while the session is not known): only their session sends it. */
  owner: string | null;
  /** It leaves as soon as the batches before it are saved. */
  ready: boolean;
  saved: Promise<void>;
  resolve: () => void;
}

const sectionOf = (step: QuizStep) => `${step.quizId}/${step.sectionId}`;
const roundOf = (step: QuizStep) => step.roundInfo?.id ?? null;
const countOf = (step: QuizStep) => step.answers?.length ?? 0;

/** A step as a batch sends it: its answer, if any, in `answers`. */
function asBatch(step: QuizStep): QuizStep {
  const { answer, ...rest } = step;
  const answers = answersOf(step);
  return answers.length ? { ...rest, answers } : rest;
}

/** A step joined to the batch waiting: the answers added up; the round, its choices and its info the last given. */
function join(batch: QuizStep, step: QuizStep): QuizStep {
  const answers = [...(batch.answers ?? []), ...(step.answers ?? [])];
  const preferences = step.preferences ?? batch.preferences;
  const roundInfo = step.roundInfo ?? batch.roundInfo;
  const moved = batch.moved ?? step.moved;
  return {
    quizId: step.quizId,
    sectionId: step.sectionId,
    round: step.round,
    ...(preferences === undefined ? {} : { preferences }),
    ...(roundInfo ? { roundInfo } : {}),
    ...(answers.length ? { answers } : {}),
    ...(moved ? { moved } : {}),
  };
}

export class StepSaver {
  /** The savers with steps not saved yet, also of a page already left: reading a test again waits for them. */
  private static unsettled = new Set<StepSaver>();

  /**
   * Sends what waits of a test anywhere in that repository, and what an earlier page of it left in this browser, and
   * waits for it; true if some could not be saved even so.
   */
  static async settle(repository: QuizRepository, quizId: string): Promise<boolean> {
    const waiting = () =>
      [...StepSaver.unsettled].filter(
        (s) => s.repository === repository && s.batches.some((b) => b.step.quizId === quizId),
      );
    await Promise.all(waiting().map((saver) => saver.flush()));
    const left = waiting();
    const busy = new Set([...StepSaver.unsettled].flatMap((s) => [...s.keepers.values()]));
    const sent = await sendKept(repository, quizId, busy);
    return left.length > 0 || !sent;
  }

  /** Whether some page has steps not saved yet. */
  static anyWaiting(): boolean {
    return StepSaver.unsettled.size > 0;
  }

  /**
   * Sends what waits on every page while the session that gave it is still there, as it signs out; what is not saved
   * within a few seconds stays in this browser, for that student only.
   */
  static async beforeSignOut(waitMs = SIGN_OUT_WAIT_MS): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<void>((r) => (timer = setTimeout(r, waitMs)));
    await Promise.race([Promise.all([...StepSaver.unsettled].map((s) => s.flush())), late]);
    clearTimeout(timer);
  }

  /**
   * By student, what tells this saver's copy in this browser apart from another page's (or tab's) of the same section;
   * a student's batches let go keep theirs, and anything given after goes under a new one.
   */
  private keepers = new Map<string, string>();
  private batches: Batch[] = [];
  private sending: Batch | null = null;
  private running = false;
  private loopDone: Promise<void> = Promise.resolve();
  private hidden = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** When the last step of each section was given, for the copy kept in this browser. */
  private keptAt = new Map<string, number>();
  private listeners = new Set<() => void>();
  failed: Error | null = null;
  /** The last batch the database refused; it stays said, as what it brought was not saved. */
  refused: Error | null = null;

  constructor(
    private readonly repository: QuizRepository,
    private readonly delays: number[] = [500, 2000],
  ) {}

  /** The batches not saved yet. */
  get pending(): number {
    return this.batches.length;
  }

  /**
   * Leaving the page now could lose something: a batch failed, one is on its way without `keepalive`, or what waits
   * is too large to go with it.
   */
  get atRisk(): boolean {
    if (this.failed || (this.sending && !this.hidden)) return true;
    return this.batches.length > 0 && keepaliveBody(this.batches.map((b) => b.step)) === null;
  }

  // An arrow property, so the same function is passed to `useSyncExternalStore` in every render.
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit() {
    for (const fn of this.listeners) fn();
  }

  push(step: QuizStep, options: PushOptions = {}): void {
    const next = asBatch(step);
    const owner = this.repository.owner();
    const last = this.batches.at(-1);
    let batch: Batch;
    if (
      last &&
      !last.ready &&
      last.owner === owner &&
      sectionOf(last.step) === sectionOf(next) &&
      roundOf(last.step) === roundOf(next) &&
      countOf(last.step) + countOf(next) <= QUIZ_STEP_MAX_ANSWERS
    ) {
      last.step = join(last.step, next);
      batch = last;
    } else {
      // A step of another round (or none, «Descartar») goes after: the round it replaces must be saved first. A
      // batch that is ready takes nothing more, so after a failure the next one still leaves (and retries) on its own.
      if (last) this.markReady(last);
      batch = this.open(next, owner);
    }
    const wasReady = batch.ready;
    if (options.now || countOf(batch.step) >= BATCH_ANSWERS) this.markReady(batch);
    this.keptAt.set(sectionOf(next), Date.now());
    this.keep(batch);
    StepSaver.unsettled.add(this);
    this.emit();
    if (this.batches[0]?.ready && (!this.failed || batch.ready !== wasReady)) this.run();
  }

  /** Saved once every step given so far is saved (or refused, or left for a student no longer signed in). */
  whenSaved(): Promise<void> {
    return this.batches.at(-1)?.saved ?? Promise.resolve();
  }

  retry(): void {
    this.sendAll();
  }

  /** Sends what waits, with `keepalive` while the page stays hidden. */
  hide(): void {
    this.hidden = true;
    this.sendAll();
  }

  shown(): void {
    this.hidden = false;
  }

  /** Sends everything that waits and waits until it is saved or a batch fails. */
  async flush(): Promise<void> {
    this.sendAll();
    while (this.running) await this.loopDone;
  }

  private sendAll() {
    for (const batch of this.batches) this.markReady(batch);
    if (this.batches.length) this.run();
  }

  private open(step: QuizStep, owner: string | null): Batch {
    let resolve = noop;
    const saved = new Promise<void>((r) => (resolve = r));
    const batch: Batch = { step, owner, ready: false, saved, resolve };
    this.batches.push(batch);
    this.timer ??= setTimeout(() => {
      this.timer = null;
      const open = this.batches.at(-1);
      if (open && !open.ready) {
        this.markReady(open);
        this.run();
      }
    }, BATCH_WAIT_MS);
    return batch;
  }

  private markReady(batch: Batch) {
    batch.ready = true;
    if (batch === this.batches.at(-1) && this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** The copy in this browser of this saver's batches not saved yet of a batch's section and student. */
  private keep({ step, owner }: Batch) {
    if (!owner) return;
    const section = sectionOf(step);
    const steps = this.batches
      .filter((b) => b.owner === owner && sectionOf(b.step) === section)
      .map((b) => b.step);
    const keptAt = this.keptAt.get(section) ?? Date.now();
    const { quizId, sectionId } = step;
    keepWaiting(owner, { quizId, sectionId, keeper: this.keeperOf(owner), keptAt }, steps);
  }

  private keeperOf(owner: string): string {
    const keeper = this.keepers.get(owner) ?? crypto.randomUUID();
    this.keepers.set(owner, keeper);
    return keeper;
  }

  /** Whether the session is still the one of the student who gave the batch. */
  private isTheirs(batch: Batch): boolean {
    return batch.owner === null || batch.owner === this.repository.owner();
  }

  /**
   * Saves a batch, trying again after each delay: null if it saved, the last error, or `ANOTHER_SESSION` if the
   * student who gave it is no longer signed in.
   */
  private async saveWithRetries(batch: Batch): Promise<Error | null | typeof ANOTHER_SESSION> {
    let error: Error | null = null;
    for (let attempt = 0; attempt <= this.delays.length; attempt++) {
      if (!this.isTheirs(batch)) return ANOTHER_SESSION;
      error = await this.trySave(batch.step);
      if (!error || error instanceof StepRefusedError) return error;
      if (attempt < this.delays.length) {
        await new Promise((r) => setTimeout(r, this.delays[attempt]));
      }
    }
    return error;
  }

  private async trySave(step: QuizStep): Promise<Error | null> {
    try {
      await this.repository.save(step, this.hidden ? { keepalive: true } : {});
      return null;
    } catch (e) {
      return e instanceof Error ? e : new Error(String(e));
    }
  }

  private run() {
    if (this.running) return;
    this.running = true;
    this.loopDone = this.loop();
  }

  private async loop() {
    this.failed = null;
    this.emit();
    try {
      while (this.batches[0]?.ready) {
        const batch = this.batches[0];
        this.sending = batch;
        const result = await this.saveWithRetries(batch);
        this.sending = null;
        if (result === ANOTHER_SESSION) {
          this.leave(batch.owner);
          continue;
        }
        if (result instanceof StepRefusedError) this.refused = result;
        else if (result) {
          this.failed = result;
          return;
        }
        this.batches.shift();
        this.keep(batch);
        batch.resolve();
        this.emit();
      }
    } finally {
      this.running = false;
      if (!this.batches.length) StepSaver.unsettled.delete(this);
      this.emit();
    }
  }

  /** Lets go of a student's batches, which stay in this browser's copy until their session reads the test again. */
  private leave(owner: string | null) {
    const theirs = this.batches.filter((b) => b.owner === owner);
    this.batches = this.batches.filter((b) => b.owner !== owner);
    if (this.timer && !this.batches.at(-1)) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (owner) this.keepers.delete(owner);
    for (const b of theirs) b.resolve();
    this.emit();
  }
}
