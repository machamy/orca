import type { ComponentProps } from 'react'
import { useForkTranslate } from '@/i18n/use-fork-translate'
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
  const forkT = useForkTranslate()
  return (
    <>
      <ImeInput
        {...input}
        placeholder={forkT(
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
