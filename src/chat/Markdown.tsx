import { memo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

// Untrusted message content must never cause an implicit network request.
const renderers: Components = {
  a({ href, children }) {
    if (!href || !/^https?:\/\//i.test(href)) return <>{children}</>
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    )
  },
  img({ alt }) {
    return <span>{alt}</span>
  },
  table({ children }) {
    return (
      <div className="ro-md-scroll">
        <table>{children}</table>
      </div>
    )
  },
}
const plugins = [remarkGfm]
export const MessageBody = memo(function MessageBody({ text }: { text: string }) {
  return (
    <div className="ro-md">
      <Markdown skipHtml components={renderers} remarkPlugins={plugins}>
        {text}
      </Markdown>
    </div>
  )
})
