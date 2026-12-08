import React, { useState } from 'react';
import { ChevronDown, Gift, HandCoins, Sparkles, Users } from 'lucide-react';

/**
 * Static guide for every Reward in the app: what exists, where it lives and
 * what conditions must be met. No balances or money logic - pure explanation,
 * shown at the top of the Reward Center.
 */
const REWARDS = [
  {
    id: 'center',
    icon: Gift,
    tone: 'text-violet-400',
    title: 'Reward Center',
    where: 'Profile → Reward (এই পেজ)',
    term: 'প্রতিদিন',
    who: 'User, SP, Agent, Host — সবার জন্য',
    summary: 'প্রতিদিন check-in ও ছোট টাস্ক পূরণ করে Coins নিন।',
    rules: [
      'প্রতিদিন check-in করুন — স্ট্রিক বাড়লে reward বাড়ে (৫০ → ৫০০ Coins)।',
      'Watch 10 মিনিট, ৩টি Gift পাঠান, ২ জনকে Follow করুন, ৩টি Game খেলুন।',
      'প্রতিটি টাস্ক দিনে একবার — Reward সরাসরি Main Balance-এ যায়।',
    ],
  },
  {
    id: 'commission',
    icon: HandCoins,
    tone: 'text-amber-400',
    title: 'Commission Reward',
    where: 'Salary / My Agent ট্যাব',
    term: '৩০ দিন মেয়াদ',
    who: 'শুধু SP ও Agent',
    summary: '৩০ দিন পর্যন্ত আপনার নেটওয়ার্কের daily Reward থেকে কমিশন।',
    rules: [
      'SP টায়ার: ৮ / ১৬ / ৩২ / ৬৪ / ১২৮ লাখ জমা হওয়া deposit।',
      'Agent টায়ার: ৬ / ১২ / ২৪ / ৪৮ / ৯৬ লাখ জমা হওয়া deposit।',
      'SP পায়: Agent-দের commission-এর ৫% + Host-দের Broad Reward claim-এর ১০%।',
      'Agent পায়: Host-দের Broad Reward claim-এর ১০%।',
      'মেয়াদ শেষ না হওয়া পর্যন্ত একটির বেশি নেওয়া যাবে না; ৩০ দিন শেষে জমা deposit-এর ৫% Diamond।',
    ],
  },
  {
    id: 'multiguest',
    icon: Users,
    tone: 'text-emerald-400',
    title: 'Multi-Guest Broad Reward',
    where: 'Wallet / Deposit ট্যাব',
    term: '১৫ দিন মেয়াদ',
    who: 'User, SP, Agent — সবার ID',
    summary: 'মাল্টিগেস্ট বোর্ডে সক্রিয় থেকে deposit-এর ওপর Diamond claim।',
    rules: [
      'শর্ত: কমপক্ষে ৫ মিনিট মাল্টিগেস্ট ভিডিও/অডিও বোর্ড, ২৪ ঘণ্টায় ৩ ঘণ্টা, এবং Gift/Lucky Diamond পাওয়া।',
      '২ লাখ deposit + ≥৩০০ Diamond gift → ৩,০০০ Diamond claim।',
      '৫ লাখ deposit + ≥৬০০ Diamond gift → ৭,০০০ Diamond claim।',
      '১০ লাখ deposit + ≥১,০০০ Diamond gift → ১৫,০০০ Diamond claim।',
      'মেয়াদ শেষ না হওয়া পর্যন্ত একটির বেশি নেওয়া যাবে না; ১৫ দিন শেষে জমা deposit-এর ৫% Diamond।',
    ],
  },
] as const;

export const RewardGuide: React.FC = () => {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section className="rounded-2xl bg-[#111420] border border-white/[0.08] p-4 space-y-3">
      <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-400" />
        <span>Reward Guide · সব Reward এক জায়গায়</span>
      </h2>

      <div className="space-y-2">
        {REWARDS.map((reward) => {
          const Icon = reward.icon;
          const open = openId === reward.id;
          return (
            <div key={reward.id} className="rounded-xl border border-white/[0.07] bg-white/[0.03]">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : reward.id)}
                aria-expanded={open}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              >
                <Icon className={`h-4 w-4 shrink-0 ${reward.tone}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-white">{reward.title}</span>
                  <span className="block truncate text-[10.5px] text-slate-400">
                    {reward.term} · {reward.who}
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>

              {open && (
                <div className="space-y-2 border-t border-white/[0.06] px-3 py-2.5">
                  <p className="text-[11px] text-slate-300">{reward.summary}</p>
                  <p className="text-[10.5px] text-slate-400">
                    <span className="font-semibold text-slate-300">কোথায়: </span>
                    {reward.where}
                  </p>
                  <ul className="space-y-1">
                    {reward.rules.map((rule) => (
                      <li key={rule} className="flex gap-1.5 text-[10.5px] leading-relaxed text-slate-300">
                        <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[10px] leading-relaxed text-slate-500">
        SP/Agent ট্র্যাকিং: আপনার অধীনস্থ Agent ও Host-দের Reward কার্যক্রম{' '}
        <span className="font-semibold text-slate-400">My Agent → Reward Tracking</span> সেকশনে দেখা যাবে।
      </p>
    </section>
  );
};
