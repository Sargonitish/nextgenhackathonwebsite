export interface TrackItem {
  _id?: string;
  title: string;
  description: string;
  detailedDescription?: string;
  problemStatements?: string;
  deliverables?: string;
  judgingCriteria?: string;
  prizeNote?: string;
  resources?: string;
  icon?: string;
}

export const DEFAULT_TRACKS: TrackItem[] = [
  {
    title: 'Autonomous Software Engineers',
    description: 'Agents that plan, write code, run unit tests, and resolve bugs end-to-end.',
    detailedDescription:
      'Design multi-step AI systems that can plan, invoke tools, verify their own outputs, and collaborate across complex software engineering workflows with minimal human intervention.',
    problemStatements:
      'Automated code review and self-healing CI/CD pipelines\nCampus academic advisor and personalized study agent\nMulti-agent research assistant with verifiable citations',
    deliverables:
      'Live working agent demo with observable tool-call trace\nPublic GitHub repository with setup instructions\n3-minute architecture and demo walkthrough',
    judgingCriteria:
      'Agent reliability and error recovery (30%)\nTechnical depth and orchestration design (30%)\nReal-world usability and live demo (25%)\nUI/UX clarity (15%)',
    prizeNote: 'Track Winner Bounty: ₹25,000 + Cloud API Credits',
    resources: 'Gemini API, LangGraph, Vercel AI SDK, Model Context Protocol (MCP)',
    icon: 'Bot',
  },
  {
    title: 'Decentralized Intelligence & Web3',
    description: 'Autonomous financial agents, smart contract auditing swarms, and on-chain solvers.',
    detailedDescription:
      'Architect resilient financial tools, fraud-detection pipelines, privacy-preserving identity verification, or decentralized security primitives.',
    problemStatements:
      'Real-time payment anomaly and phishing detector\nZero-knowledge credential verification for campus and KYC\nAutomated smart-contract vulnerability scanner',
    deliverables:
      'Deployed testnet contract or live sandboxed API demo\nThreat model and security architecture summary\nSource code repository and test suite',
    judgingCriteria:
      'Security and cryptographic soundness (35%)\nPracticality and adoption potential (25%)\nCode quality and test coverage (25%)\nPresentation (15%)',
    prizeNote: 'Track Winner Bounty: ₹25,000',
    resources: 'ethers.js, Foundry, Circom, WebAuthn / Passkeys API',
    icon: 'Shield',
  },
  {
    title: 'Local & Edge Machine Learning',
    description: 'Quantized neural networks, tiny models, and privacy-first local agents on consumer chips.',
    detailedDescription:
      'Build fast, offline-capable AI experiences that run directly in the browser or on edge hardware without shipping sensitive user data to the cloud.',
    problemStatements:
      'Offline-capable symptom triage for rural primary care\nLocal document and lab-report summarizer in regional languages\nReal-time edge vision quality inspection',
    deliverables:
      'Working local or browser-based inference prototype\nLatency and memory benchmark readout\nLive demo presentation',
    judgingCriteria:
      'Edge performance and memory efficiency (30%)\nPrivacy and offline reliability (30%)\nReal-world relevance (25%)\nDemo clarity (15%)',
    prizeNote: 'Track Winner Bounty: ₹20,000',
    resources: 'WebGPU, ONNX Runtime Web, TensorFlow.js, Llama.cpp',
    icon: 'Cpu',
  },
  {
    title: 'Physical & Cyber Hardware Systems',
    description: 'Autonomous robotics, embedded agents, sensor telemetry, and automation controllers.',
    detailedDescription:
      'Combine microcontrollers, sensor telemetry, and predictive optimization to make physical infrastructure smarter, safer, and more energy-efficient.',
    problemStatements:
      'Dynamic traffic-signal optimization using edge vision\nSmart campus micro-grid and solar load forecasting\nWaste-collection route optimization with bin telemetry',
    deliverables:
      'Hardware or simulator telemetry feed connected to a live dashboard\nSystem architecture diagram and latency metrics\nGitHub repository',
    judgingCriteria:
      'Measurable sustainability or automation impact (30%)\nHardware and telemetry integration (30%)\nScalability and cost efficiency (25%)\nDemo clarity (15%)',
    prizeNote: 'Track Winner Bounty: ₹20,000',
    resources: 'MQTT / WebSockets, ESP32 / Raspberry Pi Simulators, Leaflet / Mapbox',
    icon: 'Globe',
  },
];

export function slugifyTrackTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findTrackBySlug(
  tracks: TrackItem[],
  slug: string
): { track: TrackItem; index: number } | null {
  let normalizedSlug: string;
  try {
    normalizedSlug = decodeURIComponent(slug).toLowerCase().trim();
  } catch {
    return null;
  }
  const idx = tracks.findIndex(
    (t) =>
      slugifyTrackTitle(t.title) === normalizedSlug ||
      (t._id !== undefined && String(t._id).toLowerCase() === normalizedSlug)
  );
  if (idx === -1) return null;
  return { track: tracks[idx], index: idx };
}

export function parseTrackLines(text?: string): string[] {
  if (!text) return [];
  return text
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s*/, '').replace(/^\d+[\.\)]\s*/, '').trim())
    .filter((line) => line.length > 0);
}
