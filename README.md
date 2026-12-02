# backpressure-signal-propagator-tools

A small toolkit for propagating consumer saturation upstream through a Readable-like source using an explicit boolean pressure signal and callback hooks.

## Usage

```js
import { ChunkSource, propagate } from 'backpressure-signal-propagator-tools';

const source = new ChunkSource(['a', 'b', 'c']);
const wrapped = propagate(source);

// A downstream consumer that is temporarily full signals pressure.
wrapped.signal.set(true);
console.log(source.isPaused()); // true
console.log(wrapped.read());    // undefined

// When the consumer drains, it relieves the pressure.
wrapped.signal.set(false);
console.log(source.isPaused()); // false
console.log(wrapped.read());    // 'a'
```

## Why this exists

Node's built-in streams already implement backpressure, but the signal is implicit: it lives inside the stream's internal buffer accounting and is not directly observable or controllable by the consumer. When you build a pipeline out of custom sources and sinks, you often need to tell an upstream producer "stop, I'm full" without pretending to be a full Readable. This library makes that signal explicit and testable.

The trade-off is that we do not try to be a full stream. `propagate` only requires `pause`, `resume`, and `on` on the source, and it returns a thin wrapper rather than a `Readable` subclass. That keeps the dependency surface at zero and the behaviour easy to reason about, at the cost of not interoperating with `pipe()` out of the box.

## The awkward edge

Pressure is edge-triggered, not level-triggered. Calling `signal.set(true)` twice in a row emits `pressured` only once, and `set(false)` twice emits `relieved` only once. If you attach a listener *after* the signal has already been pressured, `propagate` checks the current state and pauses the source immediately, but a bare `PressureSignal` will not replay the event for you. This is deliberate: replaying events is a policy decision that belongs to the consumer, not the signal.
