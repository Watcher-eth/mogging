import ReactMarkdown from 'react-markdown'
import { useEffect } from 'react'
import type { Element, Root, RootContent } from 'hast'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import { LessonVisual, parseLessonVisual } from './lesson-visual'

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), 'mark'],
}

function element(tagName: string, children: Element['children'], className?: string): Element {
  return { type: 'element', tagName, properties: className ? { className: [className] } : {}, children }
}

function lessonFigures() {
  return (tree: Root) => {
    const blocks: RootContent[] = []
    let figures: Element[] = []
    const flush = () => {
      if (!figures.length) return
      blocks.push(figures.length === 1 ? figures[0] : element('div', figures, 'c-figure-pair'))
      figures = []
    }
    for (const block of tree.children) {
      const content = block.type === 'element' && block.tagName === 'p'
        ? block.children.filter(node => node.type !== 'text' || node.value.trim()) : [block]
      if (content.length && content.every((node): node is Element => node.type === 'element' && node.tagName === 'img' && Boolean(node.properties.src))) {
        for (const image of content) {
          const title = image.properties.title
          const caption = typeof title === 'string' && title.trim() ? [element('figcaption', [{ type: 'text', value: title }])] : []
          figures.push(element('figure', [image, ...caption], 'c-lesson-figure'))
          if (figures.length === 2) flush()
        }
      } else if (block.type !== 'text' || block.value.trim()) {
        flush()
        blocks.push(block)
      }
    }
    flush()
    tree.children = blocks
  }
}

export default function MarkdownContent({ body, onReady }: { body: string; onReady?: () => void }) {
  useEffect(() => {
    onReady?.()
  }, [onReady])
  return (
    <div className="c-document c-reader-document">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, schema], lessonFigures]}
        components={{
          a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
          // Course images are creator supplied; do not proxy arbitrary URLs through Next Image.
          // eslint-disable-next-line @next/next/no-img-element
          img: ({ src, alt, title }) => src ? <img src={src} alt={alt || ''} title={title} loading="lazy" decoding="async" /> : null,
          pre: ({ node, children }) => {
            const code = node?.children[0]
            if (code?.type === 'element' && code.properties.className instanceof Array && code.properties.className.includes('language-lesson-visual')) {
              const source = code.children.map(child => child.type === 'text' ? child.value : '').join('')
              const visual = parseLessonVisual(source)
              if (visual) return <LessonVisual visual={visual} />
            }
            return <pre>{children}</pre>
          },
          table: ({ children }) => <div className="c-table-scroll" role="region" aria-label="Lesson table" tabIndex={0}><table>{children}</table></div>,
        }}
      >{body}</ReactMarkdown>
    </div>
  )
}
