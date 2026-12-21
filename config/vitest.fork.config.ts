import { matchesGlob } from 'node:path'
import { defineConfig } from 'vitest/config'
import baseConfig from './vitest.config'
import { FORK_CONTRACT_TESTS } from './fork-contract-tests.mjs'

/**
 * The fork-contract gate: runs exactly the files in `fork-contract-tests.mjs`.
 * Fast enough to run after every upstream merge BEFORE the full suite — a red
 * here means a fork feature (or upstream behavior the fork re-touched) broke.
 *
 * Built by spreading the base config rather than mergeConfig: mergeConfig
 * CONCATENATES `include` arrays, which silently turns this gate back into the
 * full suite.
 *
 * Why the projects override: the base config runs per-runtime projects that each
 * carry their own `include`, so a top-level include alone still ran every suite.
 */
export default defineConfig(async (env) => {
  // The base config is a function of the run, so it is evaluated before its projects are read.
  const base = typeof baseConfig === 'function' ? await baseConfig(env) : baseConfig
  const nodeProjects = (base.test?.projects ?? []).flatMap((project) =>
    typeof project === 'object' &&
    project !== null &&
    'test' in project &&
    project.test?.name === 'node'
      ? [
          {
            ...project,
            test: {
              ...project.test,
              include: FORK_CONTRACT_TESTS,
              // Why: the base node project excludes every file it hands to the shared-worker
              // project; keeping that exclude silently drops most of the contract.
              // Shared-worker patterns are brace globs, so match them against each contract file.
              exclude: (project.test.exclude ?? []).filter(
                (pattern: string) => !FORK_CONTRACT_TESTS.some((file) => matchesGlob(file, pattern))
              )
            }
          }
        ]
      : []
  )
  return {
    ...base,
    test: {
      ...base.test,
      include: FORK_CONTRACT_TESTS,
      projects: nodeProjects
    }
  }
})
