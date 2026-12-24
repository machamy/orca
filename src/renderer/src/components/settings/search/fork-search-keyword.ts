import { forkTranslate, type ForkTextKey, type ForkTranslate } from '@/i18n/fork-translate'
import { translateSearchKeyword } from './settings-search-keywords'

export function forkSearchKeyword(
  key: ForkTextKey,
  fallback: string,
  forkT: ForkTranslate = forkTranslate
): string[] {
  return translateSearchKeyword(key, fallback, undefined, () => forkT(key, fallback))
}
