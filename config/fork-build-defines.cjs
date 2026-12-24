const { darkBuildDefines } = require('./dark-build-switches.cjs')

/** Upstream's build constants, plus the folder an internal build updates from; null in every other build. */
exports.darkBuildDefines = (env = process.env) => ({
  ...darkBuildDefines(env),
  ORCA_INTERNAL_UPDATE_FEED_URL: JSON.stringify(env.ORCA_INTERNAL_UPDATE_FEED_URL || null)
})
