import { ATTRIBUTION_URL } from "@/lib/assets.ts"

export function Footer() {
  return (
    <footer
      data-testid="studio-footer"
      className="mx-auto max-w-[1440px] px-4 pt-2 pb-6 text-xs leading-relaxed text-muted-foreground"
    >
      <p>
        Depth tilt studio is an independent demo. It is not affiliated with the Depth
        Anything authors, HKU, TikTok, or Hugging Face.
      </p>
      <p className="mt-1.5">
        The default path is offline and precomputed. Bundled scenes are original
        illustrations authored in this repo. Their depth maps are precomputed fixtures
        in the style of monocular relative depth, not official model outputs.
      </p>
      <p className="mt-1.5">
        An uploaded still stays on this machine. Its depth map is a local approximation,
        not Depth Anything V2. No heavy checkpoints are shipped.
      </p>
      <p className="mt-1.5">
        Depth Anything V2 code and the Small weights are Apache-2.0. Base, Large, and
        Giant weights are CC-BY-NC-4.0 and are not used.{" "}
        <a
          className="underline underline-offset-2"
          href={ATTRIBUTION_URL}
          target="_blank"
          rel="noreferrer"
        >
          Depth Anything V2 on GitHub
        </a>
        .
      </p>
    </footer>
  )
}
