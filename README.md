# Chironte Stwo Hybrid Prover (`chironte/stwo-hybrid-prover`)

A performance-oriented fork of **StarkWare `proving` / Stwo** (`SHARP8.0-RC1.1`, commit `e0035ffc8`) layered on top of the **SNIP-36 Low-Memory V2** (`deps-v16`) patchset, developed and maintained by **Chironte** for STRK20 / Starknet transaction proving on constrained 8-vCPU / 10 GiB RAM hosts without swap dependency.

## Overview

The upstream `proving-v2.patch` (`deps-v16`) reduces peak RAM so Stwo can prove STRK20 transactions on smaller machines, but its aggressive streaming thresholds force repeated witness/evaluation passes and limit throughput. **Chironte Hybrid V2** preserves full cryptographic equivalence, verifier compatibility, and zero swap usage within a `< 6 GiB` cgroup envelope while cutting end-to-end transaction proving latency by **~43%** on Sepolia.

### Key Optimizations

1. **`cairo_preprocessed_tree` Reuse (`Opt-1`)** — Caches `cairo_preprocessed_tree` via `LazyPrecompute` in `crates/privacy_prove/src/lib.rs`, avoiding redundant preprocessed tree reconstruction.
2. **Adaptive Hybrid Composition Sizing (`Opt-2`)** — Replaces static Low-Memory V2 streaming limits in `crates/constraint-framework/src/prover/component_prover.rs` with bounded hybrid `BLOCK_COLUMNS_BYTES` and `MAX_LOG_N_BLOCKS` values calibrated for 4–8 GiB memory envelopes.
3. **L1/L2 Cache-Tiled `transpose_vecs` (`E2-1`)** — Implements cache-tiled vector transposition in `crates/stwo/src/prover/backend/simd/fft/mod.rs` for improved cache locality during SIMD FFT stages.
4. **Specialized `hash_16_grind` & Early-Exit PoW (`E2-3`)** — Introduces a specialized 16-lane SIMD Blake2s PoW kernel (`hash_16_grind`) with early-exit checking in `crates/stwo/src/prover/backend/simd/blake2s.rs` and `crates/stwo/src/prover/backend/simd/grind.rs`.
5. **Toolchain Compatibility** — Minimal fixes for `rustc 1.100` (`Mask::to_simd`, `std::simd::Select`).

> **Note:** `CACHED_FFT_LOG_SIZE=17` (`E2-2`, commit `175b81f7f`) was evaluated and reverted to `16` in `86445451e` because it did not improve median latency.

## Correctness & Cryptographic Equivalence

- **Zero cryptographic parameter changes:** Security parameters, PoW bits, FRI blowup/queries, and STARK proof formats are untouched.
- **Byte-identical fixture proofs:** On both `Transfer` and `Withdraw` fixtures, Hybrid V2 produces the exact same proof SHA-256 as the `deps-v16` AVX2 baseline (`2d2ceb965b0a9183b0ccf5ff73e7aa37f2dd90eff3417afda79e50330cbab6c9` and `3548498613cc471c4c721831d31dae30d81381c11740dff2065fa3b806b8f522`).
- **Unit & differential tests:**
  ```bash
  RUSTC_BOOTSTRAP=1 RUSTFLAGS="-C target-feature=+avx2,+fma,+bmi2" \
    cargo +stable test --release --offline -p stwo -p stwo-constraint-framework \
    --features stwo/prover,stwo/parallel
  ```
  Verified: `294 passed; 0 failed` (`stwo`), `3 passed; 0 failed` (`stwo-constraint-framework`), `10 passed; 0 failed` (doctests), including `test_transpose_vecs_differential_even_and_odd` (`log_n_vecs = 0..=13`) and `test_hash_16_grind_matches_hash_16_differential`.

## Building `starknet_transaction_prover`

To build `starknet_transaction_prover` from `starkware-libs/sequencer` (`deps-v16`, commit `148de44521b49e32c5a675e287572768932cc99e`) using this repository:

1. Clone `starkware-libs/sequencer` at `148de44521b49e32c5a675e287572768932cc99e`.
2. Add a `[patch."https://github.com/starkware-libs/proving"]` section to `sequencer/Cargo.toml`:
   ```toml
   [patch."https://github.com/starkware-libs/proving"]
   privacy-prove = { path = "/path/to/stwo-hybrid-prover/crates/privacy_prove" }
   privacy-circuit-verify = { path = "/path/to/stwo-hybrid-prover/crates/circuit_verify" }
   ```
