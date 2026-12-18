import type { ReactNode } from "react";

export interface GridItem {
  id: string;
  width: number | null;
  height: number | null;
}

/**
 * Justified photo rows (like Google Photos): every photo keeps its aspect ratio
 * and rows fill the width. Pure CSS: each item grows in proportion to its ratio,
 * and a trailing spacer stops the last row from stretching.
 */
export function JustifiedGrid<T extends GridItem>({
  items,
  rowHeight = 220,
  gap = 6,
  render,
}: {
  items: T[];
  rowHeight?: number;
  gap?: number;
  render: (item: T, index: number) => ReactNode;
}) {
  return (
    <div className="flex flex-wrap" style={{ gap }}>
      {items.map((item, i) => {
        const ratio = item.width && item.height ? Math.min(3, Math.max(0.5, item.width / item.height)) : 4 / 3;
        return (
          <div key={item.id} className="relative" style={{ flexGrow: ratio * 100, width: ratio * rowHeight, aspectRatio: String(ratio) }}>
            {render(item, i)}
          </div>
        );
      })}
      <div aria-hidden style={{ flexGrow: 1e4, height: 0 }} />
    </div>
  );
}
