"use client";

import { CATEGORY_EVENT, PREVIEW_EVENT } from "@/components/site/Collection";

/** Opens a wallpaper's live preview, or a category of the collection (see Collection). */
export default function OpenButton({
  preview,
  category,
  className,
  children,
  label,
}: {
  preview?: string;
  category?: string;
  className?: string;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={className}
      onClick={() => {
        if (preview) window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: preview }));
        else if (category) window.dispatchEvent(new CustomEvent(CATEGORY_EVENT, { detail: category }));
      }}
    >
      {children}
    </button>
  );
}
