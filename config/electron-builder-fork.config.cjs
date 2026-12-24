const { join, resolve } = require('node:path')
const bootChecks = require('./scripts/desktop-distribution/runtime-verification/verify-packaged-daemon-entry.cjs')
const { localGitExcludePackagingPatterns } = require('./scripts/local-git-exclude-packaging.cjs')
const { signLocalMacApp } = require('./scripts/sign-local-mac-app.cjs')

const { verifyPackagedDaemonEntryBoots, verifyPackagedMacTerminalHostBoots } = bootChecks

// Loading native modules the packer just wrote can block past the check's timeout; it clears within seconds.
bootChecks.verifyPackagedDaemonEntryBoots = (...args) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return verifyPackagedDaemonEntryBoots(...args)
    } catch (error) {
      if (attempt === 3 || !/ETIMEDOUT/.test(error.message)) {
        throw error
      }
      console.log('[electron-builder-fork] the daemon entry check timed out; retrying')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5_000)
    }
  }
}

// Under Rosetta an x64 terminal host takes about 30 s to start, past the check's deadline.
bootChecks.verifyPackagedMacTerminalHostBoots = async (appPath, options) => {
  if (options.required || options.arch === process.arch) {
    await verifyPackagedMacTerminalHostBoots(appPath, options)
  } else {
    console.log(`[electron-builder-fork] skipped the ${options.arch} terminal host boot check`)
  }
}

// Loaded after the two replacements: it binds the checks as it loads.
const release = require('./electron-builder.config.cjs')

/** Local mac builds: upstream's package without this machine's working files, signed so macOS keeps its permissions. */
module.exports = {
  ...release,
  files: [
    ...release.files,
    // Agents write these at the repo root, even during a build. A file that changes size between the x64
    // and arm64 packs shifts every later app.asar offset, and the arm64 app dies at launch without a log.
    '!{mockups,briefs,test-results,projects,workspaces}{,/**/*}',
    '!FORK_CHANGELOG*.md',
    // A development run leaves these, with this machine's paths in them.
    '!out/{bin,dev-instance.json}{,/**/*}',
    ...localGitExcludePackagingPatterns(resolve(__dirname, '..'))
  ],
  mac: {
    ...release.mac,
    hardenedRuntime: process.env.ORCA_LOCAL_HARDENED === '1',
    // A self-signed seal gains nothing from Apple's timestamp server, whose outages failed whole builds.
    timestamp: 'none'
  },
  afterPack: async (context) => {
    await release.afterPack(context)
    if (context.electronPlatformName === 'darwin') {
      signLocalMacApp(join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`))
    }
  }
}
