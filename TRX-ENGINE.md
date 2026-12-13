# TRX Engine

Mobile-first browser gaming engine based on BoxedWine 26R2. Preserve upstream GPLv2 licensing and notices.

## Baseline

Build the single-threaded WASM JIT using Emscripten 5.0.7 and `make jit` in `project/emscripten`. Supply a compatible Wine filesystem separately. Validate Notepad and a Win32 test executable before optimizing CPU or graphics.

## Milestones

- Safari and Telegram WebView compatibility
- TRXHub library and input integration
- Interpreter versus JIT benchmarks
- Memory, frame pacing and persistent game data

No game compatibility or performance claims until measured.
