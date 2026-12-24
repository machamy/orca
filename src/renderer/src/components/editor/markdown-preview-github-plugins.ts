import type { Options as ReactMarkdownOptions } from 'react-markdown'
import rehypeSanitize, { type Options as SanitizeSchema } from 'rehype-sanitize'
import { remarkGitHubCallouts } from '../../../../shared/markdown/remark-github-callouts'
import { remarkLineBreaks } from '../../../../shared/markdown/remark-line-breaks'
import { remarkGithubAlerts } from './markdown-github-alerts'
import {
  MARKDOWN_REHYPE_EXPANSION_PLUGINS,
  MARKDOWN_REHYPE_NORMALIZATION_PLUGINS as UPSTREAM_REHYPE_NORMALIZATION_PLUGINS,
  MARKDOWN_REMARK_PLUGINS as UPSTREAM_REMARK_PLUGINS
} from './markdown-preview/render-tree/markdown-preview-plugins'

export type MarkdownPreviewHtmlMode = 'default' | 'github'

type PluginList = NonNullable<ReactMarkdownOptions['remarkPlugins']>
type AttributeRule = NonNullable<SanitizeSchema['attributes']>[string][number]

// The sanitizer reads only a tag's first `className` rule, so every allowed class goes into one.
function allowClass(allowed: string | RegExp, rules: AttributeRule[] = []): AttributeRule[] {
  const classes = rules.flatMap((rule) =>
    typeof rule !== 'string' && rule[0] === 'className' ? rule.slice(1) : []
  )
  const otherRules = rules.filter((rule) => typeof rule === 'string' || rule[0] !== 'className')
  return [['className', ...classes, allowed], ...otherRules]
}

function withAlertMarkup(schema: SanitizeSchema): SanitizeSchema {
  return {
    ...schema,
    attributes: {
      ...schema.attributes,
      div: allowClass(
        /^markdown-alert(?:-(?:note|tip|important|warning|caution))?$/,
        schema.attributes?.div
      ),
      p: allowClass('markdown-alert-title', schema.attributes?.p)
    }
  }
}

/** Mirrors GitHub's own sanitizer; scripts, styles and event handlers stay dropped. */
function withGithubHtml(schema: SanitizeSchema): SanitizeSchema {
  return {
    ...schema,
    // The library's protocol list has no `poster`, so a `javascript:` one would pass.
    protocols: { ...schema.protocols, poster: ['http', 'https', 'file'] },
    tagNames: [
      ...(schema.tagNames ?? []),
      'video',
      'source',
      'picture',
      'audio',
      'center',
      'font',
      'u',
      'mark',
      'figure',
      'figcaption',
      'abbr',
      'dl',
      'dt',
      'dd'
    ],
    attributes: {
      ...schema.attributes,
      video: ['src', 'poster', 'controls', 'muted', 'loop', 'playsInline', 'width', 'height'],
      audio: ['src', 'controls', 'muted', 'loop'],
      source: ['src', 'type', 'srcSet', 'media'],
      img: [...(schema.attributes?.img ?? []), 'srcSet', 'loading'],
      font: ['color', 'face', 'size'],
      abbr: ['title']
    }
  }
}

const SCHEMA_BY_HTML_MODE: Record<
  MarkdownPreviewHtmlMode,
  (schema: SanitizeSchema) => SanitizeSchema
> = {
  default: withAlertMarkup,
  github: (schema) => withGithubHtml(withAlertMarkup(schema))
}

/** Reads like a GitHub file view: soft line breaks join, and alerts use GitHub's own markup. */
export function githubRemarkPlugins(plugins: PluginList | null | undefined): PluginList {
  return [
    ...(plugins ?? []).filter(
      (plugin) => plugin !== remarkGitHubCallouts && plugin !== remarkLineBreaks
    ),
    remarkGithubAlerts
  ]
}

export function githubRehypePlugins(
  plugins: PluginList | null | undefined,
  htmlMode: MarkdownPreviewHtmlMode = 'default'
): PluginList {
  return (plugins ?? []).map((plugin): PluginList[number] =>
    Array.isArray(plugin) && plugin[0] === rehypeSanitize
      ? [rehypeSanitize, SCHEMA_BY_HTML_MODE[htmlMode](plugin[1])]
      : plugin
  )
}

export const MARKDOWN_REMARK_PLUGINS = githubRemarkPlugins(UPSTREAM_REMARK_PLUGINS)
export const MARKDOWN_REHYPE_NORMALIZATION_PLUGINS = githubRehypePlugins(
  UPSTREAM_REHYPE_NORMALIZATION_PLUGINS
)
export { MARKDOWN_REHYPE_EXPANSION_PLUGINS }
