'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import ScrambleText from '@/components/shared/ScrambleText';
import {
  Bot,
  Shield,
  Activity,
  Cpu,
  Globe,
  Code,
  Database,
  Smartphone,
  X,
  ArrowRight,
  Trophy,
  CheckSquare,
  Layers,
  Wrench,
} from 'lucide-react';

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

const DEFAULT_TRACKS: TrackItem[] = [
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

function TrackIcon({ name, className }: { name?: string; className?: string }) {
  switch (name) {
    case 'Bot':
      return <Bot className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'Activity':
      return <Activity className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'Database':
      return <Database className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Code':
    default:
      return <Code className={className} />;
  }
}

function parseLines(text?: string): string[] {
  if (!text) return [];
  return text
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s*/, '').replace(/^\d+[\.\)]\s*/, '').trim())
    .filter((line) => line.length > 0);
}

export default function Tracks({ tracks = [] }: { tracks: TrackItem[] }) {
  const [selected, setSelected] = useState<{ track: TrackItem; num: string } | null>(null);

  const displayTracks: TrackItem[] = tracks.length > 0 ? tracks : DEFAULT_TRACKS;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelected(null);
      }
    }
    if (selected) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [selected]);

  const problemList = parseLines(selected?.track.problemStatements);
  const deliverableList = parseLines(selected?.track.deliverables);
  const criteriaList = parseLines(selected?.track.judgingCriteria);

  return (
    <section id="tracks" className="py-16 sm:py-20 max-w-[1280px] mx-auto px-4 sm:px-8 border-t border-line relative z-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Sticky Column Heading */}
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <h2 className="font-display font-black text-3xl sm:text-4xl text-offwhite tracking-tight">
            Innovation Tracks
          </h2>
          <p className="mt-3 font-mono text-xs sm:text-sm text-offwhite/70 leading-relaxed max-w-xs">
            Choose a technical domain engineered for runnable prototypes, live demos, and systems depth. Click any track to view full specifications.
          </p>
        </div>

        {/* Right Column: Interactive Numbered Rows List */}
        <div className="lg:col-span-8 border-t border-b border-line divide-y divide-line">
          {displayTracks.map((track, idx) => {
            const trackNum = String(idx + 1).padStart(2, '0');
            return (
              <button
                type="button"
                key={track._id || idx}
                onClick={() => setSelected({ track, num: trackNum })}
                aria-label={`View detailed specification for ${track.title}`}
                className="w-full text-left group py-7 sm:py-9 px-2 sm:px-5 transition-colors duration-200 hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow flex items-center justify-between gap-4 sm:gap-6 cursor-pointer"
              >
                {/* Left: Track Number */}
                <div className="font-display font-black text-3xl sm:text-5xl text-offwhite/60 group-hover:text-yellow transition-colors shrink-0">
                  <ScrambleText text={trackNum} trigger="hover" durationMs={320} />
                </div>

                {/* Middle: Title & Description */}
                <div className="flex-1 pr-2 sm:pr-4">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="font-display font-bold text-xl sm:text-2xl text-offwhite group-hover:text-yellow transition-colors">
                      <ScrambleText text={track.title} trigger="hover" durationMs={380} />
                    </h3>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-line text-offwhite/60 group-hover:border-yellow/60 group-hover:text-yellow transition-colors">
                      [ View Spec ]
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs sm:text-sm text-offwhite/75 leading-relaxed max-w-2xl">
                    {track.description}
                  </p>
                </div>

                {/* Right: Sliding Arrow */}
                <div
                  aria-hidden="true"
                  className="font-mono text-2xl text-offwhite/65 group-hover:text-yellow group-hover:translate-x-2 transition-[color,transform] duration-200 shrink-0"
                >
                  →
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Blueprint Track Specification Modal */}
      {selected && (
        <div
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="track-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy/95 backdrop-blur-md animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full max-h-[90vh] flex flex-col border border-yellow bg-navy shadow-hard overflow-hidden font-mono"
          >
            {/* Modal Window Title Bar */}
            <div className="px-4 sm:px-6 py-3 border-b border-line bg-[#0c223f] flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 bg-yellow animate-pulse motion-reduce:animate-none" />
                <TrackIcon name={selected.track.icon} className="w-4 h-4 text-yellow" />
                <span className="text-yellow font-bold uppercase tracking-wider">
                  Track Spec // {selected.num}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-offwhite/80 hover:text-yellow transition-colors flex items-center gap-1.5 uppercase text-[11px] font-bold cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close (Esc)</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 sm:p-7 overflow-y-auto space-y-6">
              {/* Header */}
              <div>
                <h3
                  id="track-modal-title"
                  className="font-display font-black text-2xl sm:text-3xl text-offwhite tracking-tight"
                >
                  {selected.track.title}
                </h3>
                {selected.track.prizeNote && (
                  <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 border border-yellow/50 bg-yellow/10 text-yellow text-xs font-bold uppercase tracking-wider">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span>{selected.track.prizeNote}</span>
                  </div>
                )}
              </div>

              {/* Overview */}
              <div className="border-t border-line pt-4">
                <div className="text-[11px] text-yellow uppercase tracking-widest font-bold mb-2">
                  // Track Overview
                </div>
                <p className="text-xs sm:text-sm text-offwhite/85 leading-relaxed whitespace-pre-line">
                  {selected.track.detailedDescription?.trim() || selected.track.description}
                </p>
              </div>

              {/* Problem Statements */}
              {problemList.length > 0 && (
                <div className="border-t border-line pt-4">
                  <div className="text-[11px] text-yellow uppercase tracking-widest font-bold mb-3 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Problem Statements &amp; Focus Areas</span>
                  </div>
                  <div className="border border-line divide-y divide-line bg-[#0c223f]/60">
                    {problemList.map((item, i) => (
                      <div key={i} className="p-3 sm:p-3.5 flex items-start gap-3 text-xs sm:text-sm">
                        <span className="text-yellow font-bold shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="text-offwhite/85 leading-relaxed">{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Deliverables & Judging Criteria 2-Column Grid */}
              {(deliverableList.length > 0 || criteriaList.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-line pt-4">
                  {deliverableList.length > 0 && (
                    <div className="border border-line p-4 bg-[#0c223f]/40">
                      <div className="text-[11px] text-yellow uppercase tracking-widest font-bold mb-2.5 flex items-center gap-1.5">
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Expected Deliverables</span>
                      </div>
                      <ul className="space-y-2 text-xs text-offwhite/80">
                        {deliverableList.map((item, i) => (
                          <li key={i} className="flex items-start gap-2 leading-relaxed">
                            <span className="text-yellow font-bold" aria-hidden="true">&gt;</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {criteriaList.length > 0 && (
                    <div className="border border-line p-4 bg-[#0c223f]/40">
                      <div className="text-[11px] text-yellow uppercase tracking-widest font-bold mb-2.5">
                        // Judging Criteria
                      </div>
                      <ul className="space-y-2 text-xs text-offwhite/80">
                        {criteriaList.map((item, i) => (
                          <li key={i} className="flex items-start gap-2 leading-relaxed">
                            <span className="text-yellow font-bold" aria-hidden="true">&gt;</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Starter Resources */}
              {selected.track.resources && selected.track.resources.trim().length > 0 && (
                <div className="border border-line p-4 bg-[#0c223f]/50">
                  <div className="text-[11px] text-yellow uppercase tracking-widest font-bold mb-1.5 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Recommended Stack &amp; Resources</span>
                  </div>
                  <p className="text-xs text-offwhite/80 leading-relaxed whitespace-pre-line">
                    {selected.track.resources}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-[#0c223f] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shrink-0">
              <span className="text-[10px] text-offwhite/65 tracking-widest uppercase">
                Press Esc to dismiss
              </span>
              <Link
                href="/register"
                className="px-4 py-2 bg-yellow text-navy font-bold uppercase tracking-wider text-xs inline-flex items-center gap-2 hover:opacity-90 transition-opacity shadow-[3px_3px_0_rgba(242,239,230,0.25)]"
              >
                <span>Register for This Track</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
