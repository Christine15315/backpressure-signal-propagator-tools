// Core implementation of the backpressure signal propagator.
//
// The design deliberately separates the propagation mechanism from the
// stream construction so that the same logic can be reused with any
// Readable-like source.  The key insight is that backpressure is a
// *signal*, not a property of a single stream: a consumer that is slow
// must be able to tell its producer to slow down, and that producer may
// itself be a consumer of an earlier stage.  This module provides the
// primitive that lets that signal travel upstream.

import { EventEmitter } from 'node:events';

/**
 * A tiny EventEmitter used to carry a single boolean pressure signal.
 *
 * Why not use the stream's own 'pause'/'resume' events?  Because those
 * are emitted by the stream machinery in response to internal buffering
 * decisions, and we need a signal that is explicitly driven by the
 * *consumer's* capacity.  A dedicated emitter keeps the two concerns
 * separate and testable without a real stream.
 */
export class PressureSignal extends EventEmitter {
  #pressured = false;

  /**
   * @param {boolean} value
   */
  set(value) {
    const next = Boolean(value);
    if (next === this.#pressured) {
      return;
    }
    this.#pressured = next;
    this.emit(next ? 'pressured' : 'relieved', next);
  }

  /**
   * @returns {boolean}
   */
  get() {
    return this.#pressured;
  }
}

/**
 * Wrap a Readable-like source so that its `pause()` and `resume()`
 * methods are driven by a pressure signal.
 *
 * The returned object is a plain object with the same `read`, `on`, and
 * `pipe` surface as the source, plus a `signal` property that can be
 * used to push pressure upstream.  We return a concrete object rather
 * than a closure so that callers can inspect and extend it.
 *
 * @param {object} source - an object with `pause`, `resume`, `on`.
 * @param {PressureSignal} [signal] - optional pre-existing signal.
 * @returns {{ signal: PressureSignal, pause: () => void, resume: () => void, on: Function, read: Function }}
 */
export function propagate(source, signal = new PressureSignal()) {
  if (!source || typeof source.pause !== 'function' || typeof source.resume !== 'function') {
    throw new TypeError('source must implement pause() and resume()');
  }

  const onPressured = () => {
    source.pause();
  };
  const onRelieved = () => {
    source.resume();
  };

  signal.on('pressured', onPressured);
  signal.on('relieved', onRelieved);

  // If the signal is already pressured when we attach, honour it
  // immediately.  This matters when a consumer attaches after the
  // producer has already started emitting.
  if (signal.get()) {
    source.pause();
  }

  return {
    signal,
    pause: () => source.pause(),
    resume: () => source.resume(),
    on: (...args) => source.on(...args),
    read: (...args) => source.read(...args),
  };
}

/**
 * A minimal Readable-like source that emits chunks on demand.
 *
 * This exists so that the library can be used without pulling in the
 * full `stream` module, and so that tests can exercise the propagation
 * logic deterministically.  It is not a full Readable implementation;
 * it only supports the subset needed by `propagate`.
 */
export class ChunkSource extends EventEmitter {
  #chunks;
  #index = 0;
  #paused = false;

  /**
   * @param {Array<unknown>} chunks
   */
  constructor(chunks = []) {
    super();
    this.#chunks = Array.from(chunks);
  }

  /**
   * @returns {unknown|undefined}
   */
  read() {
    if (this.#paused) {
      return undefined;
    }
    if (this.#index >= this.#chunks.length) {
      return undefined;
    }
    return this.#chunks[this.#index++];
  }

  pause() {
    this.#paused = true;
  }

  resume() {
    this.#paused = false;
  }

  /**
   * @returns {boolean}
   */
  isPaused() {
    return this.#paused;
  }
}
