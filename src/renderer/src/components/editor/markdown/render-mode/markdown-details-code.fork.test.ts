// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { encodeRawMarkdownHtmlForRichEditor } from '../../rich-markdown/raw-source/raw-markdown-html'
import { createRichMarkdownExtensions } from '../../rich-markdown/schema/rich-markdown-extensions'
import { createRichMarkdownEditorCodec } from '../../rich-markdown/document/rich-markdown-source-transport'

function roundTrip(markdown: string): string {
  const codec = createRichMarkdownEditorCodec()
  const editor = new Editor({
    element: null,
    extensions: createRichMarkdownExtensions({ codec }),
    content: encodeRawMarkdownHtmlForRichEditor(markdown, codec),
    contentType: 'markdown'
  })
  try {
    editor.state.doc.check()
    return editor.getMarkdown().trimEnd()
  } finally {
    editor.destroy()
  }
}

const toggle = (body: string): string =>
  `<details>\n<summary>정답 보기</summary>\n\n${body}\n\n</details>`

describe('toggle bodies whose code holds HTML tags', () => {
  it.each([
    ['a closing tag in inline code', 'Inline `</details>` stays code.\n\nAnother paragraph.'],
    ['a closing tag in a double-backtick span', 'Inline `` `</details>` `` stays code.'],
    ['paragraph and break tags in a fence', '```\n<p>hello</p>\n<br>\n```'],
    ['paragraph and break tags in inline code', 'Use `<br>` between `<p>` blocks.'],
    ['a list and a fence', '- first\n- second\n\n```ts\nconst answer = 1\n```']
  ])('saves %s unchanged', (_name, body) => {
    expect(roundTrip(toggle(body))).toBe(toggle(body))
  })
})
