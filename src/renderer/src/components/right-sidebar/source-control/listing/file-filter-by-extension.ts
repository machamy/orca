import {
  filterSourceControlPathEntries as filterByText,
  type SourceControlFileFilterState,
  type SourceControlPathEntry
} from './file-filter'

export { getSourceControlFileFilterState, type SourceControlFileFilterState } from './file-filter'

// A leading dot picks the mode: `.cs` is how people type an extension, and a bare word must keep
// matching folders.
const EXTENSION_TOKEN = /^\*?\.([a-z0-9]+(?:\.[a-z0-9]+)*)$/

/** `.cs .json` / `*.cs, *.md` → `['.cs', '.json']`; anything else → null. */
export function parseSourceControlExtensionFilter(trimmedLowerQuery: string): string[] | null {
  const tokens = trimmedLowerQuery.split(/[\s,]+/).filter(Boolean)
  if (tokens.length === 0) {
    return null
  }
  const suffixes: string[] = []
  for (const token of tokens) {
    const match = EXTENSION_TOKEN.exec(token)
    if (!match) {
      return null
    }
    suffixes.push(`.${match[1]}`)
  }
  return [...new Set(suffixes)]
}

/** Upstream's text filter, except that `.cs` matches path endings, and `.github` or `.env` a dotted name. */
export function filterSourceControlPathEntries<T extends SourceControlPathEntry>(
  entries: T[],
  filter: SourceControlFileFilterState
): T[] {
  const suffixes = parseSourceControlExtensionFilter(filter.normalizedFilter)
  if (!suffixes) {
    return filterByText(entries, filter)
  }
  return entries.filter((entry) => {
    const path = `/${entry.path.toLowerCase()}`
    return suffixes.some(
      (suffix) =>
        path.endsWith(suffix) || path.includes(`/${suffix}/`) || path.includes(`/${suffix}.`)
    )
  })
}
