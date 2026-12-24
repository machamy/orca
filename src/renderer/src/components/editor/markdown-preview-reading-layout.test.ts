import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Fork contract for the GitHub-style reading view (machamy.14). Both regressions were
 * invisible to unit tests of the preview itself: one is CSS, the other a theme read that
 * only goes wrong when the OS theme differs from the app's at mount.
 */
const read = (relative: string): string => readFileSync(join(__dirname, relative), 'utf8')

describe('markdown preview reading layout', () => {
  it('reserves the review-note rail only for blocks with a note or an open composer', () => {
    const css = read('../../assets/markdown-preview-github.css')
    expect(css).toMatch(
      /\.markdown-annotation-block:not\(\.has-review-notes\):not\(\s*:has\(> \.markdown-annotation-controls \.markdown-annotation-composer\)/
    )
    expect(css).toMatch(
      /\.markdown-annotation-list-block:not\(\.has-review-notes\):not\(\s*:has\(> \.markdown-annotation-controls \.markdown-annotation-composer\)/
    )
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) 0;')
  })

  it('styles the preview body with GitHub markdown colors, loaded after the base sheet', () => {
    const source = read('./GithubPreviewMarkdown.tsx')
    const base = source.indexOf("import '@/assets/markdown-preview.css'")
    expect(base).toBeGreaterThanOrEqual(0)
    expect(source.indexOf("import '@/assets/markdown-preview-github.css'")).toBeGreaterThan(base)
    const github = read('../../assets/markdown-preview-github.css')
    // GitHub light canvas/text and dark-default canvas/text.
    for (const color of ['#ffffff', '#1f2328', '#0d1117', '#f0f6fc']) {
      expect(github).toContain(color)
    }
  })

  it('renders task lists, footnotes and alert endings the GitHub way', () => {
    const github = read('../../assets/markdown-preview-github.css')
    expect(github).toContain('appearance: auto;')
    expect(github).toContain('.markdown-preview .markdown-body .footnotes {')
    expect(github).toContain('font-variant-emoji: text;')
    expect(github).toMatch(/> \.markdown-annotation-block:last-child\s*> :first-child/)
  })

  it('follows the resolved app theme instead of a one-shot media query', () => {
    const foundation = read('markdown-preview/surface/use-markdown-preview-source-foundation.ts')
    expect(foundation).toContain('const isDark = useDocumentDarkTheme()')
    expect(foundation).not.toContain("window.matchMedia('(prefers-color-scheme: dark)')")
  })

  it('keeps the react-markdown node object off inline code and links', () => {
    const components = read('markdown-preview/render-tree/use-markdown-preview-components.tsx')
    expect(components).toContain('code: ({ node: _node, className, children, ...props }) =>')
    expect(components).toContain(
      'a: function MarkdownPreviewAnchor({ node: _node, href, children, className, ...props })'
    )
  })

  it('keeps every preview path behind the GitHub plugins, surface and renderer', () => {
    const readsUpstreamLists =
      /import \{[^}]*\bMARKDOWN_RE(?:MARK|HYPE)_[^}]*\} from '[^']*\/markdown-preview-plugins'/
    const readers = readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter(
      (file) =>
        /\.tsx?$/.test(file) && !file.includes('.test.') && readsUpstreamLists.test(read(file))
    )
    expect(readers.map((file) => basename(file)).sort()).toEqual([
      'MarkdownPreviewBody.tsx',
      'markdown-preview-github-plugins.ts'
    ])
    expect(read('markdown-preview/render-tree/MarkdownPreviewBody.tsx')).toContain(
      "from '../../GithubPreviewMarkdown'"
    )
    expect(read('markdown-preview/surface/MarkdownPreview.tsx')).toContain(
      "from '../../MarkdownPreviewGithubSurface'"
    )
  })
})
