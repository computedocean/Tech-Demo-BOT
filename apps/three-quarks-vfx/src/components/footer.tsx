import { Separator } from '@/components/ui/separator.tsx'

const QUARKS_REPO = 'https://github.com/Alchemist0823/three.quarks'

export function LabFooter() {
  return (
    <footer className="px-4 pt-2 pb-8 lg:px-6">
      <Separator className="mb-4" />
      <div data-testid="footer-disclaimer" className="max-w-3xl space-y-2 text-xs leading-relaxed text-muted-foreground">
        <p>
          Particle Lab is an independent demo, not affiliated with the three.quarks author or quarks.art. It is
          not a clone of the official visual editor. The lab is fully offline. Presets and textures are original.
        </p>
        <p>
          <a className="underline underline-offset-2" href={QUARKS_REPO}>
            three.quarks
          </a>{' '}
          is used under the MIT license.
        </p>
      </div>
    </footer>
  )
}
