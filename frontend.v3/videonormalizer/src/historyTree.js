const order = new Intl.Collator('zh-CN', { numeric: true })

// Attach to the nearest recorded ancestor. Missing levels must never become actionable records.
export function historyTree(items) {
  const nodes = new Map(items.map(item => [item.path, { item, children: [] }]))
  const roots = []
  for (const node of nodes.values()) {
    let path = node.item.path
    while (path.lastIndexOf('/') > 0) {
      path = path.slice(0, path.lastIndexOf('/'))
      const parent = nodes.get(path)
      if (parent?.item.folder) {
        node.parent = parent
        break
      }
    }
    const siblings = node.parent?.children || roots
    siblings.push(node)
  }
  function prepare(siblings, depth) {
    siblings.sort((a,b) => Number(!!b.item.folder) - Number(!!a.item.folder) ||
      order.compare(a.item.path, b.item.path))
    for (const node of siblings) {
      node.depth = depth
      prepare(node.children, depth + 1)
      node.branch = [node.item, ...node.children.flatMap(c => c.branch)]
      node.files = node.branch.filter(r => !r.folder).length
      node.failed = node.branch.filter(r => r.state === 'failed').length
      node.exceptions = node.branch.filter(r => r.exception).length
    }
  }
  prepare(roots, 0)
  return roots
}

export function selectBranch(selected, node, checked) {
  const next = new Set(selected)
  for (const r of node.branch) {
    if (checked) next.add(r.path)
    else next.delete(r.path)
  }
  // A partial selection must not rename enclosing directories.
  if (!checked) {
    for (let parent = node.parent; parent; parent = parent.parent) next.delete(parent.item.path)
  }
  return [...next]
}

// A deferred parent is a separate failed operation, even when its video failed too.
export function defaultSelection(job) {
  if (job.stale_selection) return []
  return job.pending ? job.items.filter(row => row.state === 'failed') : job.items
}

// A failed initial scan still needs recursion. Once the videos were processed,
// retrying just a deferred folder must not submit those videos again.
export function retryFoldersOnly(items) {
  return items.every(r => r.folder) && items.some(r => r.folder_only)
}
