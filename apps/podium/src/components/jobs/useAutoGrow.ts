import { useEffect, type RefObject } from "react";

/** Grow a textarea with its text, up to the CSS max-height. */
export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    grow(el);
    // Hidden it has nothing to measure: again once it shows.
    if (el.scrollHeight || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      if (!el.scrollHeight) return;
      observer.disconnect();
      grow(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, value]);
}

function grow(el: HTMLTextAreaElement) {
  // A scrollbar while measuring takes width, so the text would need more lines
  // than it gets.
  el.style.overflowY = "hidden";
  el.style.height = "auto";
  // scrollHeight leaves the border out.
  const border = el.offsetHeight - el.clientHeight;
  if (el.scrollHeight) el.style.height = `${el.scrollHeight + border}px`;
  // At its max-height it does scroll.
  if (el.scrollHeight > el.clientHeight) el.style.overflowY = "";
}
