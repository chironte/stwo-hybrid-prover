#!/usr/bin/env node
/**
 * Reproducible Sepolia `starknet_proveTransaction` benchmark script.
 *
 * Usage:
 *   SEPOLIA_RPC="https://rpc.example.com/sepolia" \
 *   PROVER_URL="https://prover.example.com" \
 *   PROVER_API_KEY="your_api_key" \
 *   STARKNET_ACCOUNTS_PATH="$HOME/.starknet_accounts/starknet_open_zeppelin_accounts.json" \
 *   REPEATS=4 DYNAMIC_HEAD=1 node scripts/bench_sepolia_prover.mjs
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { Account, RpcProvider, constants } from 'starknet';

const SEPOLIA_RPC = process.env.SEPOLIA_RPC;
const PROVER_URL = process.env.PROVER_URL;
const PROVER_API_KEY = process.env.PROVER_API_KEY || '';
const ACCOUNTS_PATH =
  process.env.STARKNET_ACCOUNTS_PATH ||
  path.join(process.env.HOME || '', '.starknet_accounts', 'starknet_open_zeppelin_accounts.json');

const STRK_ADDR = '0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d';
const POOL_ADDR = '0x0254a6b2997ef52e9f830ce1f543f6b29768295e8d17e2267d672c552cfe0d91';

const REPEATS = Number(process.env.REPEATS || 3);
const FIXED_BLOCK = process.env.FIXED_BLOCK ? Number(process.env.FIXED_BLOCK) : null;
const HEAD_OFFSET = Number(process.env.HEAD_OFFSET || 10);
const DYNAMIC_HEAD = process.env.DYNAMIC_HEAD === '1';

if (!SEPOLIA_RPC || !PROVER_URL) {
  console.error('Missing required env vars: SEPOLIA_RPC and PROVER_URL');
  process.exit(1);
}

async function jsonRpc(url, method, params, extraHeaders = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${res.status} non-JSON from ${url}: ${text.slice(0, 300)}`);
  }
  if (json.error) {
    throw new Error(`RPC ${method} error: ${JSON.stringify(json.error)}`);
  }
  return json.result;
}

async function main() {
  const accountsJson = JSON.parse(fs.readFileSync(ACCOUNTS_PATH, 'utf8'));
  const accInfo =
    accountsJson['alpha-sepolia']?.deployer || Object.values(accountsJson['alpha-sepolia'] || {})[0];
  if (!accInfo?.address || !accInfo?.private_key) {
    throw new Error(`Sepolia account not found in ${ACCOUNTS_PATH}`);
  }

  const head = Number(await jsonRpc(SEPOLIA_RPC, 'starknet_blockNumber', []));
  const targetBlock = FIXED_BLOCK || Math.max(1, head - HEAD_OFFSET);
  const provider = new RpcProvider({ nodeUrl: SEPOLIA_RPC });
  const account = new Account({
    provider,
    address: accInfo.address,
    signer: accInfo.private_key,
    cairoVersion: '1',
  });

  const nonce = await provider.getNonceForAddress(accInfo.address, targetBlock);
  const invocation = await account.buildInvocation(
    [
      {
        contractAddress: STRK_ADDR,
        entrypoint: 'approve',
        calldata: [POOL_ADDR, '0x0', '0x0'],
      },
    ],
    {
      nonce,
      version: '0x3',
      walletAddress: accInfo.address,
      cairoVersion: '1',
      chainId: constants.StarknetChainId.SN_SEPOLIA,
      tip: 0n,
      paymasterData: [],
      accountDeploymentData: [],
      proofFacts: [],
      nonceDataAvailabilityMode: 'L1',
      feeDataAvailabilityMode: 'L1',
      resourceBounds: {
        l1_gas: { max_amount: 0n, max_price_per_unit: 0n },
        l2_gas: { max_amount: 100_000_000n, max_price_per_unit: 0n },
        l1_data_gas: { max_amount: 4096n, max_price_per_unit: 0n },
      },
    }
  );

  const txPayload = {
    type: 'INVOKE',
    version: '0x3',
    sender_address: accInfo.address,
    calldata: invocation.calldata.map((x) => '0x' + BigInt(x).toString(16)),
    signature: Array.isArray(invocation.signature)
      ? invocation.signature.map((x) => '0x' + BigInt(x).toString(16))
      : [
          '0x' + BigInt(invocation.signature.r).toString(16),
          '0x' + BigInt(invocation.signature.s).toString(16),
        ],
    nonce: '0x' + BigInt(nonce).toString(16),
    resource_bounds: {
      l1_gas: { max_amount: '0x0', max_price_per_unit: '0x0' },
      l2_gas: { max_amount: '0x5f5e100', max_price_per_unit: '0x0' },
      l1_data_gas: { max_amount: '0x1000', max_price_per_unit: '0x0' },
    },
    tip: '0x0',
    paymaster_data: [],
    account_deployment_data: [],
    nonce_data_availability_mode: 'L1',
    fee_data_availability_mode: 'L1',
  };

  const headers = PROVER_API_KEY ? { 'x-api-key': PROVER_API_KEY } : {};
  console.log(`TARGET_BLOCK=${targetBlock} HEAD=${head} REPEATS=${REPEATS} DYNAMIC_HEAD=${DYNAMIC_HEAD}`);
  for (let i = 1; i <= REPEATS; i++) {
    const runBlock = DYNAMIC_HEAD
      ? Math.max(1, Number(await jsonRpc(SEPOLIA_RPC, 'starknet_blockNumber', [])) - HEAD_OFFSET)
      : targetBlock;
    const t0 = performance.now();
    const result = await jsonRpc(
      PROVER_URL,
      'starknet_proveTransaction',
      { transaction: txPayload, block_id: { block_number: runBlock } },
      headers
    );
    const dt = (performance.now() - t0) / 1000;
    const proofStr = typeof result?.proof === 'string' ? result.proof : JSON.stringify(result?.proof || '');
    const proofHash = crypto.createHash('sha256').update(proofStr).digest('hex');
    console.log(
      `run=${i} latency=${dt.toFixed(3)}s proof_len=${proofStr.length} proof_sha256=${proofHash.slice(0, 16)} facts=${JSON.stringify(result?.proof_facts || [])}`
    );
  }
}

main().catch((err) => {
  console.error('BENCH FAILED:', err);
  process.exit(1);
});
