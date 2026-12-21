import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Fork version scheme: a build stacks the fork revision on top of the upstream
// base, e.g. 1.4.169-rc.0 → 1.4.169-rc.0.machamy.<rev>.local.<ts>.<commit>. The
// rev lives in the FORK_VERSION file and is bumped per fork milestone (see
// FORK_CHANGELOG.md). `forkRev` is optional so upstream's plain scheme still works.
export function createLocalBuildVersion(
  baseVersion,
  timestamp,
  commit,
  forkRev,
  edition = 'local'
) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(baseVersion)) {
    throw new Error(`Package version is not valid semver: ${baseVersion}`)
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('Local build timestamp is invalid.')
  }
  const sanitizedCommit = commit.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)
  if (!sanitizedCommit) {
    throw new Error('Git commit identity is empty.')
  }
  const sanitizedForkRev =
    forkRev == null
      ? ''
      : String(forkRev)
          .replace(/[^0-9A-Za-z-]/g, '')
          .slice(0, 32)
  const suffix = sanitizedForkRev
    ? `machamy.${sanitizedForkRev}.${edition}.${timestamp}.${sanitizedCommit}`
    : `${edition}.${timestamp}.${sanitizedCommit}`
  return baseVersion.includes('-') ? `${baseVersion}.${suffix}` : `${baseVersion}-${suffix}`
}

function readForkRevision() {
  try {
    const raw = readFileSync(resolve('FORK_VERSION'), 'utf8').trim()
    return raw.length > 0 ? raw : null
  } catch {
    return null
  }
}

// Fork: upstream never bumps package.json on main (releases are tags on side
// branches, and its hourly tooling relies on that), so the upstream release this
// fork tracks lives in FORK_UPSTREAM_RELEASE and only labels the build.
export function readForkUpstreamRelease(path = resolve('FORK_UPSTREAM_RELEASE')) {
  try {
    const raw = readFileSync(path, 'utf8').trim()
    return /^\d+\.\d+\.\d+$/.test(raw) ? raw : null
  } catch {
    return null
  }
}

export function getLocalBuildIdentity() {
  const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    encoding: 'utf8'
  }).trim()
  const baseVersion = readForkUpstreamRelease() ?? packageJson.version
  return {
    commit,
    version: createLocalBuildVersion(
      baseVersion,
      Date.now(),
      commit,
      readForkRevision(),
      // Internal builds say so in the version shown in Settings and About.
      process.env.ORCA_INTERNAL_UPDATE_FEED_URL ? 'internal' : 'local'
    )
  }
}

export function buildMacLocalElectronBuilderArgs({
  env = process.env,
  hostArch = process.arch,
  extraArgs = []
} = {}) {
  const args = [
    'exec',
    'electron-builder',
    '--config',
    'config/electron-builder.config.cjs',
    '--mac'
  ]
  const hasExplicitArch = extraArgs.some(
    (arg) => arg === '--x64' || arg === '--arm64' || arg === '--universal'
  )
  const configuredBunAot = env.ORCA_BUNDLED_BUN_AOT_RUNTIME?.trim()
  // Restrict to host arch unless the configured path explicitly provides both macOS slices.
  // Explicit target names (`dmg zip`) prevent electron-builder from expanding `mac.target` back to both arches.
  if (!hasExplicitArch && configuredBunAot && !configuredBunAot.includes('${arch}')) {
    const resolved = resolve(configuredBunAot)
    const hasBothMacSlices =
      existsSync(resolved) &&
      lstatSync(resolved).isDirectory() &&
      existsSync(join(resolved, 'orca-runtime-darwin-x64')) &&
      existsSync(join(resolved, 'orca-runtime-darwin-arm64'))
    if (!hasBothMacSlices && (hostArch === 'x64' || hostArch === 'arm64')) {
      args.push('dmg', 'zip', `--${hostArch}`)
    }
  }
  args.push(...extraArgs)
  return args
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const identity = getLocalBuildIdentity()
  const version = process.env.ORCA_LOCAL_BUILD_VERSION?.trim() || identity.version
  console.log(`[build:mac] local update version ${version}`)
  execFileSync(
    process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
    buildMacLocalElectronBuilderArgs({ extraArgs: process.argv.slice(2) }),
    {
      env: {
        ...process.env,
        ORCA_BUILD_COMMIT: process.env.ORCA_BUILD_COMMIT?.trim() || identity.commit,
        ORCA_LOCAL_BUILD_VERSION: version
      },
      stdio: 'inherit'
    }
  )
}
