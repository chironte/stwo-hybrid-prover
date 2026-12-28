# Changelog

## `v0.1.0-chironte.1` (2026-12-28)

Based on `starkware-libs/proving` (`e0035ffc8`, `SHARP8.0-RC1.1`) + `snip-36-prover-backend` `deps-v16` (`proving-v2.patch`).

### Performance
- `perf(privacy_prove)`: Reuse `cairo_preprocessed_tree` via `LazyPrecompute` (`7dca77789`).
- `perf(constraint-framework)`: Adaptive hybrid `BLOCK_COLUMNS_BYTES` and `MAX_LOG_N_BLOCKS` in `component_prover.rs` (`2947ab869`).
- `perf(stwo)`: L1/L2 cache-tiled `transpose_vecs` in `simd/fft/mod.rs` (`d9c3122e4`).
- `perf(stwo)`: Specialized `hash_16_grind` and early-exit Blake2s PoW grinding in `simd/blake2s.rs` and `simd/grind.rs` (`86445451e`).
- Evaluated `CACHED_FFT_LOG_SIZE=17` (`175b81f7f`) and reverted to `16` in `86445451e` based on benchmark results.

### Tests & Tooling
- `test(stwo)`: Differential tests `test_transpose_vecs_differential_even_and_odd` (`log_n_vecs = 0..=13`) and `test_hash_16_grind_matches_hash_16_differential` (`a88afab5d`).
- `fix(common, constraint-framework)`: `Mask::to_simd` and `std::simd::Select` imports for `rustc 1.100` (`17abc7a3b`, `cf0160997`).
- `docs`: Added `README.md`, `NOTICE`, `CHANGELOG.md`, `docs/benchmarks.md`, and `scripts/bench_sepolia_prover.mjs`.
