export function DeskFooter() {
  return (
    <footer data-testid="footer" className="border-t px-4 py-4 text-xs leading-relaxed text-muted-foreground">
      <p className="mx-auto max-w-6xl">
        Independent demo, not affiliated with the A2A project, the Linux Foundation, or Google. Agents are
        deterministic local mocks with no live models. A2A specification 1.0, verified Apache-2.0 license.{' '}
        <a className="underline" href="https://github.com/a2aproject/A2A">
          https://github.com/a2aproject/A2A
        </a>
      </p>
    </footer>
  )
}
