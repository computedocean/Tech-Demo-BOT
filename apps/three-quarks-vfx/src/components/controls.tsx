import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Slider } from '@/components/ui/slider.tsx'
import { hueToRgba } from '@/domain/color.ts'
import {
  PRESET_ORDER,
  presetName,
  presetSummary,
  type LabControls,
  type ParticleSystemConfig,
  type PresetId,
} from '@/domain/lab.ts'

function sliderValue(value: number | readonly number[]) {
  return typeof value === 'number' ? value : value[0]
}

function formatNumber(value: number, digits: number) {
  return value.toFixed(digits)
}

export function LabControls({
  preset,
  controls,
  config,
  playing,
  recording,
  status,
  onPreset,
  onControls,
  onPlay,
  onPause,
  onRestart,
  onScreenshot,
  onClip,
}: {
  preset: PresetId
  controls: LabControls
  config: ParticleSystemConfig
  playing: boolean
  recording: boolean
  status: string
  onPreset: (id: PresetId) => void
  onControls: (controls: LabControls) => void
  onPlay: () => void
  onPause: () => void
  onRestart: () => void
  onScreenshot: () => void
  onClip: () => void
}) {
  const swatch = hueToRgba(controls.hue)
  const swatchCss = `rgb(${Math.round(swatch.r * 255)} ${Math.round(swatch.g * 255)} ${Math.round(swatch.b * 255)})`
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Presets</CardTitle>
        <CardDescription>Four original offline setups. Orbit the stage, then save a still or a short clip.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-2" data-testid="preset-picker">
          {PRESET_ORDER.map((id) => (
            <Button
              key={id}
              type="button"
              variant={id === preset ? 'default' : 'outline'}
              aria-pressed={id === preset}
              data-testid={`preset-${id}`}
              onClick={() => onPreset(id)}
            >
              {presetName(id)}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{presetSummary(preset)}</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" data-testid="shape-badge">
            {config.shape.type}
          </Badge>
          <Badge variant="outline" data-testid="render-mode-badge">
            {config.renderMode}
          </Badge>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="emission">Emission</Label>
            <span data-testid="emission-value" className="text-xs text-muted-foreground tabular-nums">
              {Math.round(controls.emission)} / s
            </span>
          </div>
          <Slider
            id="emission"
            aria-label="Emission"
            data-testid="slider-emission"
            min={0}
            max={120}
            step={1}
            value={[controls.emission]}
            onValueChange={(value) => onControls({ ...controls, emission: sliderValue(value) })}
          />
        </div>

        {preset === 'magic-burst' ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="burst">Burst count</Label>
              <span data-testid="burst-value" className="text-xs text-muted-foreground tabular-nums">
                {Math.round(controls.burstCount)}
              </span>
            </div>
            <Slider
              id="burst"
              aria-label="Burst count"
              data-testid="slider-burst"
              min={1}
              max={120}
              step={1}
              value={[controls.burstCount]}
              onValueChange={(value) => onControls({ ...controls, burstCount: sliderValue(value) })}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="color">Color</Label>
            <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span
                data-testid="color-swatch"
                className="inline-block size-3 rounded-full ring-1 ring-foreground/20"
                style={{ backgroundColor: swatchCss }}
              />
              <span data-testid="color-value">{Math.round(controls.hue)}</span>
            </span>
          </div>
          <Slider
            id="color"
            aria-label="Color"
            data-testid="slider-color"
            min={0}
            max={360}
            step={1}
            value={[controls.hue]}
            onValueChange={(value) => onControls({ ...controls, hue: sliderValue(value) })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="size">Size</Label>
            <span data-testid="size-value" className="text-xs text-muted-foreground tabular-nums">
              {formatNumber(controls.size, 2)}
            </span>
          </div>
          <Slider
            id="size"
            aria-label="Size"
            data-testid="slider-size"
            min={0.04}
            max={0.8}
            step={0.01}
            value={[controls.size]}
            onValueChange={(value) => onControls({ ...controls, size: sliderValue(value) })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="lifetime">Lifetime</Label>
            <span data-testid="lifetime-value" className="text-xs text-muted-foreground tabular-nums">
              {formatNumber(controls.lifetime, 2)} s
            </span>
          </div>
          <Slider
            id="lifetime"
            aria-label="Lifetime"
            data-testid="slider-lifetime"
            min={0.15}
            max={4}
            step={0.05}
            value={[controls.lifetime]}
            onValueChange={(value) => onControls({ ...controls, lifetime: sliderValue(value) })}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" data-testid="play" onClick={onPlay} disabled={playing}>
            Play
          </Button>
          <Button type="button" variant="outline" data-testid="pause" onClick={onPause} disabled={!playing}>
            Pause
          </Button>
          <Button type="button" variant="outline" data-testid="restart" onClick={onRestart}>
            Restart
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" data-testid="screenshot" onClick={onScreenshot} disabled={recording}>
            Screenshot
          </Button>
          <Button type="button" variant="secondary" data-testid="record-clip" onClick={onClip} disabled={recording}>
            {recording ? 'Recording' : 'Short clip'}
          </Button>
        </div>
        <p data-testid="capture-status" className="min-h-4 text-xs text-muted-foreground">
          {status}
        </p>
      </CardContent>
    </Card>
  )
}
