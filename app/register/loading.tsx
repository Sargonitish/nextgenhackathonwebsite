export default function RegisterLoading() {
  return (
    <div className="min-h-screen bg-[#0A0B0F] px-4 py-16">
      <div className="max-w-3xl mx-auto space-y-6 animate-pulse">
        <div className="space-y-3">
          <div className="h-4 w-32 rounded bg-white/10" />
          <div className="h-9 w-72 rounded-lg bg-white/10" />
          <div className="h-4 w-96 max-w-full rounded bg-white/[0.06]" />
        </div>
        <div className="h-12 rounded-xl bg-white/[0.05] border border-white/10" />
        <div className="h-96 rounded-2xl bg-white/[0.05] border border-white/10" />
      </div>
    </div>
  );
}
