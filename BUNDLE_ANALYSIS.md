# Bundle Size Analysis - AddaBuzz Live

## Current Build Stats
- **Main bundle**: 2,467.53 kB (649.32 kB gzipped)
- **CSS**: 336.05 kB (38.06 kB gzipped)
- **Total**: ~2.8 MB uncompressed

## Issue: Mixed Import Warning
```
src/lib/fcm.ts is dynamically imported by src/App.tsx but also statically imported by src/App.tsx
```

**Root cause**: Line 99 (static) + Line 328 (dynamic) import the same module

## Large Dependencies (node_modules)
1. **googleapis** (~190 MB) - NOT bundled in client, only used server-side ✓
2. **firebase** (13.3.0) - ~100+ MB, tree-shakeable
3. **livekit-client** (2.26.2) - ~20-30 MB WebRTC library
4. **lucide-react** (0.546.0) - ~15-20 MB icon library
5. **motion** (12.23.24) - ~10 MB animation library

## Optimization Strategies

### 1. Fix Mixed Import (Immediate)
Remove dynamic import at line 328 in App.tsx since static import already exists

### 2. Code Splitting (High Impact)
Lazy load heavy views:
- AdminPanelView (rarely used)
- All game views (CoinFlipView, BingoView, PlinkoView, etc.)
- AgencyRewardView
- GameHistoryView

### 3. Tree-shake Lucide Icons (Medium Impact)
Current: `import { Icon1, Icon2 } from 'lucide-react'` bundles ~500KB
Better: Use lucide-react/dist/esm/icons/* individual imports

### 4. Firebase Tree-shaking (Medium Impact)
Ensure only needed Firebase modules are imported:
- firestore, auth, messaging, storage only
- Remove unused Firebase features

### 5. Motion Library (Low Impact)
Consider replacing framer-motion/motion with lighter alternative or CSS animations

## Recommendations
1. **Quick win**: Fix mixed import (5 min)
2. **Medium effort**: Lazy load game views + admin panel (1-2 hours)
3. **Long term**: Lucide icon optimization + Firebase audit (4-6 hours)

Target bundle size: < 1 MB (< 300 KB gzipped)
