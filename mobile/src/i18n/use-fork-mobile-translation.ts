import { useCallback } from 'react'
import type { TOptions } from 'i18next'
import { useMobileTranslation, useMobileUiLocale } from './use-mobile-translation'

const FORK_KO = {
  'chat.shellCommand.chip': '셸',
  'chat.shellCommand.exitMode': '채팅 폴더에서 실행됩니다. 누르면 !를 지웁니다'
}

type ForkMobileTranslate = (
  key: keyof typeof FORK_KO,
  fallback: string,
  options?: TOptions
) => string

/** useMobileTranslation() for fork text, whose Korean is here instead of upstream's catalogs. */
export function useForkMobileTranslation(): ForkMobileTranslate {
  const translateText = useMobileTranslation()
  const korean = useMobileUiLocale() === 'ko'
  return useCallback<ForkMobileTranslate>(
    (key, fallback, options) => translateText(key, korean ? FORK_KO[key] : fallback, options),
    [translateText, korean]
  )
}
