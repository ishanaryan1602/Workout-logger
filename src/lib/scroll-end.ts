export type ScrollBox = Pick<Element, "scrollHeight" | "clientHeight" | "scrollTop">;

/** True when none of the given scroll containers has more content below. */
export function isAtScrollEnd(boxes: ScrollBox[]): boolean {
  return boxes.every((box) => box.scrollHeight - box.clientHeight - box.scrollTop <= 24);
}
