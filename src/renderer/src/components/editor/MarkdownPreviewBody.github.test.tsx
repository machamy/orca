import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MarkdownPreviewGithubHtmlContext } from './GithubPreviewMarkdown'
import { MarkdownPreviewBody } from './markdown-preview/render-tree/MarkdownPreviewBody'
import { parseMarkdownPreviewDocument } from './markdown-preview/document-worker/markdown-preview-document-tree'

// Fork contract: the preview renders a .md file the way GitHub's file view does.
const render = (content: string): string =>
  renderToStaticMarkup(<MarkdownPreviewBody content={content} components={{}} />)
const GITHUB_HTML = { htmlMode: 'github', offer: null } as const

describe('MarkdownPreviewBody GitHub parity', () => {
  it('joins soft line breaks like a GitHub file view, not a comment', () => {
    const html = render('first line\nsecond line\n')
    expect(html).toBe('<p>first line\nsecond line</p>')
    expect(html).not.toContain('<br')
  })

  it('keeps an explicit hard break', () => {
    expect(render('first line  \nsecond line\n')).toContain('<br/>')
  })

  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])(
    'renders [!%s] as an alert',
    (marker) => {
      const type = marker.toLowerCase()
      const html = render(`> [!${marker}]\n> Body text\n`)
      expect(html).toContain(`class="markdown-alert markdown-alert-${type}"`)
      // The PDF export finds alerts by this mark.
      expect(html).toContain(`data-callout="${type}"`)
      expect(html).toContain('<p class="markdown-alert-title">')
      expect(html).toContain('Body text')
      expect(html).not.toContain(`[!${marker}]`)
      expect(html).not.toContain('<blockquote')
    }
  )

  it('is case-insensitive like GitHub and keeps the body paragraphs', () => {
    const html = render('> [!note]\n> one\n>\n> two\n')
    expect(html).toContain('markdown-alert-note')
    expect(html).toContain('<p>one</p>')
    expect(html).toContain('<p>two</p>')
  })

  it.each([
    ['default', '<picture><source srcset="{}"><img src="a.png"></picture>'],
    ['github', '<img src="a.png" srcset="{}">'],
    ['github', '<video src="{}" poster="{}"></video>'],
    ['github', '<audio src="{}"></audio>'],
    ['github', '<video><source src="{}"></video>']
  ] as const)('loads only web addresses outside <img src> (%s: %s)', (htmlMode, template) => {
    const withAddress = (address: string): string =>
      renderToStaticMarkup(
        <MarkdownPreviewGithubHtmlContext value={{ htmlMode, offer: null }}>
          <MarkdownPreviewBody content={template.replaceAll('{}', address)} components={{}} />
        </MarkdownPreviewGithubHtmlContext>
      )

    expect(withAddress('https://h.example/w_1,h_2/kept.png')).toContain('w_1,h_2/kept.png')
    for (const local of [
      'file:///etc/secret.png',
      '//host/share/secret.png',
      '\\\\host\\share\\secret.png',
      'secret.png'
    ]) {
      expect(withAddress(local)).not.toContain('secret')
    }
  })

  it('drops an image list in which one address is not on the web', () => {
    const picture = (srcset: string): string =>
      render(`<picture><source srcset="${srcset}"><img src="a.png"></picture>`)

    expect(picture('https://h.example/1.png 1x, https://h.example/2.png 2x')).toContain('2.png 2x')
    expect(picture('https://h.example/1.png 1x, file:///etc/2.png 2x')).not.toContain('2.png')
    expect(picture('https://h.example/1.png 1x,file:///etc/2.png 2x')).not.toContain('2.png')
    expect(picture('\u00a0https://../../etc/2.png')).not.toContain('2.png')
  })

  it('leaves a marker with trailing text on its line as a plain quote', () => {
    const html = render('> [!NOTE] not an alert\n')
    expect(html).toContain('<blockquote>')
    expect(html).not.toContain('markdown-alert')
  })

  it('leaves unknown markers and ordinary quotes alone', () => {
    expect(render('> [!FOO]\n> body\n')).toContain('<blockquote>')
    expect(render('> just a quote\n')).toContain('<blockquote>')
  })

  // Upstream renders large documents through a worker engine with its own pipeline entry;
  // it must share the fork's rules or a long doc would stop reading like GitHub.
  it('applies the same rules on the large-preview engine path', () => {
    const { tree } = parseMarkdownPreviewDocument('first line\nsecond line\n\n> [!NOTE]\n> Body\n')
    const serialized = JSON.stringify(tree)
    expect(serialized).toContain('markdown-alert-note')
    expect(serialized).toContain('markdown-alert-title')
    expect(serialized).not.toContain('"tagName":"br"')
    expect(serialized).not.toContain('[!NOTE]')
  })

  it('offers the GitHub-flavored HTML schema as an opt-in body mode', () => {
    const markdown = '<center>middle</center>\n'
    expect(render(markdown)).not.toContain('<center>')
    expect(
      renderToStaticMarkup(
        <MarkdownPreviewGithubHtmlContext value={GITHUB_HTML}>
          <MarkdownPreviewBody content={markdown} components={{}} />
        </MarkdownPreviewGithubHtmlContext>
      )
    ).toContain('<center>middle</center>')
  })
})
