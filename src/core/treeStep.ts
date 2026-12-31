/**
 * Play on a phone: Focus above, today's tree below it. Which view a finger moving by `dy` leads to, if any. Up from
 * Focus is the tree, down from the top of the tree is Focus. Every other way is an end: there it stops.
 */
export function treeStep(
  open: boolean,
  dy: number,
  edge: { top: boolean; bottom: boolean },
): 'tree' | 'focus' | null {
  if (open) return dy > 0 && edge.top ? 'focus' : null
  return dy < 0 && edge.bottom ? 'tree' : null
}
