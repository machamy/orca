import semver from 'semver'
import { describe, expect, it } from 'vitest'
import { isInternalBuildVersion } from '../../src/main/updater/releases/internal-build-version'
import { compareAppVersions } from '../../src/shared/app-lifecycle/identity/app-version'
import { createForkBuildVersion } from './build-mac-fork.mjs'

const build = {
  upstreamRelease: '1.4.212',
  revision: '15.2',
  internal: false,
  timestamp: 123456,
  commit: 'abc123'
}

describe('createForkBuildVersion', () => {
  it('stacks the fork revision on the upstream release', () => {
    expect(createForkBuildVersion(build)).toBe('1.4.212-machamy.15.2.local.123456.abc123')
  })

  it('names the internal edition, in a form paired devices recognize', () => {
    const version = createForkBuildVersion({ ...build, internal: true })
    expect(version).toBe('1.4.212-machamy.15.2.internal.123456.abc123')
    expect(isInternalBuildVersion(version)).toBe(true)
    expect(isInternalBuildVersion(createForkBuildVersion(build))).toBe(false)
  })

  it('still recognizes an internal build from before the second number', () => {
    expect(isInternalBuildVersion('1.4.316-machamy.38.internal.123456.abc123')).toBe(true)
  })

  it.each([
    { upstreamRelease: 'latest' },
    { upstreamRelease: '1.4.212-rc.1' },
    { revision: '' },
    { revision: '41' },
    { revision: '41.01' },
    { revision: '41.0.1' }
  ])('refuses %o instead of building under another version', (unusable) => {
    expect(() => createForkBuildVersion({ ...build, ...unusable })).toThrow('Unusable')
  })

  // The build time falls in every case, so only the numbers decide.
  it.each([
    ['the last build with one number', '1.4.316', '38', '1.4.324', '41.0'],
    ['one number on the same release', '1.4.324', '40', '1.4.324', '41.0'],
    ['a merge of upstream', '1.4.324', '41.0', '1.4.324', '41.1'],
    ['the tenth merge', '1.4.324', '41.9', '1.4.324', '41.10'],
    ['a fork feature', '1.4.324', '41.1', '1.4.324', '42.0'],
    ['a merge that also brings a new release', '1.4.324', '41.0', '1.4.325', '41.1']
  ])('sorts above %s', (_, oldRelease, oldRevision, release, revision) => {
    const installed = `${oldRelease}-machamy.${oldRevision}.internal.200000.ffffffffffff`
    const offered = createForkBuildVersion({
      ...build,
      upstreamRelease: release,
      revision,
      internal: true
    })
    expect(compareAppVersions(offered, installed)).toBeGreaterThan(0)
    expect(compareAppVersions(installed, offered)).toBeLessThan(0)
    expect(semver.gt(offered, installed)).toBe(true)
  })
})
