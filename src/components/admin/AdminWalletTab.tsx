import React, { useMemo, useState } from 'react';
import { Coins, Gem, RefreshCw, Search, Send, ShieldCheck, UserRound, Wallet } from 'lucide-react';
import { adminAdjustWallet } from '../../lib/firestoreService';
import { AdminSharedProps, getThemeClasses } from './adminTypes';

export const AdminWalletTab: React.FC<AdminSharedProps> = ({
  theme,
  currentUser,
  users,
  wallets,
  transactions,
  onToast,
  onConfirm,
}) => {
  const t = getThemeClasses(theme);
  const [txFilter, setTxFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [search, setSearch] = useState('');
  const [targetUid, setTargetUid] = useState('');
  const [currency, setCurrency] = useState<'COIN' | 'DIAMOND' | 'AGENT_POINT'>('COIN');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'ADD' | 'REMOVE'>('ADD');
  const [reason, setReason] = useState('');

  const totals = useMemo(() => {
    return {
      coins: wallets.reduce((s, w) => s + (w.coinBalance || 0), 0),
      tradingCoins: wallets.reduce((s, w) => s + (w.tradingCoinBalance || 0), 0),
      agentPoints: wallets.reduce((s, w) => s + (w.tradingCoinBalance || 0), 0),
      diamonds: wallets.reduce((s, w) => s + (w.diamondBalance || 0), 0),
    };
  }, [wallets]);

  const targetUser = users.find(
    (u) => u.uid === targetUid.trim() || u.username === targetUid.trim()
  );

  const filteredTx = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            tx.counterparty?.toLowerCase().includes(q) ||
            tx.reason?.toLowerCase().includes(q) ||
            tx.transactionId?.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 50);
  }, [transactions, search]);

  const handleManualAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[AdminWallet] handleManualAdjust called', { targetUid, amount, currency, reason });
    const raw = Math.abs(Number(String(amount).trim()));
    const num = direction === 'REMOVE' ? -raw : raw;
    if (!targetUid.trim()) {
      onToast('Invalid input', 'Target UID is empty.', 'warning');
      return;
    }
    if (!Number.isFinite(num) || num === 0) {
      onToast('Invalid input', `Amount "${amount}" is not a valid non-zero number.`, 'warning');
      return;
    }
    const targetUser = users.find((u) => u.uid === targetUid.trim() || u.username === targetUid.trim());
    const resolvedUid = targetUser?.uid || targetUid.trim();
    onConfirm({
      title: 'Confirm Wallet Adjustment',
      body: `Adjust ${num > 0 ? `+${num}` : num} ${currency} for ${targetUser ? `@${targetUser.username}` : resolvedUid}? Reason: ${reason || 'Admin adjustment'}`,
      confirmLabel: 'Apply Adjustment',
      danger: num < 0,
      run: async () => {
        await adminAdjustWallet(
          currentUser!,
          resolvedUid,
          currency === 'COIN' ? 'COIN' : 'DIAMOND',
          num >= 0 ? 'CREDIT' : 'DEBIT',
          Math.abs(num),
          reason || 'Super Admin manual adjustment'
        );
        onToast('Wallet adjusted', `${num} ${currency} applied`, 'success');
        setAmount('');
        setReason('');
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Economy Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${t.card} p-4`}>
          <p className={`text-[11px] ${t.textSecondary} flex items-center gap-1.5`}>
            <Coins className="w-3.5 h-3.5 text-amber-400" /> Main Coin Balance
          </p>
          <p className={`text-xl font-bold mt-1.5 ${t.textPrimary}`}>{totals.coins.toLocaleString()}</p>
        </div>
        <div className={`${t.card} p-4`}>
          <p className={`text-[11px] ${t.textSecondary} flex items-center gap-1.5`}>
            <RefreshCw className="w-3.5 h-3.5 text-teal-400" /> Trading Coin Balance
          </p>
          <p className={`text-xl font-bold mt-1.5 ${t.textPrimary}`}>{totals.tradingCoins.toLocaleString()}</p>
        </div>
        <div className={`${t.card} p-4`}>
          <p className={`text-[11px] ${t.textSecondary} flex items-center gap-1.5`}>
            <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Agent Point Trading
          </p>
          <p className={`text-xl font-bold mt-1.5 ${t.textPrimary}`}>{totals.agentPoints.toLocaleString()}</p>
        </div>
        <div className={`${t.card} p-4`}>
          <p className={`text-[11px] ${t.textSecondary} flex items-center gap-1.5`}>
            <Gem className="w-3.5 h-3.5 text-cyan-400" /> Diamond Balance
          </p>
          <p className={`text-xl font-bold mt-1.5 ${t.textPrimary}`}>{totals.diamonds.toLocaleString()}</p>
        </div>
      </div>

      {/* Manual Adjustment + Policy Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={handleManualAdjust}
          className={`${t.card} relative overflow-hidden p-4 lg:col-span-2 space-y-4`}
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-500/10 blur-3xl" />

          <div className="relative space-y-1">
            <h3 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
                <Wallet className="h-4 w-4 text-emerald-400" />
              </span>
              Manual Wallet Adjustment
            </h3>
            <p className={`text-[11px] ${t.textSecondary}`}>
              Add or remove coins or diamonds from a user's wallet. Nothing changes until you
              confirm on the next screen.
            </p>
          </div>

          {/* Target account */}
          <div className="relative space-y-1.5">
            <label className={`text-[10px] font-semibold uppercase tracking-wider ${t.textMuted}`}>
              1. Choose a user
            </label>
            <div className="relative">
              <UserRound className={`absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${t.textMuted}`} />
              <input
                type="text"
                value={targetUid}
                onChange={(e) => setTargetUid(e.target.value)}
                placeholder="Type UID or username"
                className={`${t.input} pl-8`}
              />
            </div>
            {targetUid.trim() && (
              <p className={`text-[10px] ${targetUser ? 'text-emerald-400' : 'text-amber-400'}`}>
                {targetUser
                  ? `Found: @${targetUser.username} · ${targetUser.platformId}`
                  : 'No match found here - the UID you typed will be used.'}
              </p>
            )}
          </div>

          {/* Action + currency */}
          <div className="space-y-2">
            <label className={`text-[10px] font-semibold uppercase tracking-wider ${t.textMuted}`}>
              2. What should happen?
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setDirection('ADD')}
                className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition-colors ${
                  direction === 'ADD'
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                    : `border-transparent ${t.textSecondary} hover:bg-white/[0.04]`
                }`}
              >
                + Add
              </button>
              <button
                type="button"
                onClick={() => setDirection('REMOVE')}
                className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition-colors ${
                  direction === 'REMOVE'
                    ? 'border-rose-400/40 bg-rose-500/20 text-rose-300'
                    : `border-transparent ${t.textSecondary} hover:bg-white/[0.04]`
                }`}
              >
                − Remove
              </button>
            </div>
            <div className={`grid grid-cols-2 gap-1.5 rounded-xl border p-1 ${t.border}`}>
              {[
                { id: 'COIN' as const, label: 'Coins', Icon: Coins },
                { id: 'DIAMOND' as const, label: 'Diamonds', Icon: Gem },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCurrency(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors ${
                    currency === id
                      ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30'
                      : `${t.textSecondary} hover:bg-white/[0.04]`
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <label className={`text-[10px] font-semibold uppercase tracking-wider ${t.textMuted}`}>
              3. How many {currency === 'COIN' ? 'coins' : 'diamonds'}?
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 5000"
                className={`${t.input} pr-14`}
              />
              <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase ${t.textMuted}`}>
                {currency === 'COIN' ? 'Coin' : '💎'}
              </span>
            </div>
            <p className={`text-[10px] ${t.textSecondary}`}>
              Just type the number - Add or Remove above decides the direction.
            </p>
          </div>

          <button type="submit" className={`${t.btnPrimary} w-full h-10 justify-center gap-2`}>
            <Send className="h-3.5 w-3.5" />
            Review &amp; Apply
          </button>
        </form>

        <div className={`${t.card} p-4 space-y-2 text-xs`}>
          <h3 className={`text-sm font-bold flex items-center gap-1.5 ${t.textPrimary}`}>
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Economy Rules (Server-Enforced)
          </h3>
          <p className={t.textSecondary}>• Coin → Diamond: 1,000 Coins = 300 Diamonds</p>
          <p className={t.textSecondary}>• Diamond → Agent Point: Backend-configured deduction</p>
          <p className={t.textSecondary}>• Super Agent: Point Wallet only (no Diamonds)</p>
          <p className={t.textSecondary}>• Agent: Main Coin + Point Trading (no Diamonds)</p>
        </div>
      </div>

      {/* Transaction History */}
      <div className={`${t.card} overflow-hidden`}>
        <div className={`p-3.5 border-b ${t.border} flex flex-wrap items-center justify-between gap-2.5`}>
          <div className="relative flex-1 min-w-[200px]">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${t.textMuted}`} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transactions by UID, type, or ID..."
              className={`${t.input} pl-8`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setTxFilter(st)}
                className={txFilter === st ? t.btnPrimary : t.btnGhost}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={t.tableHead}>
                <th className="py-2.5 px-4 font-semibold">ID</th>
                <th className="py-2.5 px-4 font-semibold">UID</th>
                <th className="py-2.5 px-4 font-semibold">Type</th>
                <th className="py-2.5 px-4 font-semibold">Amount</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody>
              {filteredTx.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`py-8 text-center ${t.textMuted}`}>
                    No transactions found.
                  </td>
                </tr>
              ) : (
                filteredTx.map((tx) => (
                  <tr key={tx.transactionId} className={t.tableRow}>
                    <td className={`py-2.5 px-4 font-mono text-[10px] ${t.textMuted}`}>{tx.transactionId.slice(0, 10)}</td>
                    <td className={`py-2.5 px-4 font-mono text-[10px] ${t.textSecondary}`}>{tx.counterparty || 'System'}</td>
                    <td className={`py-2.5 px-4 font-semibold ${t.textPrimary}`}>{tx.direction}</td>
                    <td className={`py-2.5 px-4 font-bold ${tx.direction === 'CREDIT' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {tx.amount} {tx.currency}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/5">
                        {tx.reason}
                      </span>
                    </td>
                    <td className={`py-2.5 px-4 ${t.textMuted}`}>
                      {tx.timestampLabel || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
