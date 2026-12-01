export type TreeNode = {
  name: string
  path: string
  kind: 'file' | 'dir'
  tokens?: number
  children: TreeNode[]
}

export function buildFileTree(tokens: Record<string, number>): TreeNode[] {
  const root: TreeNode[] = []
  const dirs = new Map<string, TreeNode>()

  for (const filePath of Object.keys(tokens)) {
    const parts = filePath.split('/')
    let children = root
    let acc = ''
    for (let index = 0; index < parts.length; index += 1) {
      const name = parts[index] ?? ''
      acc = acc ? `${acc}/${name}` : name
      const isFile = index === parts.length - 1
      if (isFile) {
        children.push({
          name,
          path: filePath,
          kind: 'file',
          tokens: tokens[filePath] ?? 0,
          children: [],
        })
        continue
      }
      let dir = dirs.get(acc)
      if (!dir) {
        dir = { name, path: acc, kind: 'dir', children: [] }
        dirs.set(acc, dir)
        children.push(dir)
      }
      children = dir.children
    }
  }

  const sortLevel = (nodes: TreeNode[]) => {
    nodes.sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === 'dir' ? -1 : 1
      return left.name.localeCompare(right.name)
    })
    for (const node of nodes) sortLevel(node.children)
  }
  sortLevel(root)
  return root
}
