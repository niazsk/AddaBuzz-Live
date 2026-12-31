import React, { useState } from 'react';
import { Mic, Radio, Users, Video, X, LayoutGrid, PencilLine, LayoutGrid as LayoutGridIcon, ShieldCheck, ShieldAlert } from 'lucide-react';
import { RoomCategory, RoomMode } from '../../types/app';
import { ROOM_CATEGORIES } from '../../data/previewData';

interface GoLiveModalProps {
  open: boolean;
  onClose: () => void;
  onStartLiveRoom: (payload: {
    title: string;
    description: string;
    category: Exclude<RoomCategory, 'All'>;
    mode: RoomMode;
    isPrivateFollowersOnly: boolean;
  }) => void;
}

const SEAT_OPTIONS = [7, 15, 24] as const;

type PreviewState = 'idle' | 'starting' | 'ready' | 'error';
type SetupTab = 'format' | 'details' | 'access';

const SETUP_TABS: { id: SetupTab; label: string; icon: typeof LayoutGridIcon }[] = [
  { id: 'format', label: 'Format', icon: LayoutGridIcon },
  { id: 'details', label: 'Details', icon: PencilLine },
  { id: 'access', label: 'Access', icon: ShieldCheck },
];

interface ToggleRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  hint,
  checked,
  onChange,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors disabled:opacity-45"
  >
    <span className="min-w-0">
      <span className="block text-xs font-medium text-slate-200">{label}</span>
      {hint && <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">{hint}</span>}
    </span>
    <span
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-violet-600' : 'bg-[var(--bg-surface)]/15'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-[var(--bg-surface)] shadow-sm transition-all ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </span>
  </button>
);

export const GoLiveModal: React.FC<GoLiveModalProps> = ({
  open,
  onClose,
  onStartLiveRoom,
}) => {
  const [mode, setMode] = useState<RoomMode>('MULTI_GUEST');
  const [category, setCategory] = useState<Exclude<RoomCategory, 'All'>>('Music');
  const [setupTab, setSetupTab] = useState<SetupTab>('format');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white/95 rounded-2xl w-full max-w-md p-8 transform overflow-hidden opacity-0 animate-in fade-in-0 pt-6 pb-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 rounded-full bg-black/10 p-2 hover:bg-black/20 transition-colors"
        >
          <X className="w-5 h-5 text-black" aria-label="Close" />
        </button>

        <h2 className="text-xl font-semibold text-slate-900 mb-6 text-center">
          Go Live
        </h2>

        {/* Format Tab */}
        {setupTab === 'format' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Title
              </label>
              <input
                type="text"
                placeholder="Live room title"
                className="w-full rounded border border-slate-300 px-3 py-2 focus outline-none focus-border-sky-500"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Description
              </label>
              <textarea
                placeholder="Describe your live room"
                className="w-full rounded border border-slate-300 px-3 py-2 focus outline-none focus-border-sky-500 resize-h"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                rows={3}
              ></textarea>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Category
              </label>
              <select
                className="w-full rounded border border-slate-300 px-3 py-2 focus outline-none focus-border-sky-500"
                value={category}
                onChange={(e) => setCategory(e.target.value as Exclude<RoomCategory, 'All'>)}
              >
                <option value="Music">Music</option>
                <option value="Gaming">Gaming</option>
                <option value="Art">Art</option>
                <option value="Education">Education</option>
                <option value=" Fitness">Fitness</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Mode
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="MULTI_GUEST"
                    checked={mode === 'MULTI_GUEST'}
                    onChange={() => setMode('MULTI_GUEST')}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Multi-Guest (up to 4)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value="SOLO"
                    checked={mode === 'SOLO'}
                    onChange={() => setMode('SOLO')}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Solo</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Private (Followers Only)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                />
                <span className="text-sm">Go live only for your followers</span>
              </label>
            </div>
          </div>
        )}

        {/* Details Tab */}
        {setupTab === 'details' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Room Duration
              </label>
              <p className="text-sm text-slate-500">Rooms end automatically after 4 hours</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Audience Type
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="audience"
                    value="public"
                    checked={true}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Public - anyone can join</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="audience"
                    value="private"
                    checked={false}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Private - room link required</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Audience Capacity
              </label>
              <p className="text-sm text-slate-500">
                Maximum {mode === 'MULTI_GUEST' ? 4 : 1} guests per room
              </p>
            </div>
          </div>
        )}

        {/* Access Tab */}
        {setupTab === 'access' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Stage Access
              </label>
              <p className="text-sm text-slate-500">
                Guests can request seats, host approves
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Chat Settings
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={true}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Allow public chat</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => {}}
                    className="rounded border border-slate-300 bg-[var(--bg-surface)]/50 hover:bg-sky-500"
                  />
                  <span className="text-sm">Disable chat</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Moderation
              </label>
              <p className="text-sm text-slate-500">
                Host can approve/remove seats, mute guests, and end the room
              </p>
            </div>
          </div>
        )}

        <div className="mt-8 pt-8 border-t border-slate-200 flex flex-col gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 rounded-md border border-slate-300 text-sm text-slate-600 hover:text-white hover:bg-sky-600 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartLiveRoom({
                title: formTitle,
                description: formDescription,
                category: category as Exclude<RoomCategory, 'All'>,
                mode,
                isPrivateFollowersOnly: isPrivate,
              });
            }}
            className="flex-1 py-2 rounded-md bg-sky-600 text-white font-medium transition-colors hover:bg-sky-500"
            disabled={!formTitle}
          >
            Start Live Room
          </button>
        </div>
      </div>
    </div>
  );
};
