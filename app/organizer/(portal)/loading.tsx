export default function OrganizerPortalLoading() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-pulse">
      <div className="space-y-2 pb-4 border-b border-white/10">
        <div className="h-3 w-24 rounded bg-white/10" />
        <div className="h-7 w-48 rounded-lg bg-white/10" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-24 rounded-2xl bg-white/[0.05] border border-white/10" />
        <div className="h-24 rounded-2xl bg-white/[0.05] border border-white/10" />
        <div className="h-24 rounded-2xl bg-white/[0.05] border border-white/10" />
      </div>
      <div className="h-56 rounded-2xl bg-white/[0.05] border border-white/10" />
    </div>
  );
}
