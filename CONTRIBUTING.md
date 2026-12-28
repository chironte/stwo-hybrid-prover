# Contributing

Thank you for your interest in **Chironte Stwo Hybrid Prover**.

## Scope of Contributions

- This repository maintains Chironte's Hybrid V2 performance optimizations layered on `starkware-libs/proving` (`e0035ffc8`) and `proving-v2.patch` (`deps-v16`).
- All contributions must preserve:
  - **Cryptographic equivalence:** No changes to security parameters, PoW bits, FRI configuration, or proof serialization.
  - **Bounded memory:** Peak memory must remain within a `< 6 GiB` cgroup envelope without relying on swap for standard STRK20 transaction proofs.
  - **Apache-2.0 compatibility:** All new code must be licensed under `Apache-2.0` (`Copyright 2026 Chironte` / `SPDX-License-Identifier: Apache-2.0` where applicable) and preserve upstream attributions in `NOTICE`.

## Running Tests

Before submitting a pull request, run the release unit and differential test suite with AVX2/FMA/BMI2 enabled:

```bash
RUSTC_BOOTSTRAP=1 RUSTFLAGS="-C target-feature=+avx2,+fma,+bmi2" \
  cargo +stable test --release --offline -p stwo -p stwo-constraint-framework \
  --features stwo/prover,stwo/parallel
```

## Pull Request Guidelines

1. Include benchmark results (median/mean latency, peak RSS / `MemoryCurrent`, `VmSwap`, and proof SHA-256 verification) using reproducible inputs.
2. Never commit private keys, API tokens, internal IP addresses, or unverified binary blobs.
3. Keep diffs focused and modular.
