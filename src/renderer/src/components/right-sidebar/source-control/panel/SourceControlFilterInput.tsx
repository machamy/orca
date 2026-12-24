import type { ComponentProps } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { ImeInput } from '@/lib/text-input/ime/ime-text-field'
import { SourceControlFilterPreset } from './SourceControlFilterPreset'

type SourceControlFilterInputProps = ComponentProps<typeof ImeInput> & {
  value: string
  onFilterQueryChange: (query: string) => void
}

/** Upstream's filter field with the extension hint, followed by the review preset chip. */
export function SourceControlFilterInput({
  onFilterQueryChange,
  ...input
}: SourceControlFilterInputProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <ImeInput
        {...input}
        placeholder={t(
          'auto.components.right.sidebar.SourceControl.fork.filterPlaceholder',
          'Filter files… (.cs .json for extensions)'
        )}
      />
      <SourceControlFilterPreset
        filterQuery={input.value}
        onFilterQueryChange={onFilterQueryChange}
      />
    </>
  )
}
