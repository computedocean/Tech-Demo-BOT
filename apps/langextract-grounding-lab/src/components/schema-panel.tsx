import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import { blankExample, blankExtraction, type SchemaIssue } from '@/domain/schema.ts'
import { SAMPLES, type Sample } from '@/domain/samples.ts'
import type { EditableSchema } from '@/domain/types.ts'

export function SchemaPanel({
  sampleId,
  schema,
  issues,
  liveEnabled,
  onSelectSample,
  onChange,
  onLiveEnabled,
  onRun,
}: {
  sampleId: string
  schema: EditableSchema
  issues: SchemaIssue[]
  liveEnabled: boolean
  onSelectSample: (sample: Sample) => void
  onChange: (schema: EditableSchema) => void
  onLiveEnabled: (enabled: boolean) => void
  onRun: () => void
}) {
  const errors = issues.filter((issue) => issue.level === 'error')
  const warnings = issues.filter((issue) => issue.level === 'warning')

  return (
    <section data-testid="schema-editor" className="flex min-h-0 flex-col gap-3 overflow-auto border-r bg-background p-3">
      <div>
        <h2 className="text-sm font-medium">Source sample</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SAMPLES.map((sample) => (
            <Button
              key={sample.id}
              type="button"
              size="sm"
              variant={sample.id === sampleId ? 'default' : 'outline'}
              data-testid={`sample-${sample.id}`}
              aria-pressed={sample.id === sampleId}
              onClick={() => onSelectSample(sample)}
            >
              {sample.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="prompt-description">prompt_description</Label>
        <Textarea
          id="prompt-description"
          data-testid="prompt"
          value={schema.prompt_description}
          rows={4}
          className="min-h-20 text-xs"
          onChange={(event) => onChange({ ...schema, prompt_description: event.target.value })}
        />
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium">ExampleData</h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange({ ...schema, examples: [...schema.examples, blankExample()] })}
          >
            Add example
          </Button>
        </div>
        {schema.examples.map((example, exampleIndex) => (
          <div key={exampleIndex} data-testid="example" className="grid gap-2 rounded-lg border p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Example {exampleIndex + 1}</span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() =>
                  onChange({
                    ...schema,
                    examples: schema.examples.filter((_, index) => index !== exampleIndex),
                  })
                }
              >
                Remove
              </Button>
            </div>
            <Textarea
              aria-label={`Example ${exampleIndex + 1} text`}
              value={example.text}
              rows={3}
              className="min-h-16 text-xs"
              onChange={(event) => {
                const examples = schema.examples.slice()
                examples[exampleIndex] = { ...example, text: event.target.value }
                onChange({ ...schema, examples })
              }}
            />
            {example.extractions.map((extraction, extractionIndex) => (
              <div key={extractionIndex} data-testid="example-extraction" className="grid gap-1">
                <div className="grid grid-cols-2 gap-1">
                  <Input
                    aria-label="extraction_class"
                    value={extraction.extraction_class}
                    placeholder="extraction_class"
                    className="h-7 text-xs"
                    onChange={(event) => {
                      const examples = schema.examples.slice()
                      const extractions = example.extractions.slice()
                      extractions[extractionIndex] = { ...extraction, extraction_class: event.target.value }
                      examples[exampleIndex] = { ...example, extractions }
                      onChange({ ...schema, examples })
                    }}
                  />
                  <Input
                    aria-label="extraction_text"
                    value={extraction.extraction_text}
                    placeholder="extraction_text"
                    className="h-7 text-xs"
                    onChange={(event) => {
                      const examples = schema.examples.slice()
                      const extractions = example.extractions.slice()
                      extractions[extractionIndex] = { ...extraction, extraction_text: event.target.value }
                      examples[exampleIndex] = { ...example, extractions }
                      onChange({ ...schema, examples })
                    }}
                  />
                </div>
                {extraction.attributeRows.map((row, rowIndex) => (
                  <div key={rowIndex} className="grid grid-cols-[1fr_1fr_auto] gap-1">
                    <Input
                      aria-label="attribute key"
                      value={row.key}
                      placeholder="attribute"
                      className="h-7 text-xs"
                      onChange={(event) => {
                        const attributeRows = extraction.attributeRows.slice()
                        attributeRows[rowIndex] = { ...row, key: event.target.value }
                        const examples = schema.examples.slice()
                        const extractions = example.extractions.slice()
                        extractions[extractionIndex] = { ...extraction, attributeRows }
                        examples[exampleIndex] = { ...example, extractions }
                        onChange({ ...schema, examples })
                      }}
                    />
                    <Input
                      aria-label="attribute value"
                      value={row.value}
                      placeholder="value or a|b"
                      className="h-7 text-xs"
                      onChange={(event) => {
                        const attributeRows = extraction.attributeRows.slice()
                        attributeRows[rowIndex] = { ...row, value: event.target.value }
                        const examples = schema.examples.slice()
                        const extractions = example.extractions.slice()
                        extractions[extractionIndex] = { ...extraction, attributeRows }
                        examples[exampleIndex] = { ...example, extractions }
                        onChange({ ...schema, examples })
                      }}
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        const attributeRows = extraction.attributeRows.filter((_, index) => index !== rowIndex)
                        const examples = schema.examples.slice()
                        const extractions = example.extractions.slice()
                        extractions[extractionIndex] = { ...extraction, attributeRows }
                        examples[exampleIndex] = { ...example, extractions }
                        onChange({ ...schema, examples })
                      }}
                    >
                      Drop
                    </Button>
                  </div>
                ))}
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const examples = schema.examples.slice()
                      const extractions = example.extractions.slice()
                      extractions[extractionIndex] = {
                        ...extraction,
                        attributeRows: [...extraction.attributeRows, { key: '', value: '' }],
                      }
                      examples[exampleIndex] = { ...example, extractions }
                      onChange({ ...schema, examples })
                    }}
                  >
                    Attribute
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      const examples = schema.examples.slice()
                      const extractions = example.extractions.filter((_, index) => index !== extractionIndex)
                      examples[exampleIndex] = { ...example, extractions }
                      onChange({ ...schema, examples })
                    }}
                  >
                    Remove extraction
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                const examples = schema.examples.slice()
                examples[exampleIndex] = { ...example, extractions: [...example.extractions, blankExtraction()] }
                onChange({ ...schema, examples })
              }}
            >
              Add extraction
            </Button>
          </div>
        ))}
      </div>

      {errors.length > 0 && (
        <ul data-testid="schema-errors" className="grid gap-1 text-xs text-destructive">
          {errors.map((issue) => (
            <li key={`${issue.path}:${issue.message}`}>{issue.message}</li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul data-testid="schema-warnings" className="grid gap-1 text-xs text-amber-800">
          {warnings.map((issue) => (
            <li key={`${issue.path}:${issue.message}`}>{issue.message}</li>
          ))}
        </ul>
      )}

      <div className="mt-auto grid gap-2 border-t pt-3">
        <label className="flex items-start gap-2 text-xs leading-snug">
          <input
            data-testid="live-toggle"
            type="checkbox"
            className="mt-0.5"
            checked={liveEnabled}
            onChange={(event) => onLiveEnabled(event.target.checked)}
          />
          <span>
            Try live extraction. Off by default. The server calls Python only when a key is already configured. Otherwise
            this stays on the offline result.
          </span>
        </label>
        <Button type="button" data-testid="run-extraction" onClick={onRun} disabled={errors.length > 0}>
          Run extraction
        </Button>
      </div>
    </section>
  )
}

export function PathBadge({ path }: { path: 'fixture' | 'fallback' | 'live' }) {
  const label = path === 'fixture' ? 'Bundled fixture' : path === 'live' ? 'Live' : 'Literal fallback'
  return (
    <Badge variant="outline" data-testid="result-path">
      {label}
    </Badge>
  )
}