3. Build with the `stwo_proving` feature enabled (required; omitting it builds a stub binary):
   ```bash
   RUSTC_BOOTSTRAP=1 RUSTFLAGS="-C target-feature=+avx2,+fma,+bmi2" \
     cargo +stable build --release -p starknet_transaction_prover --features stwo_proving
   ```

## Benchmarks Summary

See [docs/benchmarks.md](docs/benchmarks.md) for full methodology, 10-repetition fixture tables, and live Sepolia `starknet_transaction_prover` results:

- **Fixture microbenchmarks (6 vCPUs, i5-10400 @ 2.90GHz, 10 reps):**
  - `Transfer`: `15.009 s` -> **`13.472 s`** median (`2.46 GiB` cgroup delta, `0` swap).
  - `Withdraw`: `15.397 s` -> **`13.898 s`** median (`3.78 GiB` peak RSS, `0` swap).
- **Live Sepolia `starknet_transaction_prover` (8 vCPUs, 10 GiB RAM):**
  - **Identical-input comparison:** **`12.705 s` vs `26.694 s`** on block `20335418` (**52.4% latency reduction**, identical `proof_len=318,432`); **`11.634 s` vs `22.670 s`** on block `20337051` (**48.7% reduction**) with identical full SHA-256 `5424a34cea4fea37e5660977f832d45f30048342e5f4925e5dbe12ac708499b7`.
  - **Consecutive `HEAD - 10` runs:** Original `deps-v16` `22.276 s` median (`22.222 s` mean) vs **Chironte Hybrid V2** **`12.649 s` median** (`12.606 s` warm median, `12.721 s` mean — **43.4% faster**), peak `VmHWM=3.36 GiB`, `MemoryCurrent=2.46 GiB`, cgroup `memory.peak=3.7 GiB`, `VmSwap=0`.
- **On-chain L2 settlement status:** End-to-end `starknet_proveTransaction` generation for STRK20 `deposit` succeeded (`14.764 s`), while **on-chain L2 settlement remains pending** (`SCREENING_REQUIRED`). STRK20 v0.14.3 pool deposits require an independent FPI screening attestation; Chironte maintains FPI as a separate integration without bypassing protocol requirements.
- **Mainnet readiness:** Mainnet activation is staged behind completion of the 24-hour Sepolia monitor and active verifier compatibility validation, with immediate rollback to the preserved `deps-v16` binary.

## Hardware Requirements & Known Limitations

- **CPU requirements:** Linux `x86_64` processor with **`AVX2`**, **`FMA`**, and **`BMI2`** instruction set extensions (validated on Intel Core i5-10400 @ 2.90 GHz). Binaries compiled with `-C target-feature=+avx2,+fma,+bmi2` will raise `SIGILL` on older CPUs lacking these flags.
- **Memory & concurrency:** Designed for 8-vCPU / 10 GiB RAM hosts with `MAX_CONCURRENT_REQUESTS=1` (`MAX_QUEUED_REQUESTS=4`). Peak resident memory reaches ~3.36 GiB (`VmHWM`) / ~3.7 GiB cgroup `memory.peak` with `0` swap. Running multiple concurrent proofs on 10 GiB hosts is not supported without increasing RAM.
- **Toolchain requirement:** Uses `RUSTC_BOOTSTRAP=1` with `cargo +stable` (`rustc 1.100`) because Stwo's SIMD backend relies on `portable_simd`.
- **Storage proof window:** When paired with Juno, `starknet_proveTransaction` requires historical storage proofs at `HEAD - 10`; the RPC node must retain at least 32 recent blocks (e.g., `chironte/juno-snapshot-proofs` with `--rpc-storage-proof-window=32`).

## Measurement Methodology

- **Fixture microbenchmarks:** 10 repetitions per variant pinned to 6 effective vCPUs (`0-2,5,10-11`), measuring wall-clock median, user CPU time, `VmHWM`, cgroup memory delta, `PEAK_SWAP_KiB`, and full proof SHA-256 equivalence against `deps-v16`.
- **Live Sepolia benchmarks:** Executed end-to-end via `starknet_proveTransaction` against `HEAD - 10` (and identical fixed-block comparisons) on the same 8-vCPU / 10 GiB prover host, sampling `MemoryCurrent`, `VmRSS`, `VmHWM`, `VmSwap`, and `CPUUsageNSec`.

## Attribution & License

Licensed under the **Apache License, Version 2.0** ([LICENSE](LICENSE)). See [NOTICE](NOTICE) for full upstream attributions to **StarkWare** (`starkware-libs/proving`) and **SNIP-36 Prover Backend** (`proving-v2.patch`).
