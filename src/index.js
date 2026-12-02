// Public entry point for backpressure-signal-propagator-tools.
//
// Re-exports the core primitives so that consumers can import from a
// single path without knowing the internal layout.

export { PressureSignal, propagate, ChunkSource } from './core.js';
