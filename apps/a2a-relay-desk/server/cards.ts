import type { AgentId } from './protocol.ts'

type Skill = {
  id: string
  name: string
  description: string
  tags: string[]
  examples: string[]
  inputModes: string[]
  outputModes: string[]
}

const skills: Record<AgentId, Skill[]> = {
  planner: [
    {
      id: 'relay-plan',
      name: 'Relay a watch task',
      description:
        'Splits a watch-desk request into research and writing, and asks which audience to use when the prompt says to ask.',
      tags: ['planning', 'delegation'],
      examples: [
        'Research the Northglass harbor fog schedule and write a one-paragraph briefing for the morning watch.',
        'Draft a launch note for the glass-buoy trial, but ask which audience it is for before you write.',
      ],
      inputModes: ['text/plain'],
      outputModes: ['text/plain'],
    },
  ],
  researcher: [
    {
      id: 'research-notes',
      name: 'Watch-sheet notes',
      description: 'Returns deterministic notes from the local Northglass watch sheets.',
      tags: ['research', 'notes'],
      examples: ['Northglass harbor fog schedule', 'East basin tide window'],
      inputModes: ['text/plain'],
      outputModes: ['text/plain'],
    },
  ],
  writer: [
    {
      id: 'brief-draft',
      name: 'Watch briefing',
      description: 'Turns research notes into a short briefing paragraph.',
      tags: ['writing', 'briefing'],
      examples: ['Write a one-paragraph morning briefing from the fog sheet.'],
      inputModes: ['text/plain'],
      outputModes: ['text/plain'],
    },
  ],
}

const profiles: Record<AgentId, { name: string; description: string }> = {
  planner: {
    name: 'Planner',
    description:
      'Local mock coordinator. Discovers the researcher and writer from their Agent Cards and delegates over A2A JSON-RPC.',
  },
  researcher: {
    name: 'Researcher',
    description: 'Local mock researcher. Answers from fixed Northglass watch sheets, with no live model.',
  },
  writer: {
    name: 'Writer',
    description: 'Local mock writer. Turns the supplied notes into one deterministic briefing paragraph.',
  },
}

export function agentCard(agentId: AgentId, origin: string) {
  const profile = profiles[agentId]
  return {
    name: profile.name,
    description: profile.description,
    version: '1.0.0',
    supportedInterfaces: [
      {
        url: `${origin}/agents/${agentId}/rpc`,
        protocolBinding: 'JSONRPC',
        protocolVersion: '1.0',
      },
    ],
    capabilities: {
      streaming: true,
    },
    defaultInputModes: ['text/plain'],
    defaultOutputModes: ['text/plain'],
    skills: skills[agentId],
  }
}
