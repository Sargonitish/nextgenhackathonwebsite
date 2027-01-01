export default function AdminPanelLoading() {
  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-pulse">
      <div className="space-y-2 pb-4 border-b border-white/10">
        <div className="h-3 w-28 rounded bg-white/10" />
        <div className="h-7 w-56 rounded-lg bg-white/10" />
        <div className="h-4 w-80 max-w-full rounded bg-white/[0.06]" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-28 rounded-2xl bg-white/[0.05] border border-white/10" />
        <div className="h-28 rounded-2xl bg-white/[0.05] border border-white/10" />
        <div className="h-28 rounded-2xl bg-white/[0.05] border border-white/10" />
      </div>
      <div className="h-64 rounded-2xl bg-white/[0.05] border border-white/10" />
    </div>
  );
}
