import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface ExpandableTextProps {
  text?: string | null;
  className?: string;
  buttonClassName?: string;
}

/**
 * Renders free-form text collapsed to three lines with an accessible
 * "Ver más / Ver menos" toggle. Overflow is measured in the browser and falls
 * back to a character threshold in environments without layout (tests/SSR).
 */
export function ExpandableText({ text, className, buttonClassName }: ExpandableTextProps) {
  const value = (text ?? "").trim();
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = useId();

  useEffect(() => {
    setExpanded(false);
  }, [value]);

  useEffect(() => {
    if (expanded) return;
    const el = textRef.current;
    if (!el) return;
    const overflows = el.scrollHeight > el.clientHeight + 1;
    setCanExpand(overflows || value.length > 240);
  }, [value, expanded]);

  if (!value) return null;

  return (
    <div className="space-y-1.5">
      <p
        id={textId}
        ref={textRef}
        className={cn("whitespace-pre-line break-words", !expanded && "line-clamp-3", className)}
      >
        {value}
      </p>
      {canExpand && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={textId}
          className={cn(
            "text-xs font-semibold underline underline-offset-2 transition-colors",
            buttonClassName
          )}
        >
          {expanded ? "Ver menos" : "Ver más"}
        </button>
      )}
    </div>
  );
}
