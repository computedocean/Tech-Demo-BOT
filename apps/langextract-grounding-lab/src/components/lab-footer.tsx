export function LabFooter() {
  return (
    <footer data-testid="footer" className="shrink-0 border-t bg-background px-4 py-2 text-[11px] leading-relaxed text-muted-foreground">
      <p>
        Independent demo, not affiliated with Google. Not official LangExtract. LangExtract is not an officially supported
        Google product. Offline / mock by default. Sample texts are synthetic. Clinical-style notes are fictional and not
        for clinical use.{' '}
        <a className="underline underline-offset-2" href="https://github.com/google/langextract" rel="noreferrer" target="_blank">
          LangExtract
        </a>{' '}
        is Apache-2.0.
      </p>
    </footer>
  )
}
