# Depth tilt studio

Independent one-screen studio for inspecting original scenes and tilting a depth-displaced mesh.

The default path is offline. Four bundled illustrations each ship with a matching precomputed single-channel depth map. Those maps are fixtures authored in this folder, not official Depth Anything V2 outputs. An optional upload stays in the browser and uses a local heuristic labeled as an approximation.

No checkpoints are downloaded. Base, Large, and Giant weights are CC-BY-NC-4.0 and are not used.

```sh
bun install
bun run dev
```

```sh
bun test
bun run scenes
```

Depth Anything V2: https://github.com/DepthAnything/Depth-Anything-V2
