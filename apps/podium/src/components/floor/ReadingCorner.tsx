/**
 * The assistant's corner in pixel art: a chair and a lamp on a rug, a clock and
 * a side table. The assistant sits between the two drawings. Furniture only; the
 * front desk lays its buttons over it (`FrontDesk.module.css` knows the places).
 */

import type { ReactNode } from "react";

import styles from "./ReadingCorner.module.css";

/** x, y, width, height, and the colour's class. */
type Block = [number, number, number, number, string];

const BACK: Block[] = [
  // Rug, with its fringe.
  [16, 31, 54, 11, "rug"],
  [18, 30, 50, 13, "rug"],
  [19, 32, 48, 9, "rugLine"],
  [21, 33, 44, 7, "rug"],
  ...Array.from({ length: 17 }, (_, i): Block => [
    19 + 3 * i,
    43,
    1,
    1,
    "fringe",
  ]),
  // Clock.
  [2, 6, 8, 1, "wood"],
  [1, 7, 10, 2, "wood"],
  [2, 9, 8, 26, "woodDark"],
  [3, 10, 6, 6, "paper"],
  [5, 11, 1, 3, "ink"],
  [5, 13, 2, 1, "ink"],
  [4, 19, 4, 11, "ink"],
  [5, 19, 1, 7, "brass"],
  [5, 25, 2, 2, "lampShade"],
  [1, 35, 10, 2, "wood"],
  // Lamp.
  [23, 7, 1, 28, "brass"],
  [20, 35, 7, 1, "brass"],
  [20, 1, 8, 1, "lampTop"],
  [19, 2, 10, 3, "lampShade"],
  [18, 5, 12, 2, "lampRim"],
  // Chair.
  [35, 10, 22, 19, "chair"],
  [36, 9, 20, 1, "chairTop"],
  [37, 12, 18, 17, "chairDark"],
  // Side table.
  [64, 28, 11, 1, "wood"],
  [64, 29, 11, 1, "woodDark"],
  // The album on it: the history.
  [65, 25, 9, 1, "chairLight"],
  [65, 26, 9, 1, "paper"],
  [65, 27, 9, 1, "chairLight"],
  [66, 30, 1, 8, "woodDark"],
  [72, 30, 1, 8, "woodDark"],
];

const FRONT: Block[] = [
  [31, 21, 6, 14, "chairTop"],
  [55, 21, 6, 14, "chairTop"],
  [31, 21, 6, 1, "chairLight"],
  [55, 21, 6, 1, "chairLight"],
  [37, 28, 18, 7, "chair"],
  [37, 28, 18, 1, "chairLight"],
  [32, 35, 3, 2, "woodDark"],
  [57, 35, 3, 2, "woodDark"],
  // Its legs.
  [42, 29, 3, 7, "leg"],
  [47, 29, 3, 7, "leg"],
  [41, 36, 4, 1, "shoe"],
  [47, 36, 4, 1, "shoe"],
];

/** Across the arms of the chair while it works. */
const DESK: Block[] = [
  [29, 25, 34, 2, "wood"],
  [29, 27, 34, 1, "woodDark"],
];

function Art({ blocks, children }: { blocks: Block[]; children?: ReactNode }) {
  return (
    <svg viewBox="0 0 78 45" shapeRendering="crispEdges" aria-hidden="true">
      {children}
      {blocks.map(([x, y, width, height, colour], i) => (
        <rect key={i} {...{ x, y, width, height }} className={styles[colour]} />
      ))}
    </svg>
  );
}

export function ReadingCorner({
  lit,
  desk,
  children,
}: {
  lit: boolean;
  desk: boolean;
  /** Who sits in the chair. */
  children: ReactNode;
}) {
  return (
    <div className={styles.corner} data-lit={lit}>
      <Art blocks={BACK}>
        <linearGradient id="lamplight" x2="0" y2="1">
          <stop offset="0" className={styles.near} />
          <stop offset="1" className={styles.far} />
        </linearGradient>
        {lit && (
          <path
            fill="url(#lamplight)"
            d="M18 7h12v4h2v5h2v5h2v5h2v5h2v5H8v-5h2v-5h2v-5h2v-5h2v-5h2z"
          />
        )}
      </Art>
      <div className={styles.seat}>{children}</div>
      <Art blocks={desk ? [...FRONT, ...DESK] : FRONT} />
    </div>
  );
}
