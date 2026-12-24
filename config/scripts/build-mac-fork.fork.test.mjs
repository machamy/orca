import { describe, expect, it } from 'vitest'
import { isInternalBuildVersion } from '../../src/main/updater/releases/internal-build-version'
import { createForkBuildVersion } from './build-mac-fork.mjs'

const build = {
  upstreamRelease: '1.4.212',
  revision: '15',
  internal: false,
  timestamp: 123456,
  commit: 'abc123'
}

describe('createForkBuildVersion', () => {
  it('stacks the fork revision on the upstream release', () => {
    expect(createForkBuildVersion(build)).toBe('1.4.212-machamy.15.local.123456.abc123')
  })

  it('names the internal edition, in a form paired devices recognize', () => {
    const version = createForkBuildVersion({ ...build, internal: true })
    expect(version).toBe('1.4.212-machamy.15.internal.123456.abc123')
    expect(isInternalBuildVersion(version)).toBe(true)
    expect(isInternalBuildVersion(createForkBuildVersion(build))).toBe(false)
  })

  it.each([{ upstreamRelease: 'latest' }, { upstreamRelease: '1.4.212-rc.1' }, { revision: '' }])(
    'refuses %o instead of building under another version',
    (unusable) => {
      expect(() => createForkBuildVersion({ ...build, ...unusable })).toThrow('Unusable')
    }
  )
})
