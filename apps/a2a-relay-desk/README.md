# Relay desk

A single-user desk for the Agent2Agent protocol, specification 1.0. Three local mock agents — Planner, Researcher, and Writer — publish Agent Cards, exchange JSON-RPC (`SendMessage` and `SendStreamingMessage`), and show task states plus the raw messages.

This demo is independent. It is not affiliated with the A2A project, the Linux Foundation, or Google. Replies are deterministic. No API keys and no live models.

The A2A specification and upstream project are Apache-2.0: https://github.com/a2aproject/A2A

```sh
bun install
bun run dev
```

Open the printed local URL. `bun test` checks the cards, the JSON-RPC states, the input-required follow-up, and the planner’s HTTP delegation.
