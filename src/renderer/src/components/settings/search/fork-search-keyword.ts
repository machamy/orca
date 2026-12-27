import { forkTranslate, type ForkTextKey, type ForkTranslate } from '@/i18n/fork-translate'
import { searchKeywords } from './settings-search-keywords'

export function forkSearchKeyword(
  key: ForkTextKey,
  fallback: string,
  forkT: ForkTranslate = forkTranslate
): string[] {
  return searchKeywords([[key, fallback]], () => forkT(key, fallback))
}
