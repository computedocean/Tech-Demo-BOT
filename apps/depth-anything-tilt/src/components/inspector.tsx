import { useEffect, useRef, type PointerEvent } from "react"
import { Button } from "@/components/ui/button.tsx"
import { Label } from "@/components/ui/label.tsx"
import { Slider } from "@/components/ui/slider.tsx"
import { PALETTE_LABELS, PALETTES, type PaletteId } from "@/lib/colormaps.ts"
import { renderCompare, type CompareMode } from "@/lib/compare.ts"
import type { LoadedPicture } from "@/lib/load-scene.ts"

type InspectorProps = {
  picture: LoadedPicture
  palette: PaletteId
  mode: CompareMode
  wipe: number
  onPalette: (palette: PaletteId) => void
  onMode: (mode: CompareMode) => void
  onWipe: (wipe: number) => void
}

export function Inspector({
  picture,
  palette,
  mode,
  wipe,
  onPalette,
  onMode,
  onWipe,
}: InspectorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const view = renderCompare(
      picture.rgba,
      picture.depth,
      picture.width,
      picture.height,
      palette,
      mode,
      wipe,
    )
    canvas.width = view.width
    canvas.height = view.height
    const context = canvas.getContext("2d")
    if (!context) return
    const buffer = new ArrayBuffer(view.pixels.byteLength)
    const pixels = new Uint8ClampedArray(buffer)
    pixels.set(view.pixels)
    context.putImageData(new ImageData(pixels, view.width, view.height), 0, 0)
    context.fillStyle = "#f4efe4"
    const x = mode === "split" ? Math.round(wipe * picture.width) : picture.width - 1
    context.fillRect(x, 0, 2, view.height)
  }, [picture, palette, mode, wipe])

  const scrub = (event: PointerEvent<HTMLCanvasElement>) => {
    if (mode !== "split") return
    if (event.type !== "pointerdown" && event.buttons === 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const next = (event.clientX - rect.left) / Math.max(rect.width, 1)
    onWipe(Math.min(1, Math.max(0, next)))
  }

  return (
    <div className="flex flex-col gap-3" data-testid="inspector">
      <div className="relative overflow-hidden rounded-lg bg-[#12151a]">
        <canvas
          ref={canvasRef}
          data-testid="inspector-canvas"
          className="block h-auto w-full"
          onPointerDown={scrub}
          onPointerMove={scrub}
        />
        <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
          Source
        </span>
        <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
          Depth
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Depth palette">
        {PALETTES.map((id) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={palette === id ? "default" : "outline"}
            aria-pressed={palette === id}
            data-testid={`palette-${id}`}
            onClick={() => onPalette(id)}
          >
            {PALETTE_LABELS[id]}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Compare layout">
        <Button
          type="button"
          size="sm"
          variant={mode === "split" ? "default" : "outline"}
          aria-pressed={mode === "split"}
          data-testid="compare-split"
          onClick={() => onMode("split")}
        >
          Split wipe
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "side-by-side" ? "default" : "outline"}
          aria-pressed={mode === "side-by-side"}
          data-testid="compare-side"
          onClick={() => onMode("side-by-side")}
        >
          Side by side
        </Button>
      </div>
      {mode === "split" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="wipe">Wipe {wipe.toFixed(2)}</Label>
          <Slider
            id="wipe"
            data-testid="wipe"
            min={0}
            max={1}
            step={0.01}
            value={[wipe]}
            onValueChange={(value) => onWipe(value[0] ?? wipe)}
          />
        </div>
      ) : null}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Relative depth, normalized to this map for display. Spectral_r matches the usual
        matplotlib preview. Inferno and turbo are extra viewer palettes.
      </p>
    </div>
  )
}
