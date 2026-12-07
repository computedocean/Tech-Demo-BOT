import { formatCount } from '@/lib/format.ts'
import type { TreeNode } from '@/lib/tree.ts'

function TreeLevel({ nodes, depth }: { nodes: TreeNode[]; depth: number }) {
  return (
    <ul className={depth === 0 ? 'space-y-0.5' : 'mt-0.5 space-y-0.5 border-l border-border pl-3'}>
      {nodes.map((node) =>
        node.kind === 'dir' ? (
          <li key={node.path}>
            <div className="py-0.5 font-mono text-xs text-muted-foreground">{node.name}</div>
            <TreeLevel nodes={node.children} depth={depth + 1} />
          </li>
        ) : (
          <li key={node.path}>
            <div
              data-testid="tree-file"
              data-path={node.path}
              className="flex items-baseline justify-between gap-3 py-0.5"
            >
              <span className="truncate font-mono text-[13px]">{node.name}</span>
              <span className="shrink-0 font-mono text-[13px] text-primary tabular-nums">
                {formatCount(node.tokens ?? 0)}
              </span>
            </div>
          </li>
        ),
      )}
    </ul>
  )
}

export function FileTree({ nodes }: { nodes: TreeNode[] }) {
  if (nodes.length === 0) {
    return <p className="text-sm text-muted-foreground">This pack has no files.</p>
  }
  return (
    <div data-testid="file-tree">
      <TreeLevel nodes={nodes} depth={0} />
    </div>
  )
}
