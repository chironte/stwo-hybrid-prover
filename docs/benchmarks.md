# Benchmarks & Validation

All measurements below were collected without altering cryptographic parameters, security bits, or proof formats, and with `VmSwap = 0` throughout.

## 1. Fixture Microbenchmarks (`e0035ffc8` / `deps-v16` baseline, 10 repetitions)

- **CPU:** Intel Core i5-10400 @ 2.90 GHz, pinned to 6 effective vCPUs (`0-2,5,10-11`)
- **Build flags:** `RUSTC_BOOTSTRAP=1 RUSTFLAGS="-C target-feature=+avx2,+fma,+bmi2"`
- **Repetitions:** 10 per variant on canonical `Transfer` and `Withdraw` fixtures

| Variant | Commit | Transfer Median | Transfer Peak RSS | Withdraw Median | Withdraw Peak RSS |
| --- | --- | ---: | ---: | ---: | ---: |
| Base AVX2 (`deps-v16`) | `cf0160997` | `15.009 s` | `3.68 GiB` | `15.397 s` | `3.80 GiB` |
| + Opt-1 (`cairo_tree`) | `7dca77789` | `14.693 s` | `3.61 GiB` | `15.040 s` | `3.64 GiB` |
| + Opt-2 (`block_cols`) | `2947ab869` | `13.861 s` | `3.75 GiB` | `14.234 s` | `3.78 GiB` |
| + E2-1 (`tiled_xpose`) | `d9c3122e4` | `13.776 s` | `3.76 GiB` | `14.224 s` | `3.86 GiB` |
| + E2-2 (`fft_log17`, reverted) | `175b81f7f` | `13.799 s` | `3.79 GiB` | `14.246 s` | `3.72 GiB` |
| **+ E2-3 (`blake_pow`, final)** | `86445451e` | **`13.472 s`** | **`3.71 GiB`** | **`13.898 s`** | **`3.78 GiB`** |

- **CPU time (`E2-3`):** `696.02 s` user CPU (Transfer), `715.20 s` user CPU (Withdraw).
- **Cgroup memory delta (`E2-3`):** `2,524 MiB` (`2.46 GiB`), `PEAK_SWAP_KiB = 0`.
- **Proof SHA-256 equivalence:** Byte-identical across all variants:
  - Transfer: `2d2ceb965b0a9183b0ccf5ff73e7aa37f2dd90eff3417afda79e50330cbab6c9`
  - Withdraw: `3548498613cc471c4c721831d31dae30d81381c11740dff2065fa3b806b8f522`

## 2. Live Sepolia `starknet_transaction_prover` Comparison

- **Host:** 8 online vCPUs (Intel Core i5-10400 @ 2.90 GHz), 10 GiB RAM, 8.0 GiB Swap (`MAX_CONCURRENT_REQUESTS=1`, `CHAIN_ID=SN_SEPOLIA`)
- **RPC:** Self-hosted Juno node with 32-block storage proof window (`HEAD - 10`)
- **Workload:** Signed `INVOKE` v3 transaction (`approve(STRK20_POOL, 0)`) submitted via `starknet_proveTransaction`

### Identical-Input Same-Block Comparison (Original `deps-v16` vs Chironte Hybrid V2)

Both binaries were executed sequentially on the **exact same block, transaction, and state** on the 8-vCPU / 10 GiB Sepolia host:

| Block | Binary | Latency | Speedup | Proof Length | Full Proof SHA-256 |
| --- | --- | ---: | ---: | ---: | --- |
| `20335418` | Original `deps-v16` | `26.694 s` | — | `318,432` | `ba5e0ee1e5226e1a...` (16-char prefix logged) |
| `20335418` | **Chironte Hybrid V2** | **`12.705 s`** | **-52.4% (2.10x)** | **`318,432`** | `ba5e0ee1e5226e1a...` (identical) |
| `20337051` | Original `deps-v16` | `22.670 s` | — | `314,840` | `5424a34cea4fea37e5660977f832d45f30048342e5f4925e5dbe12ac708499b7` |
| `20337051` | **Chironte Hybrid V2** | **`11.634 s`** | **-48.7% (1.95x)** | **`314,840`** | `5424a34cea4fea37e5660977f832d45f30048342e5f4925e5dbe12ac708499b7` |

### Original `deps-v16` Binary (167 MiB)

| Run | Block | Latency | Proof Length |
| --- | --- | ---: | ---: |
| 1 | `20334904` | `22.401 s` | `317,388` |
| 2 | `20334904` | `21.988 s` | `317,388` |
| 3 | `20334950` | `22.276 s` | `316,184` |

- **Summary:** Mean `22.222 s`, Median `22.276 s`.
- **Memory & Swap:** Peak `MemoryCurrent = 3.02 GiB`, `VmRSS = 2.73 GiB`, `VmHWM = 4.08 GiB`, `VmSwap = 0`.

### Chironte Hybrid V2 Binary (157 MiB, `starkware-libs/sequencer` `148de4452` + `a88afab5d`)

| Run | Mode | Latency | Proof Length |
| --- | --- | ---: | ---: |
| 1 (cold) | `HEAD - 10` | `13.337 s` | `308,072` |
| 2 | `HEAD - 10` | `12.249 s` | `314,884` |
| 3 | `HEAD - 10` | `12.691 s` | `307,900` |
| 4 | `HEAD - 10` | `12.606 s` | `309,016` |

- **Summary:** Mean `12.721 s`, Median `12.649 s`, Warm Median `12.606 s` (**~43.4% latency reduction** vs `deps-v16`).
- **Memory & Swap:** Peak `MemoryCurrent = 2.46 GiB`, `VmHWM = 3.36 GiB`, cgroup `memory.peak = 3.7 GiB`, `VmSwap = 0`.

## 3. Unit & Differential Tests

```bash
RUSTC_BOOTSTRAP=1 RUSTFLAGS="-C target-feature=+avx2,+fma,+bmi2" \
  cargo +stable test --release --offline -p stwo -p stwo-constraint-framework \
  --features stwo/prover,stwo/parallel
```

- `stwo`: `294 passed; 0 failed` (including `test_transpose_vecs_differential_even_and_odd`, `test_hash_16_grind_matches_hash_16_differential`, `test_parallel_grind_with_high_pow_bits`, `test_grind_blake_is_deterministic`, `striped_commitments_and_openings_match_the_cpu_reference`, `fft_cpu_matrix_on_one_and_four_workers`).
- `stwo-constraint-framework`: `3 passed; 0 failed`.
- Doctests: `10 passed; 0 failed`.

## 4. On-Chain Settlement Status & FPI Policy

- **On-chain L2 settlement remains pending:** End-to-end `starknet_proveTransaction` generation for STRK20 `deposit` (`autoRegister + autoSetup + deposit 0.01 STRK`) succeeded in `14.764 s` (`proof_len = 313,084`), and `starknet_estimateFee` reached the Sepolia pool `apply_actions` entrypoint. On-chain execution reverted with `SCREENING_REQUIRED` because STRK20 v0.14.3 deposits require an on-chain FPI screening attestation signature.
- **Independent FPI integration:** Chironte maintains FPI as an independent external integration and does not attempt to bypass protocol screening requirements.

