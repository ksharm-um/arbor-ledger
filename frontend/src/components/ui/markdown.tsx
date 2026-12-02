"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/format";

/**
 * Minimal, SAFE markdown renderer: everything becomes React elements (no dangerouslySetInnerHTML, raw HTML in the
 * source is shown as text). Supports headings, **bold**, *italic*, `inline code`, [links](https://…), bullet and
 * numbered lists (nested), paragraphs with line breaks, block quotes, horizontal rules, fenced code, simple
 * pipe tables and a leading YAML front-matter block (bot templates).
 */

// ───────────────────────────── inline ─────────────────────────────
const INLINE =
  /(`+)([^`\n]+?)\1|\*\*(?=\S)([^\n]+?)(?<=\S)\*\*|\[([^\]\n]+)\]\(([^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)|\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*/;

function safeHref(url: string): string | null {
  const trimmed = url.trim();
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("#")) return trimmed;
  return null;
}

function renderInline(text: string, keyPrefix: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest.length > 0) {
    const match = depth > 4 ? null : INLINE.exec(rest);
    if (!match) {
      out.push(rest);
      break;
    }
    if (match.index > 0) out.push(rest.slice(0, match.index));
    const key = `${keyPrefix}-${n++}`;
    if (match[2] !== undefined) {
      out.push(<code key={key}>{match[2]}</code>);
    } else if (match[3] !== undefined) {
      out.push(<strong key={key}>{renderInline(match[3], key, depth + 1)}</strong>);
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const href = safeHref(match[5]);
      const label = renderInline(match[4], key, depth + 1);
      if (href) {
        const external = /^https?:/i.test(href);
        out.push(
          <a key={key} href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
            {label}
          </a>,
        );
      } else {
        out.push(<Fragment key={key}>{label}</Fragment>);
      }
    } else if (match[6] !== undefined) {
      out.push(<em key={key}>{renderInline(match[6], key, depth + 1)}</em>);
    }
    rest = rest.slice(match.index + match[0].length);
  }
  return out;
}

/** Inline content where single newlines become line breaks. */
function renderLines(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  lines.forEach((line, i) => {
    if (i > 0) out.push(<br key={`${keyPrefix}-br-${i}`} />);
    out.push(...renderInline(line, `${keyPrefix}-l${i}`));
  });
  return out;
}

// ───────────────────────────── blocks ─────────────────────────────
interface ListItem {
  text: string;
  children: ListNode | null;
}
interface ListNode {
  ordered: boolean;
  start: number;
  items: ListItem[];
}

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "code"; text: string; lang: string | null }
  | { type: "meta"; text: string }
  | { type: "quote"; text: string }
  | { type: "hr" }
  | { type: "list"; list: ListNode }
  | { type: "table"; head: string[]; rows: string[][] };

