import React from 'react'

// Renders the small Markdown subset that MarkdownEditor's toolbar produces:
// headings, **bold**, *italic*, `code`, [links](url), bullet and numbered lists,
// images (![alt](url =WxH)) and | tables |. Everything is built as React
// elements, never as HTML strings, so user content cannot inject markup.

type Block =
    | { kind: 'heading'; level: 1 | 2 | 3; text: string }
    | { kind: 'list'; ordered: boolean; items: string[] }
    | { kind: 'table'; rows: string[][] }
    | { kind: 'image'; alt: string; src: string; width?: string; height?: string }
    | { kind: 'paragraph'; lines: string[] }

const IMAGE = /^!\[(.*?)\]\((.*?)(?:\s+=(\d+(?:px|%|vh|vw|)|auto)(?:x(\d+(?:px|%|vh|vw|)|auto))?)?\)$/
const BULLET = /^\s*[-*]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

// Links and images may only point to this site or to http(s) addresses.
function safeHref(url: string, allowHttp = true): string | null {
    const value = url.trim()
    if (value.startsWith('/') && !value.startsWith('//')) return value
    if (/^https:\/\//i.test(value)) return value
    if (allowHttp && /^http:\/\//i.test(value)) return value
    return null
}

function size(value?: string) {
    if (!value) return undefined
    return /^\d+$/.test(value) ? `${value}px` : value
}

function splitRow(line: string) {
    const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
    return trimmed.split('|').map(cell => cell.trim())
}

function parse(text: string): Block[] {
    const blocks: Block[] = []
    const lines = text.replace(/\r\n?/g, '\n').split('\n')

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        const trimmed = line.trim()
        if (!trimmed) continue

        const image = trimmed.match(IMAGE)
        if (image) {
            const src = safeHref(image[2], false)
            if (src) blocks.push({ kind: 'image', alt: image[1], src, width: size(image[3]), height: size(image[4]) })
            continue
        }

        const heading = trimmed.match(/^(#{1,3})\s+(.*)$/)
        if (heading) {
            blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, text: heading[2] })
            continue
        }

        const ordered = NUMBERED.test(line)
        if (ordered || BULLET.test(line)) {
            const pattern = ordered ? NUMBERED : BULLET
            const items: string[] = []
            while (i < lines.length && pattern.test(lines[i])) {
                items.push((lines[i].match(pattern) as RegExpMatchArray)[1])
                i++
            }
            i--
            blocks.push({ kind: 'list', ordered, items })
            continue
        }

        if (trimmed.startsWith('|')) {
            const rows: string[][] = []
            while (i < lines.length && lines[i].trim().startsWith('|')) {
                const row = splitRow(lines[i])
                // Skip the |---|:---:| separator row.
                if (!row.every(cell => /^:?-{2,}:?$/.test(cell))) rows.push(row)
                i++
            }
            i--
            blocks.push({ kind: 'table', rows })
            continue
        }

        // Consecutive text lines form one paragraph; a blank line ends it.
        const paragraph: string[] = []
        while (i < lines.length && lines[i].trim() && !IMAGE.test(lines[i].trim()) &&
            !/^#{1,3}\s/.test(lines[i].trim()) && !BULLET.test(lines[i]) && !NUMBERED.test(lines[i]) &&
            !lines[i].trim().startsWith('|')) {
            paragraph.push(lines[i].trim())
            i++
        }
        i--
        blocks.push({ kind: 'paragraph', lines: paragraph })
    }
    return blocks
}

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g

function inline(text: string, keyPrefix = ''): React.ReactNode[] {
    return text.split(INLINE).filter(Boolean).map((part, index) => {
        const key = `${keyPrefix}${index}`
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={key}>{inline(part.slice(2, -2), `${key}-`)}</strong>
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return <code key={key}>{part.slice(1, -1)}</code>
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
        if (link) {
            const href = safeHref(link[2])
            if (!href) return link[1]
            const external = !href.startsWith('/')
            return (
                <a key={key} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>
                    {link[1]}
                </a>
            )
        }
        if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) {
            if (part.length > 2) return <em key={key}>{inline(part.slice(1, -1), `${key}-`)}</em>
        }
        return part
    })
}

export function MarkdownRenderer({ content }: { content: string }) {
    if (!content) return null

    return (
        <div className="markdown-content">
            {parse(content).map((block, i) => {
                switch (block.kind) {
                    case 'heading': {
                        // The page already has its own <h1>, so content headings start at <h2>.
                        const Tag = (`h${block.level + 1}`) as 'h2' | 'h3' | 'h4'
                        return <Tag key={i} className={`md-h${block.level}`}>{inline(block.text)}</Tag>
                    }
                    case 'list': {
                        const items = block.items.map((item, j) => <li key={j}>{inline(item)}</li>)
                        return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>
                    }
                    case 'table': {
                        const [header, ...body] = block.rows
                        if (!header) return null
                        return (
                            <div key={i} className="md-table-wrapper">
                                <table className="md-table">
                                    <thead>
                                        <tr>{header.map((cell, j) => <th key={j}>{inline(cell)}</th>)}</tr>
                                    </thead>
                                    <tbody>
                                        {body.map((row, r) => (
                                            <tr key={r}>{row.map((cell, j) => <td key={j}>{inline(cell)}</td>)}</tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    }
                    case 'image':
                        return (
                            <div key={i} className="md-image-wrapper">
                                {/* eslint-disable-next-line @next/next/no-img-element -- user content of unknown size */}
                                <img
                                    src={block.src}
                                    alt={block.alt}
                                    className="md-image"
                                    loading="lazy"
                                    decoding="async"
                                    style={{ maxWidth: '100%', width: block.width, height: block.height }}
                                />
                            </div>
                        )
                    case 'paragraph':
                        return (
                            <p key={i}>
                                {block.lines.map((line, j) => (
                                    <React.Fragment key={j}>
                                        {j > 0 && <br />}
                                        {inline(line, `${j}-`)}
                                    </React.Fragment>
                                ))}
                            </p>
                        )
                }
            })}
        </div>
    )
}
