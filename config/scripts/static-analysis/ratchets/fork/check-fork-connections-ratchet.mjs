import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { collectModuleSpecifiers } from '../../module-requests/static-module-specifiers.mjs'
import { isTestOnlySourcePath } from '../../process-boundaries/test-only-source-path.mjs'
import {
  listTrackedFiles,
  readTrackedSources,
  readTrackedSourcesMatching
} from '../../ratchet-baseline/ratchet-baseline.mjs'
import { listForkFiles, readUpstreamCommit } from './fork-upstream-base.mjs'

// An upstream merge can drop the one line that calls a fork file. Types, lint and the file's own
// tests still pass then, so this check walks from upstream's code to every fork file and export.

const SCRIPT = /\.(?:[cm]?ts|tsx|[cm]?js)$/
const MODULE_EXTENSION = /\.(?:d\.ts|[cm]?ts|tsx|[cm]?js)$/
const SCANNED = ['src', 'mobile', 'config', 'electron.vite.config.ts', 'package.json']
const EXPORTED =
  /^export (?:default )?(?:abstract )?(?:async )?(?:function\*?|const|let|class|enum) ([A-Za-z_$][\w$]*)/gm
// Build scripts name their config by its path from the repo root.
const QUOTED_PATH = /'((?:config|src|mobile)\/[^'\n]+)'/g
const MOCKED = /\bvi\.(?:doMock|mock|importActual)(?:<[^(]*>)?\(\s*['"]([^'"]+)['"]/g
// `pnpm check:ratchets` finds these by name.
const FOUND_BY_NAME = /\/check-[^/]+-ratchets?\.mjs$/
const TEST_HELPER = /ForTests?$/
// Test runners and `pnpm fixtures:shot` find these by name.
const TEST_OR_FIXTURE = /\.(?:test|spec)\.[cm]?[jt]sx?$|\.fixture\.tsx$/
const TEST_LIST = 'config/fork-contract-tests.mjs'
const FORK_TEXTS = {
  'src/renderer/src/i18n/fork-ko.json': 'src/renderer/src/i18n/locales/en.json',
  'mobile/src/i18n/use-fork-mobile-translation.ts': 'mobile/src/i18n/locales/en.json'
}
const TEXT_KEY = /^\s*["']([\w-]+(?:\.[\w-]+)+)["']:/gm

function isProductScript(file) {
  return SCRIPT.test(file) && !file.endsWith('.d.ts') && !isTestOnlySourcePath(file)
}

/** The path a module name points at, without its extension; null for a package. */
export function modulePath(fromFile, specifier) {
  const target = /^(?:@|@renderer|#shared)\//.test(specifier)
    ? `src/${specifier.startsWith('#') ? 'shared' : 'renderer/src'}/${specifier.slice(specifier.indexOf('/') + 1)}`
    : specifier.startsWith('.')
      ? path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier))
      : null
  return target?.replace(/\?.*$/, '').replace(MODULE_EXTENSION, '') ?? null
}

function readImports(sources, forkModules) {
  const importers = new Map()
  for (const [file, text] of sources) {
    if (!SCRIPT.test(file)) {
      continue
    }
    const targets = [
      ...collectModuleSpecifiers(file, text).map((specifier) => modulePath(file, specifier)),
      ...[...text.matchAll(QUOTED_PATH)].map(([, quoted]) => quoted.replace(MODULE_EXTENSION, ''))
    ]
    for (const target of targets) {
      const imported = forkModules.get(target) ?? forkModules.get(`${target}/index`)
      if (imported && imported !== file) {
        importers.set(imported, [...(importers.get(imported) ?? []), file])
      }
    }
  }
  return importers
}

function findUnreached(forkScripts, importers, sources) {
  const own = new Set(forkScripts)
  const manifest = sources.get('package.json') ?? ''
  const reached = new Set(
    forkScripts.filter(
      (file) =>
        FOUND_BY_NAME.test(file) ||
        manifest.includes(file) ||
        importers.get(file)?.some((importer) => !own.has(importer))
    )
  )
  for (let size = -1; size !== reached.size;) {
    size = reached.size
    for (const file of forkScripts) {
      if (importers.get(file)?.some((importer) => reached.has(importer))) {
        reached.add(file)
      }
    }
  }
  return forkScripts.filter((file) => !reached.has(file))
}

function findUnusedExports(forkScripts, importers, sources) {
  const unused = []
  for (const file of forkScripts) {
    const text = sources.get(file) ?? ''
    for (const [, name] of text.matchAll(EXPORTED)) {
      const mentions = new RegExp(`(?<![\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`, 'g')
      const usedHere = TEST_HELPER.test(name) || (text.match(mentions)?.length ?? 0) > 1
      if (
        !usedHere &&
        !importers.get(file)?.some((importer) => mentions.test(sources.get(importer)))
      ) {
        unused.push(`${file}: nothing calls ${name}`)
      }
    }
  }
  return unused
}

function findMissingMocks(root, forkFiles) {
  const tests = new Set(forkFiles.filter((file) => /\.test\.tsx?$/.test(file)))
  const modules = new Set(
    listTrackedFiles(root, ['src', 'mobile', 'config']).map((file) =>
      file.replace(MODULE_EXTENSION, '')
    )
  )
  const missing = []
  for (const [file, text] of readTrackedSources(root, [...tests])) {
    for (const [, specifier] of text.matchAll(MOCKED)) {
      const target = modulePath(file, specifier)
      if (target && !modules.has(target) && !modules.has(`${target}/index`)) {
        missing.push(`${file}: replaces ${specifier}, which does not exist`)
      }
    }
  }
  return missing
}

/** A helper stays behind when upstream or the fork deletes the last test that used it. */
function findUnusedTestHelpers(root, forkFiles) {
  const helpers = forkFiles
    .filter((file) => SCRIPT.test(file) && isTestOnlySourcePath(file))
    .filter((file) => !TEST_OR_FIXTURE.test(file))
    .map((file) => ({ file, name: path.posix.basename(file).replace(MODULE_EXTENSION, '') }))
  const sources = readTrackedSourcesMatching(
    root,
    [...SCANNED, 'tests'],
    helpers.map(({ name }) => name),
    (file) => SCRIPT.test(file)
  )
  return helpers
    .filter(({ file, name }) =>
      [...sources].every(([other, text]) => other === file || !text.includes(name))
    )
    .map(({ file }) => `${file}: no test uses this helper`)
}

/** `pnpm test:fork` runs only the tests this list names. */
function findUnlistedTests(root, forkFiles) {
  const listed = readTrackedSources(root, [TEST_LIST]).get(TEST_LIST)
  return listed === undefined
    ? []
    : forkFiles
        .filter((file) => /^(?:src|config)\/.*\.test\.[cm]?[jt]sx?$/.test(file))
        .filter((file) => !listed.includes(`'${file}'`))
        .map((file) => `${file}: missing from ${TEST_LIST}`)
}

function textKeys(node, prefix = '') {
  return Object.entries(node).flatMap(([name, value]) =>
    typeof value === 'string' ? [`${prefix}${name}`] : textKeys(value, `${prefix}${name}.`)
  )
}

/** Upstream's catalog wins over fork text, so a key both use would show upstream's words. */
function findTakenTextKeys(root) {
  return Object.entries(FORK_TEXTS).flatMap(([forkFile, catalog]) => {
    const sources = readTrackedSources(root, [forkFile, catalog])
    const taken = new Set(textKeys(JSON.parse(sources.get(catalog) ?? '{}')))
    return [...(sources.get(forkFile) ?? '').matchAll(TEXT_KEY)]
      .filter(([, key]) => taken.has(key))
      .map(([, key]) => `${forkFile}: upstream now has its own text at ${key}`)
  })
}

export function findBrokenForkConnections(root) {
  const forkFiles = listForkFiles(root, readUpstreamCommit(root))
  const forkScripts = forkFiles.filter(
    (file) => /^(?:src|mobile|config)\//.test(file) && isProductScript(file)
  )
  const forkModules = new Map(forkScripts.map((file) => [file.replace(MODULE_EXTENSION, ''), file]))
  const names = forkScripts.map((file) => path.posix.parse(file.replace(MODULE_EXTENSION, '')))
  const sources = readTrackedSourcesMatching(
    root,
    SCANNED,
    names.map(({ name, dir }) => (name === 'index' ? path.posix.basename(dir) : name)),
    (file) => file === 'package.json' || isProductScript(file)
  )
  for (const [file, text] of readTrackedSources(root, forkScripts)) {
    sources.set(file, text)
  }
  const importers = readImports(sources, forkModules)
  const unreached = findUnreached(forkScripts, importers, sources)
  return [
    ...unreached.map((file) => `${file}: upstream's code no longer reaches this file`),
    ...findUnusedExports(
      forkScripts.filter((file) => !unreached.includes(file)),
      importers,
      sources
    ),
    ...findMissingMocks(root, forkFiles),
    ...findUnusedTestHelpers(root, forkFiles),
    ...findUnlistedTests(root, forkFiles),
    ...findTakenTextKeys(root)
  ]
}

export function main(root = process.cwd()) {
  const broken = findBrokenForkConnections(root)
  for (const line of broken) {
    console.error(line)
  }
  if (broken.length > 0) {
    console.error('Connect it again, or delete it with its tests. A fork test goes in the list.')
    console.error('A fork text whose key upstream took needs another key.')
    return 1
  }
  console.log('fork-connections OK — every fork file and export is used.')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
