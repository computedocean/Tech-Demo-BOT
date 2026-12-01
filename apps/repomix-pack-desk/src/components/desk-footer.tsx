export function DeskFooter() {
  return (
    <footer data-testid="footer" className="shrink-0 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
      <p>
        Independent demo, not affiliated with Repomix or repomix.com, and not a clone of the official web UI.
        Offline and local only. The sample files are original and synthetic. This desk does not fetch remote
        repositories.
      </p>
      <p className="mt-1">
        Packing is performed by{' '}
        <a className="underline underline-offset-2" href="https://github.com/yamadashy/repomix">
          Repomix
        </a>
        , MIT license.
      </p>
    </footer>
  )
}
