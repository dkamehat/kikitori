"use client";

// report.md の軽量レンダラ(外部Markdownライブラリ不使用)。
// generateReport() が出力する構造(# タイトル / > メタ / ## 1..3 節)を前提に、
// 「事実(機械検証済み)」と「解釈仮説(要検証)」を視覚的に区別して表示する。
import type { ReactNode } from "react";
import styles from "../admin.module.css";

let keySeq = 0;
function nextKey(prefix: string): string {
  keySeq += 1;
  return `${prefix}-${keySeq}`;
}

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)|_(.+?)_/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[1] !== undefined) nodes.push(<strong key={nextKey("b")}>{m[1]}</strong>);
    else if (m[2] !== undefined) {
      nodes.push(
        <a key={nextKey("l")} href={m[3]}>
          {m[2]}
        </a>,
      );
    } else if (m[4] !== undefined) nodes.push(<em key={nextKey("i")}>{m[4]}</em>);
    last = regex.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderBlocks(lines: string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }
    if (trimmed.startsWith("#### ")) {
      out.push(<h4 key={nextKey("h4")}>{inline(trimmed.slice(5))}</h4>);
      i++;
      continue;
    }
    if (trimmed.startsWith("### ")) {
      out.push(<h3 key={nextKey("h3")}>{inline(trimmed.slice(4))}</h3>);
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      out.push(<h2 key={nextKey("h2")}>{inline(trimmed.slice(3))}</h2>);
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      out.push(<h1 key={nextKey("h1")}>{inline(trimmed.slice(2))}</h1>);
      i++;
      continue;
    }
    if (trimmed.startsWith(">")) {
      const group: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        group.push(lines[i].trim().replace(/^>\s?/, "").replace(/\s+$/, ""));
        i++;
      }
      out.push(
        <blockquote key={nextKey("bq")}>
          {group.map((g, gi) => (
            <span key={gi}>
              {inline(g)}
              {gi < group.length - 1 && <br />}
            </span>
          ))}
        </blockquote>,
      );
      continue;
    }
    if (trimmed.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("- ")) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      out.push(
        <ul key={nextKey("ul")}>
          {items.map((it, ii) => (
            <li key={ii}>{inline(it)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (trimmed.startsWith("_") && trimmed.endsWith("_") && trimmed.length > 1) {
      out.push(
        <p key={nextKey("p")}>
          <em>{trimmed.slice(1, -1)}</em>
        </p>,
      );
      i++;
      continue;
    }

    // 段落(空行または特殊行まで連結)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith(">") &&
      !lines[i].trim().startsWith("- ")
    ) {
      para.push(lines[i]);
      i++;
    }
    out.push(<p key={nextKey("p")}>{inline(para.join(" "))}</p>);
  }
  return out;
}

export function ReportView({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  type Section = { num: number | null; lines: string[] };
  const sections: Section[] = [{ num: null, lines: [] }];

  for (const line of lines) {
    const m = line.match(/^## (\d+)\./);
    if (m) {
      sections.push({ num: Number(m[1]), lines: [line] });
    } else {
      sections[sections.length - 1].lines.push(line);
    }
  }

  return (
    <div className="markdown">
      {sections.map((s, i) => {
        const body = renderBlocks(s.lines);
        if (s.num === 1) {
          return (
            <div key={i} className={styles.reportLayer1}>
              <span className={`${styles.layerTag} ${styles.fact}`}>事実 ・ 引用は機械検証済み</span>
              {body}
            </div>
          );
        }
        if (s.num === 2) {
          return (
            <div key={i} className={styles.reportLayer2}>
              <span className={`${styles.layerTag} ${styles.hypothesis}`}>解釈仮説 ・ 要検証</span>
              {body}
            </div>
          );
        }
        return <div key={i}>{body}</div>;
      })}
    </div>
  );
}
