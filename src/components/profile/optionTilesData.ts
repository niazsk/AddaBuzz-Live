export type OptionKey =
  | "reward"
  | "rank"
  | "level"
  | "games"
  | "invite"
  | "wallet"
  | "deposit"
  | "store"
  | "my_agency"
  | "coins_trading"
  | "my_host"
  | "agent_list"
  | "invite_agent"
  | "agent_ranking";

export interface OptionTileSpec {
  key: OptionKey;
  label: string;
  section: "top" | "wallet_store" | "agent_management";
  lightTileBg: string;
  darkTileBg: string;
  glossTopGradient: string;
  glossBottomGradient: string;
  glowColor: string;
}

// Note: "my_reward" is intentionally removed.
export const OPTION_TILES: OptionTileSpec[] = [
  // Top Grid (5 items)
  {
    key: "reward",
    label: "Reward",
    section: "top",
    lightTileBg: "linear-gradient(180deg, #FFF1EC 0%, #FFE4DC 100%)",
    darkTileBg: "linear-gradient(180deg, #2A1D1B 0%, #211615 100%)",
    glossTopGradient: "linear-gradient(145deg, #FF9E7D 0%, #FF6B4A 55%, #E64A2E 100%)",
    glossBottomGradient: "linear-gradient(180deg, #FFC857 0%, #FF9800 100%)",
    glowColor: "rgba(255, 107, 74, 0.35)",
  },
  {
    key: "rank",
    label: "Rank",
    section: "top",
    lightTileBg: "linear-gradient(180deg, #FFF8E6 0%, #FFEFCA 100%)",
    darkTileBg: "linear-gradient(180deg, #2B2416 0%, #201A0F 100%)",
    glossTopGradient: "linear-gradient(145deg, #FFE082 0%, #FFC107 55%, #FF8F00 100%)",
    glossBottomGradient: "linear-gradient(180deg, #FFD54F 0%, #FFA000 100%)",
    glowColor: "rgba(255, 193, 7, 0.35)",
  },
  {
    key: "level",
    label: "Level",
    section: "top",
    lightTileBg: "linear-gradient(180deg, #ECFDF5 0%, #D1FAE5 100%)",
    darkTileBg: "linear-gradient(180deg, #162922 0%, #101E19 100%)",
    glossTopGradient: "linear-gradient(145deg, #6EE7B7 0%, #10B981 55%, #047857 100%)",
    glossBottomGradient: "linear-gradient(180deg, #A7F3D0 0%, #059669 100%)",
    glowColor: "rgba(16, 185, 129, 0.35)",
  },
  {
    key: "games",
    label: "Games",
    section: "top",
    lightTileBg: "linear-gradient(180deg, #ECFEFF 0%, #CFFAFE 100%)",
    darkTileBg: "linear-gradient(180deg, #15262B 0%, #0F1C20 100%)",
    glossTopGradient: "linear-gradient(145deg, #67E8F9 0%, #06B6D4 55%, #0E7490 100%)",
    glossBottomGradient: "linear-gradient(180deg, #A5F3FC 0%, #0891B2 100%)",
    glowColor: "rgba(6, 182, 212, 0.35)",
  },
  {
    key: "invite",
    label: "Invite",
    section: "top",
    lightTileBg: "linear-gradient(180deg, #F0FDFA 0%, #CCFBF1 100%)",
    darkTileBg: "linear-gradient(180deg, #142826 0%, #0E1D1C 100%)",
    glossTopGradient: "linear-gradient(145deg, #5EEAD4 0%, #14B8A6 55%, #0F766E 100%)",
    glossBottomGradient: "linear-gradient(180deg, #99F6E4 0%, #0D9488 100%)",
    glowColor: "rgba(20, 184, 166, 0.35)",
  },

  // WALLET & STORE (4 items)
  {
    key: "wallet",
    label: "Wallet",
    section: "wallet_store",
    lightTileBg: "linear-gradient(180deg, #FFF7ED 0%, #FFEDD5 100%)",
    darkTileBg: "linear-gradient(180deg, #2B2016 0%, #20170F 100%)",
    glossTopGradient: "linear-gradient(145deg, #FDBA74 0%, #F97316 55%, #C2410C 100%)",
    glossBottomGradient: "linear-gradient(180deg, #FED7AA 0%, #EA580C 100%)",
    glowColor: "rgba(249, 115, 22, 0.35)",
  },
  {
    key: "deposit",
    label: "Deposit",
    section: "wallet_store",
    lightTileBg: "linear-gradient(180deg, #F0F9FF 0%, #E0F2FE 100%)",
    darkTileBg: "linear-gradient(180deg, #15232E 0%, #0F1922 100%)",
    glossTopGradient: "linear-gradient(145deg, #7DD3FC 0%, #0EA5E9 55%, #0369A1 100%)",
    glossBottomGradient: "linear-gradient(180deg, #BAE6FD 0%, #0284C7 100%)",
    glowColor: "rgba(14, 165, 233, 0.35)",
  },
  {
    key: "store",
    label: "Store",
    section: "wallet_store",
    lightTileBg: "linear-gradient(180deg, #EEF2FF 0%, #E0E7FF 100%)",
    darkTileBg: "linear-gradient(180deg, #191D30 0%, #121524 100%)",
    glossTopGradient: "linear-gradient(145deg, #93C5FD 0%, #4F46E5 55%, #3730A3 100%)",
    glossBottomGradient: "linear-gradient(180deg, #C7D2FE 0%, #4338CA 100%)",
    glowColor: "rgba(79, 70, 229, 0.35)",
  },
  {
    key: "my_agency",
    label: "My Agency",
    section: "wallet_store",
    lightTileBg: "linear-gradient(180deg, #ECFDF5 0%, #D1FAE5 100%)",
    darkTileBg: "linear-gradient(180deg, #152822 0%, #0F1D18 100%)",
    glossTopGradient: "linear-gradient(145deg, #6EE7B7 0%, #0D9488 55%, #115E59 100%)",
    glossBottomGradient: "linear-gradient(180deg, #A7F3D0 0%, #0F766E 100%)",
    glowColor: "rgba(13, 148, 136, 0.35)",
  },

  // AGENT MANAGEMENT (5 items)
  {
    key: "coins_trading",
    label: "Coins Trading",
    section: "agent_management",
    lightTileBg: "linear-gradient(180deg, #FFF7ED 0%, #FFEDD5 100%)",
    darkTileBg: "linear-gradient(180deg, #2B2016 0%, #20170F 100%)",
    glossTopGradient: "linear-gradient(145deg, #FDE047 0%, #F59E0B 55%, #D97706 100%)",
    glossBottomGradient: "linear-gradient(180deg, #FDBA74 0%, #EA580C 100%)",
    glowColor: "rgba(245, 158, 11, 0.35)",
  },
  {
    key: "my_host",
    label: "My Host",
    section: "agent_management",
    lightTileBg: "linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)",
    darkTileBg: "linear-gradient(180deg, #15291C 0%, #0F1E14 100%)",
    glossTopGradient: "linear-gradient(145deg, #86EFAC 0%, #22C55E 55%, #15803D 100%)",
    glossBottomGradient: "linear-gradient(180deg, #BBF7D0 0%, #16A34A 100%)",
    glowColor: "rgba(34, 197, 94, 0.35)",
  },
  {
    key: "agent_list",
    label: "Agent List",
    section: "agent_management",
    lightTileBg: "linear-gradient(180deg, #ECFEFF 0%, #CFFAFE 100%)",
    darkTileBg: "linear-gradient(180deg, #15262B 0%, #0F1C20 100%)",
    glossTopGradient: "linear-gradient(145deg, #67E8F9 0%, #0891B2 55%, #155E75 100%)",
    glossBottomGradient: "linear-gradient(180deg, #A5F3FC 0%, #0E7490 100%)",
    glowColor: "rgba(8, 145, 178, 0.35)",
  },
  {
    key: "invite_agent",
    label: "Invite Agent",
    section: "agent_management",
    lightTileBg: "linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)",
    darkTileBg: "linear-gradient(180deg, #152132 0%, #0F1826 100%)",
    glossTopGradient: "linear-gradient(145deg, #93C5FD 0%, #3B82F6 55%, #1D4ED8 100%)",
    glossBottomGradient: "linear-gradient(180deg, #BFDBFE 0%, #2563EB 100%)",
    glowColor: "rgba(59, 130, 246, 0.35)",
  },
  {
    key: "agent_ranking",
    label: "Agent Ranking",
    section: "agent_management",
    lightTileBg: "linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)",
    darkTileBg: "linear-gradient(180deg, #15291C 0%, #0F1E14 100%)",
    glossTopGradient: "linear-gradient(145deg, #86EFAC 0%, #16A34A 55%, #166534 100%)",
    glossBottomGradient: "linear-gradient(180deg, #BBF7D0 0%, #15803D 100%)",
    glowColor: "rgba(22, 163, 74, 0.35)",
  },
];
