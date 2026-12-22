import { createElement } from "react";

export function splitArticleParagraphs(content: string): string[][] {
  return content
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((paragraph) => paragraph.split("\n"))
    .filter((lines) => lines.some((line) => line.trim().length > 0));
}

export function ArticleBody({ content }: { content: string }) {
  return createElement(
    "div",
    { className: "public-article-body" },
    ...splitArticleParagraphs(content).map((lines, paragraphIndex) =>
      createElement(
        "p",
        { key: paragraphIndex },
        ...lines.flatMap((line, lineIndex) =>
          lineIndex === 0
            ? [line]
            : [
                createElement("br", { key: `break-${lineIndex}` }),
                line,
              ],
        ),
      ),
    ),
  );
}
