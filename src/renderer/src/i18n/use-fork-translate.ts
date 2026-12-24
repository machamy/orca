import { useCallback } from 'react'
import { forkTranslate, type ForkTranslate } from './fork-translate'
import { useTranslate } from './use-translate'

/** forkTranslate() whose identity changes with the language, so render output tracks it. */
export function useForkTranslate(): ForkTranslate {
  const t = useTranslate()
  return useCallback<ForkTranslate>(
    (key, fallback, options) => forkTranslate(key, fallback, options, t),
    [t]
  )
}
