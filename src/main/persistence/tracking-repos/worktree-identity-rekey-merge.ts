/**
 * Fork (default-worktree switch): combine a re-key's incoming value with
 * whatever already sits at the destination. Overwriting is what a plain
 * assignment does, and for tab lists that silently destroyed the destination
 * worktree's tabs. Lists merge (by id where the entries have one); for
 * anything else the incoming value wins, the historical behaviour for scalars.
 */
export function mergeReKeyedValue<T>(incoming: T, existing: T | undefined): T {
  if (existing === undefined || incoming === existing) {
    return incoming
  }
  if (!Array.isArray(incoming) || !Array.isArray(existing)) {
    return incoming
  }
  const incomingEntries: readonly unknown[] = incoming
  const merged: unknown[] = [...existing]
  const seen = new Set(merged.map(mergeKey))
  for (const entry of incomingEntries) {
    const key = mergeKey(entry)
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    merged.push(entry)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: both inputs are T and arrays, so their concatenated entries form an array of T's own element type.
  return merged as T
}

function mergeKey(entry: unknown): unknown {
  return entry && typeof entry === 'object' && 'id' in entry ? String(entry.id) : entry
}
