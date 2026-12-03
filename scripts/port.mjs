// A stable port for this copy of the project, derived from its folder path.
// Two working copies on one machine (for example git worktrees) therefore
// get different ports without anyone choosing them.

export function portFor(root, base) {
  let hash = 0;
  for (const char of root) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return base + (hash % 400);
}
