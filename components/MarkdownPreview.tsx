"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { Check } from "lucide-react";

/** 将行内 Markdown（加粗 / 斜体 / 行内代码）转成安全的 React 节点，不使用 innerHTML。 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens = text
    .split(/(\*\*[^*]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g)
    .filter((token) => token.length > 0);

  return tokens.map((token, index) => {
    const key = `${keyPrefix}-i${index}`;
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return <strong key={key}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return <code key={key}>{token.slice(1, -1)}</code>;
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return <em key={key}>{token.slice(1, -1)}</em>;
    }
    return <Fragment key={key}>{token}</Fragment>;
  });
}

function isBlockStarter(line: string): boolean {
  return (
    /^(#{1,4})\s+/.test(line) ||
    /^>\s?/.test(line) ||
    /^[-*+]\s+/.test(line) ||
    /^\d+[.)]\s+/.test(line) ||
    /^```/.test(line) ||
    /^(-{3,}|\*{3,}|_{3,})$/.test(line)
  );
}

/** 轻量 Markdown 块级解析：标题、段落、引用、有序/无序列表、任务列表、代码块、分割线。 */
function parseMarkdown(source: string): ReactNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let cursor = 0;
  let keySeed = 0;
  const nextKey = () => `md-${keySeed++}`;

  while (cursor < lines.length) {
    const rawLine = lines[cursor];
    const line = rawLine.trim();

    if (!line) {
      cursor += 1;
      continue;
    }

    // 围栏代码块
    if (/^```/.test(line)) {
      cursor += 1;
      const buffer: string[] = [];
      while (cursor < lines.length && !/^```/.test(lines[cursor].trim())) {
        buffer.push(lines[cursor]);
        cursor += 1;
      }
      if (cursor < lines.length) {
        cursor += 1;
      }
      blocks.push(
        <pre key={nextKey()}>
          <code>{buffer.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // 标题
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length, 3);
      const key = nextKey();
      const content = renderInline(heading[2].trim(), key);
      if (level === 1) {
        blocks.push(<h1 key={key}>{content}</h1>);
      } else if (level === 2) {
        blocks.push(<h2 key={key}>{content}</h2>);
      } else {
        blocks.push(<h3 key={key}>{content}</h3>);
      }
      cursor += 1;
      continue;
    }

    // 分割线
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      blocks.push(<hr key={nextKey()} />);
      cursor += 1;
      continue;
    }

    // 引用
    if (/^>\s?/.test(line)) {
      const buffer: string[] = [];
      while (cursor < lines.length && /^>\s?/.test(lines[cursor].trim())) {
        buffer.push(lines[cursor].trim().replace(/^>\s?/, ""));
        cursor += 1;
      }
      const key = nextKey();
      blocks.push(<blockquote key={key}>{renderInline(buffer.join(" "), key)}</blockquote>);
      continue;
    }

    // 无序列表 / 任务列表
    if (/^[-*+]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (cursor < lines.length && /^[-*+]\s+/.test(lines[cursor].trim())) {
        const itemText = lines[cursor].trim().replace(/^[-*+]\s+/, "");
        const task = /^\[([ xX])\]\s+(.*)$/.exec(itemText);
        const key = nextKey();
        if (task) {
          const checked = task[1].toLowerCase() === "x";
          items.push(
            <li key={key} className="-ml-[1.35em] flex list-none items-start gap-2">
              <span
                aria-hidden="true"
                className={`mt-[0.42em] grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[4px] border ${
                  checked
                    ? "border-accent bg-accent text-white"
                    : "border-[#C9C2B5] bg-white"
                }`}
              >
                {checked ? <Check size={10} strokeWidth={3} /> : null}
              </span>
              <span className={checked ? "text-[#8A857B] line-through decoration-[#BDB6A9]" : ""}>
                {renderInline(task[2], key)}
              </span>
            </li>,
          );
        } else {
          items.push(<li key={key}>{renderInline(itemText, key)}</li>);
        }
        cursor += 1;
      }
      blocks.push(<ul key={nextKey()}>{items}</ul>);
      continue;
    }

    // 有序列表
    if (/^\d+[.)]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (cursor < lines.length && /^\d+[.)]\s+/.test(lines[cursor].trim())) {
        const itemText = lines[cursor].trim().replace(/^\d+[.)]\s+/, "");
        const key = nextKey();
        items.push(<li key={key}>{renderInline(itemText, key)}</li>);
        cursor += 1;
      }
      blocks.push(<ol key={nextKey()}>{items}</ol>);
      continue;
    }

    // 段落：连续非空、非块级起始行合并为一个段落
    const paragraph: string[] = [];
    while (cursor < lines.length) {
      const current = lines[cursor].trim();
      if (!current) {
        break;
      }
      if (paragraph.length > 0 && isBlockStarter(current)) {
        break;
      }
      paragraph.push(current);
      cursor += 1;
    }
    const key = nextKey();
    blocks.push(
      <p key={key}>
        {paragraph.map((part, index) => (
          <Fragment key={`${key}-p${index}`}>
            {index > 0 ? <br /> : null}
            {renderInline(part, `${key}-p${index}`)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return blocks;
}

export function MarkdownPreview({ source }: { source: string }) {
  const nodes = useMemo(() => parseMarkdown(source), [source]);

  if (!source.trim()) {
    return (
      <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
        <p className="text-[13px] font-medium text-[#8D877C]">还没有脚本内容</p>
        <p className="mt-1 text-[12px] text-[#A8A296]">切回「编辑」，从一句开头钩子开始写吧。</p>
      </div>
    );
  }

  return <div className="md-preview">{nodes}</div>;
}
