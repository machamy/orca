import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  buildMacLocalElectronBuilderArgs,
  createLocalBuildVersion,
  getLocalBuildIdentity
} from './desktop-distribution/macos/build-mac-local.mjs'

const UPSTREAM_CONFIG = 'config/electron-builder.config.cjs'
const FORK_CONFIG = 'config/electron-builder-fork.config.cjs'

// Always two numbers: without the second, `41` followed by `internal` would sort above `41.1`.
const FORK_REVISION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/

/** Upstream's local version naming the fork: `1.4.324-machamy.41.0.local.<timestamp>.<commit>`. */
export function createForkBuildVersion({ upstreamRelease, revision, internal, timestamp, commit }) {
  if (!/^\d+\.\d+\.\d+$/.test(upstreamRelease) || !FORK_REVISION.test(revision)) {
    throw new Error(`Unusable fork version: release "${upstreamRelease}", revision "${revision}"`)
  }
  // Internal builds say so in the version shown in Settings and About.
  const edition = internal ? 'internal' : 'local'
  return createLocalBuildVersion(upstreamRelease, timestamp, commit).replace(
    '-local.',
    `-machamy.${revision}.${edition}.`
  )
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const { commit } = getLocalBuildIdentity()
  const version =
    process.env.ORCA_LOCAL_BUILD_VERSION?.trim() ||
    createForkBuildVersion({
      upstreamRelease: readFileSync('FORK_UPSTREAM_RELEASE', 'utf8').trim(),
      revision: readFileSync('FORK_VERSION', 'utf8').trim(),
      internal: Boolean(process.env.ORCA_INTERNAL_UPDATE_FEED_URL),
      timestamp: Date.now(),
      commit
    })
  const args = buildMacLocalElectronBuilderArgs({ extraArgs: process.argv.slice(2) })
  const configIndex = args.indexOf(UPSTREAM_CONFIG)
  if (configIndex === -1) {
    throw new Error(`Upstream's mac build no longer names ${UPSTREAM_CONFIG}`)
  }
  args[configIndex] = FORK_CONFIG
  console.log(`[build:mac] fork version ${version}`)
  execFileSync('pnpm', args, {
    env: {
      ...process.env,
      ORCA_BUILD_COMMIT: process.env.ORCA_BUILD_COMMIT?.trim() || commit,
      ORCA_LOCAL_BUILD_VERSION: version
    },
    stdio: 'inherit'
  })
}
