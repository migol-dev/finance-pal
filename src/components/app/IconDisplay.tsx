import { forwardRef, memo, useState } from "react";
import { IconRef } from "@/lib/finance";
import { resolveIconId } from "@/lib/icon-ids";
import { AppIcon } from "@/components/icons/AppIcon";
import { cn } from "@/lib/utils";
import { isSafeImageSource } from "@/lib/url-safety";

interface Props {
  icon: IconRef;
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}

const iconSizeMap: Record<NonNullable<Props["size"]>, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
  xl: "size-9",
};

/**
 * Renders an SVG vector icon or image thumbnail with consistent sizing and
 * theme-adaptive colors. Legacy emoji refs are resolved to AppIconId on the fly.
 * External images are validated before rendering and fall back to a vector icon
 * when the source is unsafe or fails to load.
 * forwardRef so it works inside framer-motion <AnimatePresence>.
 */
export const IconDisplay = memo(forwardRef<HTMLDivElement, Props>(function IconDisplay(
  { icon, className, size = "md" },
  ref
) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const sizeMap = {
    xs: "size-6 text-xs",
    sm: "size-9 text-base",
    md: "size-11 text-xl",
    lg: "size-14 text-2xl",
    xl: "size-20 text-4xl",
  };
  const safe: IconRef =
    icon && (icon.kind === "icon" || icon.kind === "image" || icon.kind === "emoji") && typeof icon.value === "string"
      ? icon
      : { kind: "icon", value: "sparkles" };

  const imageSrc =
    safe.kind === "image" && isSafeImageSource(safe.value) ? safe.value : null;

  if (imageSrc && failedSrc !== imageSrc) {
    return (
      <div ref={ref} className={cn("rounded-2xl overflow-hidden bg-muted shrink-0", sizeMap[size], className)}>
        <img
          src={imageSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(imageSrc)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const iconId =
    safe.kind === "icon" || safe.kind === "emoji"
      ? resolveIconId(safe.value, "sparkles")
      : "sparkles";

  return (
    <div
      ref={ref}
      className={cn(
        "rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0",
        sizeMap[size],
        className
      )}
    >
      <AppIcon name={iconId} className={iconSizeMap[size]} />
    </div>
  );
}));
