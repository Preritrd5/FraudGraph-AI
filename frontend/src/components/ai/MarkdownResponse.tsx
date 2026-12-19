"use client";

import React from "react";
import Link from "next/link";

function isSafeInternalRoute(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

function isSafeExternalHttps(href: string): boolean {
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  // Safe inline tokenizer for `code`, **bold**, *italic*, and [label](url) without raw HTML
  const pattern = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={key}
          className="rounded-[5px] bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--text-primary)] border border-[var(--border-subtle)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
      return (
        <em key={key} className="italic text-[var(--text-secondary)]">
          {part.slice(1, -1)}
        </em>
      );
    }

    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const label = linkMatch[1];
      const rawUrl = linkMatch[2].trim();
      if (isSafeInternalRoute(rawUrl)) {
        return (
          <Link
            key={key}
            href={rawUrl}
            className="font-medium text-[var(--accent-primary-text)] underline underline-offset-2 hover:opacity-85"
          >
            {label}
          </Link>
        );
      }
      if (isSafeExternalHttps(rawUrl)) {
        return (
          <a
            key={key}
            href={rawUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--accent-primary-text)] underline underline-offset-2 hover:opacity-85"
          >
            {label}
          </a>
        );
      }
      return <span key={key}>{label}</span>;
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function MarkdownResponse({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 font-mono text-[13px] leading-[1.5] text-[var(--text-primary)]"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim()) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="w-full overflow-x-auto rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)]"
        >
          <table className="w-full min-w-[360px] border-collapse text-left text-[13px]">
            <thead className="bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold text-[var(--text-secondary)] whitespace-nowrap"
                  >
                    {renderInline(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 text-[var(--text-primary)] align-top"
                    >
                      {renderInline(row[cIdx] ?? "", `td-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const level = hMatch[1].length;
      const cls =
        level === 1
          ? "font-heading text-[18px] font-semibold text-[var(--text-primary)] mt-2"
          : level === 2
          ? "font-heading text-[16px] font-semibold text-[var(--text-primary)] mt-2"
          : "font-heading text-[15px] font-semibold text-[var(--text-primary)] mt-1.5";
      blocks.push(
        <p key={`h-${i}`} className={cls}>
          {renderInline(hMatch[2], `h-${i}`)}
        </p>
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1.5 text-[15px] leading-[1.6]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${i}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1.5 text-[15px] leading-[1.6]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-[15px] leading-[1.65] text-[var(--text-primary)]">
        {renderInline(paraLines.join(" "), `p-${i}`)}
      </p>
    );
  }

  return <div className="space-y-2.5 break-words">{blocks}</div>;
}
