import test from 'node:test';
import assert from 'node:assert/strict';

import { PressureSignal, propagate, ChunkSource } from '../src/index.js';

test('PressureSignal starts unpressured', () => {
  const s = new PressureSignal();
  assert.equal(s.get(), false);
});

test('PressureSignal emits pressured once per transition', () => {
  const s = new PressureSignal();
  let count = 0;
  s.on('pressured', () => { count += 1; });
  s.set(true);
  s.set(true);
  s.set(false);
  s.set(false);
  assert.equal(count, 1);
  assert.equal(s.get(), false);
});

test('PressureSignal emits relieved once per transition', () => {
  const s = new PressureSignal();
  let count = 0;
  s.on('relieved', () => { count += 1; });
  s.set(true);
  s.set(false);
  s.set(false);
  s.set(true);
  s.set(false);
  assert.equal(count, 2);
});

test('propagate pauses source when signal becomes pressured', () => {
  const source = new ChunkSource([1, 2, 3]);
  const wrapped = propagate(source);
  assert.equal(source.isPaused(), false);
  wrapped.signal.set(true);
  assert.equal(source.isPaused(), true);
  wrapped.signal.set(false);
  assert.equal(source.isPaused(), false);
});

test('propagate honours an already-pressured signal', () => {
  const source = new ChunkSource([1]);
  const signal = new PressureSignal();
  signal.set(true);
  const wrapped = propagate(source, signal);
  assert.equal(source.isPaused(), true);
  wrapped.signal.set(false);
  assert.equal(source.isPaused(), false);
});

test('propagate throws when source lacks pause/resume', () => {
  assert.throws(() => propagate({}), TypeError);
  assert.throws(() => propagate({ pause() {} }), TypeError);
});

test('propagate exposes read that delegates to source', () => {
  const source = new ChunkSource(['a', 'b']);
  const wrapped = propagate(source);
  assert.equal(wrapped.read(), 'a');
  assert.equal(wrapped.read(), 'b');
  assert.equal(wrapped.read(), undefined);
});

test('propagate read returns undefined while paused', () => {
  const source = new ChunkSource(['a']);
  const wrapped = propagate(source);
  wrapped.signal.set(true);
  assert.equal(wrapped.read(), undefined);
  wrapped.signal.set(false);
  assert.equal(wrapped.read(), 'a');
});

test('propagate forwards events from source', () => {
  const source = new ChunkSource([]);
  const wrapped = propagate(source);
  let seen = null;
  wrapped.on('custom', (v) => { seen = v; });
  source.emit('custom', 42);
  assert.equal(seen, 42);
});

test('propagate returns the same signal instance it was given', () => {
  const source = new ChunkSource([]);
  const signal = new PressureSignal();
  const wrapped = propagate(source, signal);
  assert.equal(wrapped.signal, signal);
});

test('ChunkSource read returns undefined when exhausted', () => {
  const source = new ChunkSource([]);
  assert.equal(source.read(), undefined);
});

test('ChunkSource constructor copies input array', () => {
  const input = [1, 2];
  const source = new ChunkSource(input);
  input.push(3);
  assert.equal(source.read(), 1);
  assert.equal(source.read(), 2);
  assert.equal(source.read(), undefined);
});
