#!/usr/bin/env node
/**
 * Fetch and verify the pinned Stockfish binary for a release build.
 *
 * Reads src-tauri/resources/stockfish/stockfish.lock.json, downloads the
 * artifact for the requested platform key, verifies its SHA-256 against the
 * lock (or, with --write, records the computed hash when the lock has none),
 * extracts the engine binary and places it next to the lock file so Tauri can
 * bundle it as a resource.
 *
 * Runs in CI (the release workflow). It is NOT run during normal development:
 * on a dev machine the engine manager locates Stockfish on PATH instead.
 *
 * Usage:
 *   node scripts/fetch-stockfish.mjs [--platform <key>] [--write]
 *
 * Platform keys are the keys under "artifacts" in the lock file, e.g.
 * windows-x86-64-avx2, windows-x86-64, ubuntu-x86-64-avx2. When omitted, a
 * sensible default is chosen from the host OS/arch.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, chmodSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LOCK_PATH = join(HERE, '..', 'src-tauri', 'resources', 'stockfish', 'stockfish.lock.json');
const OUT_DIR = dirname(LOCK_PATH);

function parseArgs(argv) {
  const out = { platform: null, write: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--platform') out.platform = argv[++i];
    else if (argv[i] === '--write') out.write = true;
  }
  return out;
}

function defaultPlatformKey(lock) {
  const { platform, arch } = process;
  if (platform === 'win32') return lock.artifacts['windows-x86-64-avx2'] ? 'windows-x86-64-avx2' : 'windows-x86-64';
  if (platform === 'linux') return 'ubuntu-x86-64-avx2';
  if (platform === 'darwin') return arch === 'arm64' ? 'macos-m1-apple-silicon' : 'macos-x86-64';
  throw new Error(`Unsupported host platform: ${platform}/${arch}`);
}

async function download(url, dest) {
  console.log(`↓ ${url}`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  return buf;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function extract(archivePath, workDir) {
  if (archivePath.endsWith('.zip')) {
    execFileSync('unzip', ['-o', archivePath, '-d', workDir], { stdio: 'inherit' });
  } else if (archivePath.endsWith('.tar') || archivePath.endsWith('.tar.gz') || archivePath.endsWith('.tgz')) {
    execFileSync('tar', ['-xf', archivePath, '-C', workDir], { stdio: 'inherit' });
  } else {
    throw new Error(`Unknown archive type: ${archivePath}`);
  }
}

/** Find a file by basename anywhere under dir. */
function findFile(dir, name) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      const found = findFile(full, name);
      if (found) return found;
    } else if (entry === name) {
      return full;
    }
  }
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
  const key = args.platform ?? defaultPlatformKey(lock);
  const artifact = lock.artifacts[key];
  if (!artifact) {
    throw new Error(`No artifact "${key}" in lock. Known: ${Object.keys(lock.artifacts).join(', ')}`);
  }

  const work = mkdtempSync(join(tmpdir(), 'sf-'));
  try {
    const archive = join(work, artifact.url.split('/').pop());
    const buf = await download(artifact.url, archive);
    const got = sha256(buf);

    if (artifact.sha256 && artifact.sha256 !== got) {
      throw new Error(
        `SHA-256 mismatch for ${key}\n  expected ${artifact.sha256}\n  got      ${got}`,
      );
    }
    if (!artifact.sha256) {
      if (args.write) {
        artifact.sha256 = got;
        writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n');
        console.log(`✓ recorded SHA-256 for ${key}: ${got}`);
      } else {
        console.log(`! lock has no SHA-256 for ${key}; computed ${got} (run with --write to pin)`);
      }
    } else {
      console.log(`✓ SHA-256 verified for ${key}`);
    }

    extract(archive, work);
    const binary = findFile(work, artifact.file);
    if (!binary) throw new Error(`Expected binary "${artifact.file}" not found after extraction`);

    const dest = join(OUT_DIR, artifact.file);
    copyFileSync(binary, dest);
    if (!artifact.file.endsWith('.exe')) chmodSync(dest, 0o755);
    console.log(`✓ placed ${artifact.file} in resources/stockfish/`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`✗ ${err.message}`);
  process.exit(1);
});
