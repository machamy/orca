import type { TOptions } from 'i18next'
import forkKo from './fork-ko.json'
import { getIntlLocale, translate } from './i18n'
import type { Translate } from './use-translate'

/** A fork string; fork-ko.json has to name it, so one without Korean fails the type check. */
export type ForkTextKey = keyof typeof forkKo

export type ForkTranslate = (key: ForkTextKey, fallback: string, options?: TOptions) => string

/** translate() for fork text, whose Korean is in fork-ko.json instead of upstream's catalogs. */
export function forkTranslate(
  key: ForkTextKey,
  fallback: string,
  options?: TOptions,
  translateText: Translate = translate
): string {
  const text = getIntlLocale() === 'ko' ? forkKo[key] || fallback : fallback
  return translateText(key, text, options)
}
