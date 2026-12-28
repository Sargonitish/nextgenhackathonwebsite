'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  FileText,
  FolderGit2,
  Globe,
  Home,
  Loader2,
  RefreshCw,
  Search,
  Trophy,
  Video,
} from 'lucide-react';
import type { PublicProjectCard } from '@/lib/submissions';

interface ProjectsResponse {
  eventName: string;
  published: boolean;
  tracks: string[];
  projects: PublicProjectCard[];
}

export default function PublicProjectsShowcasePage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [data, setData] = useState<ProjectsResponse | null>(null);
  const [selectedTrack, setSelectedTrack] = useState('all');
  const [search, setSearch] = useState('');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/public/projects', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(
          (typeof json?.error === 'string' && json.error) ||
            `Failed to load project gallery (HTTP ${res.status})`
        );
        return;
      }
      setData(json as ProjectsResponse);
    } catch {
      setLoadError('Network error while loading the project gallery. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const filteredProjects = useMemo(() => {
    const items = data?.projects || [];
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      if (selectedTrack !== 'all' && p.track !== selectedTrack) return false;
      if (!q) return true;
      return (
        p.projectTitle.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [data?.projects, selectedTrack, search]);

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {data?.eventName || 'HackX 2026'} {'//'} Project Gallery
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
              Built at {data?.eventName || 'HackX'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/results"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              Results
            </Link>
            <Link
              href="/submit"
              className="min-h-[40px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              Submit Project
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="border border-rule bg-[#12141C] p-12 flex items-center justify-center gap-3 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
            <span>Loading project gallery...</span>
          </div>
        ) : loadError ? (
          <section
            role="alert"
            className="border border-red-500/40 bg-red-500/10 p-8 text-center space-y-4"
          >
            <div className="w-12 h-12 mx-auto border border-red-500/40 bg-red-500/10 flex items-center justify-center text-red-300">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold text-offwhite">
              Could Not Load Project Gallery
            </h2>
            <p className="font-mono text-xs text-offwhite/80 max-w-md mx-auto">{loadError}</p>
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadProjects}
                className="min-h-[42px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </section>
        ) : !data?.published ? (
          <section className="border border-rule bg-[#12141C] p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold">Showcase Opens After Judging</h2>
            <p className="font-mono text-xs text-offwhite/70 max-w-md mx-auto">
              Submitted projects will appear here once the organizing committee publishes the public showcase gallery.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                href="/submit"
                className="min-h-[42px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center"
              >
                Participant Submission
              </Link>
              <Link
                href="/live"
                className="min-h-[42px] px-4 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center"
              >
                Live Stage
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTrack('all')}
                  className={`px-3 py-1.5 font-mono text-xs border cursor-pointer ${
                    selectedTrack === 'all'
                      ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                      : 'border-rule bg-[#12141C] text-offwhite/75 hover:border-offwhite/40'
                  }`}
                >
                  All Tracks ({data.projects.length})
                </button>
                {(data.tracks || []).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTrack(t)}
                    className={`px-3 py-1.5 font-mono text-xs border cursor-pointer ${
                      selectedTrack === t
                        ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                        : 'border-rule bg-[#12141C] text-offwhite/75 hover:border-offwhite/40'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search project, team, stack..."
                  className="w-full pl-9 pr-3 py-2 bg-[#12141C] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-offwhite/65">
                No matching finalized projects found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredProjects.map((project) => (
                  <article
                    key={project.id}
                    className="border border-rule bg-[#12141C] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border border-signal/40 bg-signal/10 text-signal font-bold">
                          {project.track}
                        </span>
                        <span className="font-mono text-[11px] text-offwhite/55">
                          {project.teamName} ({project.teamId})
                        </span>
                      </div>

                      <div>
                        <h2 className="font-display text-xl font-bold text-offwhite">
                          {project.projectTitle}
                        </h2>
                        {project.tagline && (
                          <p className="font-mono text-xs text-offwhite/80 mt-1">
                            {project.tagline}
                          </p>
                        )}
                      </div>

                      {project.description && (
                        <p className="text-xs text-offwhite/70 leading-relaxed line-clamp-4 whitespace-pre-line">
                          {project.description}
                        </p>
                      )}

                      {project.techStack.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {project.techStack.map((tech) => (
                            <span
                              key={tech}
                              className="px-2 py-0.5 border border-rule bg-[#0A0B0F] font-mono text-[10px] text-offwhite/75"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-rule font-mono text-xs">
                      {project.repoUrl && (
                        <a
                          href={project.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                        >
                          <FolderGit2 className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                          Repo
                        </a>
                      )}
                      {project.demoUrl && (
                        <a
                          href={project.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                        >
                          <Globe className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                          Demo
                        </a>
                      )}
                      {project.videoUrl && (
                        <a
                          href={project.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                          Video
                        </a>
                      )}
                      {project.deckUrl && (
                        <a
                          href={project.deckUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                          Slides
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