const RE_FENCE = /^\s*(```+|~~~+)\s*([\w+-]*)\s*$/;
const RE_HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^\s{0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
const RE_LIST = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
const RE_QUOTE = /^\s{0,3}>\s?(.*)$/;
const RE_TABLE_ROW = /^\s*\|.*\|\s*$/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

interface RawItem {
  indent: number;
  ordered: boolean;
  start: number;
  text: string;
}

function buildList(items: RawItem[], from: number, indent: number): { node: ListNode; next: number } {
  const first = items[from];
  const node: ListNode = { ordered: first.ordered, start: first.start, items: [] };
  let i = from;
  while (i < items.length) {
    const item = items[i];
    if (item.indent < indent) break;
    // a bullet list directly after a numbered list (or the reverse) at the same level is a new list
    if (item.indent <= indent + 1 && item.ordered !== node.ordered) break;
    if (item.indent > indent + 1) {
      // deeper than the current level: nest under the previous item
      const nested = buildList(items, i, item.indent);
      const parent = node.items[node.items.length - 1];
      if (parent && !parent.children) parent.children = nested.node;
      else if (!parent) node.items.push({ text: "", children: nested.node });
      else parent.children = { ...parent.children!, items: [...parent.children!.items, ...nested.node.items] };
      i = nested.next;
      continue;
    }
    node.items.push({ text: item.text, children: null });
    i += 1;
  }
  return { node, next: i };
}

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  // YAML-ish front matter at the very top (bot templates): show it as a compact metadata block.
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end > 1 && end <= 40) {
      blocks.push({ type: "meta", text: lines.slice(1, end).join("\n") });
      i = end + 1;
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i += 1;
      continue;
    }

    const fence = RE_FENCE.exec(line);
    if (fence) {
      const marker = fence[1][0];
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i].trim().startsWith(marker.repeat(3)) && lines[i].trim().replace(/[`~]/g, "") === "")) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // closing fence (or end of input)
      blocks.push({ type: "code", text: body.join("\n"), lang: fence[2] || null });
      continue;
    }

    const heading = RE_HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }

    if (RE_HR.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    if (RE_TABLE_ROW.test(line) && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && RE_TABLE_ROW.test(lines[i])) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length) {
        const quote = RE_QUOTE.exec(lines[i]);
        if (!quote) break;
        body.push(quote[1]);
        i += 1;
      }
      blocks.push({ type: "quote", text: body.join("\n") });
      continue;
    }

    if (RE_LIST.test(line)) {
      const raw: RawItem[] = [];
      while (i < lines.length) {
        const current = lines[i];
        const item = RE_LIST.exec(current);
        if (item) {
          const ordered = /\d/.test(item[2]);
          raw.push({ indent: item[1].length, ordered, start: ordered ? parseInt(item[2], 10) || 1 : 1, text: item[3] });
          i += 1;
          continue;
        }
        // an indented continuation line belongs to the previous item
        if (current.trim() !== "" && /^\s{2,}/.test(current) && raw.length > 0) {
          raw[raw.length - 1].text += `\n${current.trim()}`;
          i += 1;
          continue;
        }
        // a single blank line between items keeps the list going
        if (current.trim() === "" && i + 1 < lines.length && RE_LIST.test(lines[i + 1])) {
          i += 1;
          continue;
        }
        break;
      }
      const base = Math.min(...raw.map((item) => item.indent));
      const normalised = raw.map((item) => ({ ...item, indent: item.indent - base }));
      let index = 0;
      while (index < normalised.length) {
        const built = buildList(normalised, index, normalised[index].indent);
        blocks.push({ type: "list", list: built.node });
        index = built.next > index ? built.next : index + 1;
      }
      continue;
    }

    const body: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      if (current.trim() === "") break;
      if (body.length > 0 && (RE_FENCE.test(current) || RE_HEADING.test(current) || RE_HR.test(current) || RE_LIST.test(current) || RE_QUOTE.test(current))) {
        break;
      }
      body.push(current.trim());
      i += 1;
    }
    blocks.push({ type: "paragraph", text: body.join("\n") });
  }
  return blocks;
}

// ───────────────────────────── render ─────────────────────────────
function renderList(list: ListNode, key: string): ReactNode {
  const children = list.items.map((item, index) => (
    <li key={`${key}-${index}`}>
      {renderLines(item.text, `${key}-${index}`)}
      {item.children ? renderList(item.children, `${key}-${index}-c`) : null}
    </li>
  ));
  return list.ordered ? (
    <ol key={key} start={list.start !== 1 ? list.start : undefined}>
      {children}
    </ol>
  ) : (
    <ul key={key}>{children}</ul>
  );
}

function renderBlock(block: Block, index: number): ReactNode {
  const key = `b${index}`;
  switch (block.type) {
    case "heading": {
      const content = renderInline(block.text, key);
      if (block.level === 1) return <h1 key={key}>{content}</h1>;
      if (block.level === 2) return <h2 key={key}>{content}</h2>;
      if (block.level === 3) return <h3 key={key}>{content}</h3>;
      return <h4 key={key}>{content}</h4>;
    }
    case "paragraph":
      return <p key={key}>{renderLines(block.text, key)}</p>;
    case "code":
      return (
        <pre key={key} data-lang={block.lang ?? undefined}>
          <code>{block.text}</code>
        </pre>
      );
    case "meta":
      return (
        <pre key={key} aria-label="Template metadata" className="whitespace-pre-wrap text-ink-2">
          <code className="whitespace-pre-wrap">{block.text}</code>
        </pre>
      );
    case "quote":
      return <blockquote key={key}>{renderLines(block.text, key)}</blockquote>;
    case "hr":
      return <hr key={key} />;
    case "list":
      return renderList(block.list, key);
    case "table":
      return (
        <div key={key} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {block.head.map((cell, c) => (
                  <th key={c}>{renderInline(cell, `${key}-h${c}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {block.head.map((_, c) => (
                    <td key={c}>{renderInline(row[c] ?? "", `${key}-r${r}c${c}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = useMemo(() => parse(typeof text === "string" ? text : ""), [text]);
  return <div className={cn("ui-md", className)}>{blocks.map(renderBlock)}</div>;
}
