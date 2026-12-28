# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Chironte Stwo Hybrid Prover**, especially any issue affecting STARK soundness, proof verification equivalence, memory safety, or side-channel/denial-of-service risks in the prover service:

- **Do not** open a public GitHub issue with exploit details.
- Report privately to **security@chironte.com** with:
  - A clear description of the issue and affected files/commits.
  - Minimal reproduction steps or fixture inputs (without sensitive keys or private infrastructure details).
  - Expected vs. observed behavior.

## Scope & Upstream Attribution

This repository is an independent fork of **StarkWare `proving` / Stwo** (`SHARP8.0-RC1.1`, `e0035ffc8`) with `snip-36-prover-backend` (`deps-v16`). Vulnerabilities in upstream Stwo or Starknet OS circuits that are not introduced by Chironte's modifications should also be coordinated with upstream maintainers when appropriate.

Chironte does not modify cryptographic parameters, security bits, FRI blowup factors, or verifier logic.
