import React, { useEffect, useState } from 'react';
import { Gamepad2, Gift, Save, Sparkles } from 'lucide-react';
import {
  GfRemoteConfig,
  saveGfConfig,
  subscribeGfConfig,
} from '../../services/goldenFlowerService';
import { GF_DEFAULT_CONFIG } from '../../games/goldenFlower/engine';
import { AdminSharedProps, getThemeClasses } from './adminTypes';

export const AdminGamesTab: React.FC<AdminSharedProps> = ({ theme, currentUser, onToast }) => {
  const t = getThemeClasses(theme);
  const [gfConfig, setGfConfig] = useState<GfRemoteConfig>(GF_DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = subscribeGfConfig((cfg) => setGfConfig(cfg));
    return () => unsub();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveGfConfig(gfConfig);
      onToast('Game configuration saved', 'Golden Flower settings updated', 'success');
    } catch (err) {
      onToast('Failed to save', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`${t.card} p-4 space-y-4`}>
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
            <Gamepad2 className="w-4 h-4 text-emerald-400" />
            Golden Flower & Game Configuration
          </h3>
          <button onClick={handleSave} disabled={saving} className={t.btnPrimary}>
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Config'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className={`${t.subCard} p-3 flex items-center justify-between`}>
            <span className={t.textPrimary}>Game Enabled</span>
            <input
              type="checkbox"
              checked={gfConfig.enabled}
              onChange={(e) => setGfConfig({ ...gfConfig, enabled: e.target.checked })}
              className="accent-emerald-500"
            />
          </label>
          <div className={`${t.subCard} p-3`}>
            <p className={`text-[10px] mb-1 ${t.textSecondary}`}>Game Status</p>
            <p className={`text-xs font-semibold ${t.textPrimary}`}>
              {gfConfig.enabled ? 'Active' : 'Paused'}
            </p>
          </div>
          <div className={`${t.subCard} p-3`}>
            <label className={`text-[10px] mb-1 block ${t.textSecondary}`}>
              Round open time (seconds)
            </label>
            <input
              type="number"
              min={5}
              max={120}
              value={Math.round(gfConfig.openMs / 1000)}
              onChange={(e) =>
                setGfConfig({
                  ...gfConfig,
                  openMs: Math.max(5, Math.min(120, Number(e.target.value) || 0)) * 1000,
                })
              }
              className={t.input}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`${t.card} p-4 space-y-2`}>
          <h4 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
            <Gift className="w-4 h-4 text-pink-400" /> Gift Catalog & Animations
          </h4>
          <p className={`text-xs ${t.textSecondary}`}>
            Manage virtual gifts, animation tiers, and store items. All gift purchases are validated atomically via Firestore transactions.
          </p>
        </div>
        <div className={`${t.card} p-4 space-y-2`}>
          <h4 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
            <Sparkles className="w-4 h-4 text-amber-400" /> Levels & Rankings
          </h4>
          <p className={`text-xs ${t.textSecondary}`}>
            Levels follow milestones on cumulative coins gifted (10K → L2, 25K → L3, 60K → L4, 1,00,000 → L5, 6 Lakh → L6, 18 Lakh → L7, then +1 level per 20 Lakh); host/user rankings come from verified coin/diamond activity and live room engagement.
          </p>
        </div>
      </div>
    </div>
  );
};
