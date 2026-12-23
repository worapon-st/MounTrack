import { Check } from "lucide-react";
import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { LinkTarget } from "@/lib/links";
import { readBlocks, type Block, type Inline } from "@/lib/light-markdown";

type LightTextProps = {
  text: string;
  onOpenLink: (url: string) => void;
  /** Draws a tag. Nothing back leaves it as text. */
  tag?: (name: string) => ReactNode;
  /** Draws a link to an item. Without it only the name shows. */
  item?: (target: LinkTarget) => ReactNode;
  className?: string;
};

/** A short text with simple Markdown, to read. */
export function LightText({ text, onOpenLink, tag, item, className }: LightTextProps) {
  const blocks = useMemo(() => readBlocks(text), [text]);
  const draw = { onOpenLink, tag, item };
  return (
    <div className={cn("grid grid-cols-1 gap-2 text-body leading-[1.55] wrap-anywhere", className)}>
      {blocks.map((block, i) => (
        <BlockOf key={i} block={block} draw={draw} />
      ))}
    </div>
  );
}

type Draw = Pick<LightTextProps, "onOpenLink" | "tag" | "item">;

function BlockOf({ block, draw }: { block: Block; draw: Draw }) {
  switch (block.kind) {
    case "heading":
      return <p className="font-semibold">{words(block.inside, draw)}</p>;
    case "quote":
      return <blockquote className="border-l-2 border-input pl-3 whitespace-pre-line text-muted-foreground">{words(block.inside, draw)}</blockquote>;
    case "code":
      return (
        <pre className="scroll-quiet overflow-x-auto rounded-lg border bg-muted px-3.5 py-2.5 font-mono text-ui" tabIndex={0}>
          {block.text}
        </pre>
      );
    case "list":
      return (
        <ul className="grid grid-cols-1 gap-1">
          {block.items.map(({ mark, done, depth, inside }, i) => (
            <li key={i} className="grid grid-cols-[1.375rem_minmax(0,1fr)]" style={{ marginLeft: `${depth * 1.375}rem` }}>
              {done === null ? (
                <span className="text-muted-foreground tabular-nums">{mark}</span>
              ) : (
                <span className="flex h-[1.55em] items-center">
                  <span className={cn("grid size-3.5 place-items-center rounded-[0.25rem] border border-muted-foreground", done && "border-primary bg-primary text-primary-foreground")}>
                    {done && <Check aria-hidden className="size-2.5 stroke-3" />}
                    <span className="sr-only">{done ? "Done:" : "To do:"}</span>
                  </span>
                </span>
              )}
              <span className={cn(done && "text-muted-foreground line-through")}>{words(inside, draw)}</span>
            </li>
          ))}
        </ul>
      );
    default:
      return <p className="whitespace-pre-line">{words(block.inside, draw)}</p>;
  }
}

function words(inside: Inline[], draw: Draw): ReactNode {
  return inside.map((part, i) => {
    switch (part.kind) {
      case "code":
        return (
          <code key={i} className="rounded-sm bg-accent px-1.5 py-0.5 font-mono text-[0.875em]">
            {part.text}
          </code>
        );
      case "tag":
        return <Fragment key={i}>{draw.tag?.(part.name) ?? `#${part.name}`}</Fragment>;
      case "item":
        return <Fragment key={i}>{draw.item?.(part.target) ?? part.target.label}</Fragment>;
      case "link":
        return (
          <a
            key={i}
            href={part.url}
            title={part.url}
            onClick={(event) => {
              event.preventDefault();
              draw.onOpenLink(part.url);
            }}
            className="rounded-sm underline decoration-muted-foreground underline-offset-4 hover:decoration-current"
          >
            {part.text}
          </a>
        );
      case "bold":
        return (
          <strong key={i} className="font-semibold">
            {words(part.inside, draw)}
          </strong>
        );
      case "italic":
        return (
          <em key={i} className="[font-synthesis:style]">
            {words(part.inside, draw)}
          </em>
        );
      case "strike":
        return <s key={i}>{words(part.inside, draw)}</s>;
      default:
        return <Fragment key={i}>{part.text}</Fragment>;
    }
  });
}
