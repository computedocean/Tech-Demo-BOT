import { Separator } from '@/components/ui/separator.tsx'

const LICENSE = 'https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE'

export function ForgeFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-5 pt-2 pb-8">
      <Separator className="mb-4" />
      <div data-testid="footer-disclaimer" className="space-y-2 text-xs leading-relaxed text-muted-foreground">
        <p>
          Hunyuan3D Forge is an independent demo. It is not affiliated with Tencent and it is not official
          Hunyuan3D Studio. Mock mode is the default. The bundled meshes are original fixtures generated in
          this repository, not model Outputs.
        </p>
        <p>
          Live use of Hunyuan3D-2, if an operator points this app at an endpoint, is that operator’s
          responsibility under the{' '}
          <a className="underline underline-offset-2" href={LICENSE}>
            Tencent Hunyuan 3D 2.0 Community License
          </a>
          . That license does not apply in the European Union, the United Kingdom, or South Korea.
        </p>
      </div>
    </footer>
  )
}
