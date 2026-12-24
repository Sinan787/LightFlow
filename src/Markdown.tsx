import { PureComponent, createRef, type ReactNode } from "react";
import { Expand, X } from "lucide-react";
import { tr } from "./language.ts";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";

// Preserve literal delimiters inside fenced and inline code.
function normalize(text: string) {
  return text
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(
              /\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g,
              (_, a, b) => "\n\n$$\n" + (a ?? b).trim() + "\n$$\n\n",
            )
            .replace(/\\\((.+?)\\\)/g, (_, v) => "$" + v.trim() + "$"),
    )
    .join("");
}

class ChatTable extends PureComponent<{ children?: ReactNode }> {
  dialog = createRef<HTMLDialogElement>();
  state = { expanded: false };
  render() {
    const table = (
      <div className="tableScroll" tabIndex={0}>
        <table>{this.props.children}</table>
      </div>
    );
    return (
      <div className="chatTable">
        <button
          className="expandTable"
          onClick={() =>
            this.setState({ expanded: true }, () =>
              this.dialog.current?.showModal(),
            )
          }
        >
          <Expand />
          {tr("Expand table")}
        </button>
        {table}
        {this.state.expanded && (
          <dialog
            ref={this.dialog}
            aria-label={tr("Table")}
            onClose={() => this.setState({ expanded: false })}
          >
            <header>
              <b>{tr("Table")}</b>
              <button
                aria-label={tr("Close")}
                onClick={() => this.dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            {table}
          </dialog>
        )}
      </div>
    );
  }
}

export default class RichText extends PureComponent<{ text: string }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { text } = this.props;
    if (this.state.failed) return <div>{text}</div>;
    return (
      <div className="markdown">
        <Markdown
          skipHtml
          remarkPlugins={[gfm, math]}
          rehypePlugins={[
            [katex, { trust: false, maxExpand: 500, maxSize: 12 }],
          ]}
          components={{
            table: ChatTable,
            img: ({ alt }) => <span>{alt}</span>,
            a: ({ children, href }) =>
              href && /^https?:\/\//i.test(href) ? (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ) : (
                <span>{children}</span>
              ),
          }}
        >
          {normalize(text)}
        </Markdown>
      </div>
    );
  }
}
