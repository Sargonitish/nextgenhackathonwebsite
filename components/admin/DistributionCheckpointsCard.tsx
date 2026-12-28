'use client';

import { useState, useEffect } from 'react';
import { Plus, Save, Trash2, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import type { DistributionCheckpoint } from '@/db/schema';
import { normalizeDistributionCheckpoints } from '@/lib/venueOps';

export default function DistributionCheckpointsCard({
  eventId,
  initialCheckpoints,
}: {
  eventId: string;
  initialCheckpoints?: DistributionCheckpoint[] | null;
}) {
  const [checkpoints, setCheckpoints] = useState<DistributionCheckpoint[]>(() =>
    normalizeDistributionCheckpoints(initialCheckpoints)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCheckpoints(normalizeDistributionCheckpoints(initialCheckpoints));
  }, [eventId, initialCheckpoints]);

  const handleAdd = () => {
    const idx = checkpoints.length + 1;
    setCheckpoints((prev) => [
      ...prev,
      {
        key: `checkpoint_${idx}`,
        label: `Distribution ${idx}`,
        mode: 'per_member',
        enabled: true,
      },
    ]);
  };

  const handleSave = async () => {
    if (!eventId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'distributionCheckpoints',
          data: checkpoints,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to save checkpoints');
        return;
      }
      toast.success('Meal & kit distribution checkpoints saved');
    } catch {
      toast.error('Network error while saving checkpoints');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl border border-white/10 bg-[#12121c] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-primary" />
            Meal, Snack &amp; Swag QR Checkpoints
          </h2>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Staff switch to these checkpoints on /checkin to redeem meals and welcome kits with zero duplicates.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Checkpoints'}
        </button>
      </div>

      <div className="space-y-2.5">
        {checkpoints.map((cp, idx) => (
          <div
            key={idx}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-white/10 bg-black/30 items-center"
          >
            <div className="sm:col-span-3">
              <input
                type="text"
                value={cp.key}
                onChange={(e) =>
                  setCheckpoints((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item))
                  )
                }
                placeholder="key"
                className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white text-xs"
              />
            </div>
            <div className="sm:col-span-4">
              <input
                type="text"
                value={cp.label}
                onChange={(e) =>
                  setCheckpoints((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                  )
                }
                placeholder="Display Label"
                className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white text-xs"
              />
            </div>
            <div className="sm:col-span-3 flex gap-1">
              {(['per_team', 'per_member'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    setCheckpoints((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, mode } : item))
                    )
                  }
                  className={`flex-1 py-1.5 rounded border text-[10px] font-bold uppercase cursor-pointer ${
                    cp.mode === mode
                      ? 'border-primary bg-primary/20 text-primary'
                      : 'border-white/10 bg-black/40 text-neutral-400'
                  }`}
                >
                  {mode === 'per_team' ? '1 / Team' : 'Per Member'}
                </button>
              ))}
            </div>
            <div className="sm:col-span-2 flex items-center justify-end gap-2">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-neutral-300">
                <input
                  type="checkbox"
                  checked={cp.enabled}
                  onChange={(e) =>
                    setCheckpoints((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, enabled: e.target.checked } : item
                      )
                    )
                  }
                  className="accent-orange-500"
                />
                On
              </label>
              <button
                type="button"
                onClick={() => setCheckpoints((prev) => prev.filter((_, i) => i !== idx))}
                aria-label={`Remove ${cp.label}`}
                className="p-1.5 rounded border border-red-500/30 bg-red-500/10 text-red-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleAdd}
        className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Checkpoint
      </button>
    </div>
  );
}
