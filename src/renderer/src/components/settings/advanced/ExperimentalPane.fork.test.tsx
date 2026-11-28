// @vitest-environment happy-dom

import { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { ExperimentalPane } from './ExperimentalPane'
import {
  getExperimentalPaneSearchEntries,
  type OptInOnlyExperimentVisibility
} from './experimental-search'

vi.mock('../../../store', () => ({
  useAppStore: (selector: (state: { settingsSearchQuery: string }) => unknown) =>
    selector({ settingsSearchQuery: '' })
}))

vi.mock('../virtual-machines/recipes/EphemeralVmsPane', () => ({
  EphemeralVmsPane: () => <div data-testid="ephemeral-vms-pane">Cloud VM pane</div>
}))

vi.mock('../../ui/select', async () => {
  const React = await import('react')

  const SelectContext = React.createContext<{
    onValueChange?: (value: string) => void
  }>({})

  return {
    Select: ({
      value,
      onValueChange,
      children
    }: {
      value: string
      onValueChange: (value: string) => void
      children: React.ReactNode
    }) => {
      const contextValue = React.useMemo(() => ({ onValueChange }), [onValueChange])
      return (
        <SelectContext.Provider value={contextValue}>
          <div data-slot="native-chat-default-view-select" data-value={value}>
            {children}
          </div>
        </SelectContext.Provider>
      )
    },
    SelectTrigger: ({ children, ...props }: React.ComponentProps<'button'> & { size?: string }) => (
      <button type="button" data-slot="select-trigger" {...props}>
        {children}
      </button>
    ),
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => (
      <div data-slot="select-content">{children}</div>
    ),
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => {
      const { onValueChange } = React.useContext(SelectContext)
      return (
        <button
          type="button"
          data-slot="select-item"
          data-value={value}
          onClick={() => onValueChange?.(value)}
        >
          {children}
        </button>
      )
    }
  }
})

afterEach(() => {
  document.body.innerHTML = ''
})

const OPT_IN_ROWS: OptInOnlyExperimentVisibility = {
  agentDashboard: false,
  terminalAttention: false
}

async function renderExperimentalPane(args: {
  updateSettings: (settings: Partial<GlobalSettings>) => void
  settings?: GlobalSettings
}): Promise<{ root: Root; container: HTMLDivElement }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(
      <ExperimentalPane
        settings={args.settings ?? getDefaultSettings('/tmp')}
        updateSettings={args.updateSettings}
        optInOnlyExperimentRows={OPT_IN_ROWS}
      />
    )
  })
  return { root, container }
}

describe('ExperimentalPane browser markdown handoff (fork)', () => {
  it('renders the browser markdown handoff as an on-by-default searchable switch', () => {
    const settings = getDefaultSettings('/tmp')
    const markup = renderToStaticMarkup(
      <ExperimentalPane
        settings={settings}
        updateSettings={vi.fn()}
        optInOnlyExperimentRows={OPT_IN_ROWS}
      />
    )

    expect(settings.browserMarkdownEditorHandoff).toBe(true)
    expect(markup).toContain('Browser markdown handoff')
    expect(markup).toContain('Notebooks (.ipynb) always open in the editor')
    expect(getExperimentalPaneSearchEntries(OPT_IN_ROWS).map((entry) => entry.title)).toContain(
      'Browser markdown handoff'
    )
  })

  it('disables the browser markdown handoff through its switch', async () => {
    const updateSettings = vi.fn()
    const { root, container } = await renderExperimentalPane({ updateSettings })
    const switchButton = container.querySelector<HTMLButtonElement>(
      '#experimental-browser-markdown-handoff button[role="switch"]'
    )
    if (!switchButton) {
      throw new Error('Browser markdown handoff switch was not rendered')
    }
    expect(switchButton.getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      switchButton.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(updateSettings).toHaveBeenCalledWith({ browserMarkdownEditorHandoff: false })
    root.unmount()
  })

  it('treats a pre-feature profile without the handoff key as enabled', async () => {
    const settings = { ...getDefaultSettings('/tmp') }
    delete settings.browserMarkdownEditorHandoff
    const updateSettings = vi.fn()
    const { root, container } = await renderExperimentalPane({ updateSettings, settings })
    const switchButton = container.querySelector<HTMLButtonElement>(
      '#experimental-browser-markdown-handoff button[role="switch"]'
    )

    expect(switchButton?.getAttribute('aria-checked')).toBe('true')
    root.unmount()
  })
})
