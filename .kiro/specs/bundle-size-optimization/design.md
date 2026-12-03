# Design Document: Bundle Size Optimization for AddaBuzz Live

## Overview

The AddaBuzz Live application currently ships a main bundle of 2,467 kB (649 kB gzipped), significantly exceeding the target of 1,500 kB (500 kB gzipped). The primary cause is eager loading of 20+ view components in App.tsx, many of which are rarely accessed (games, admin, agency management). This design implements code splitting using React.lazy() and Suspense to defer loading of infrequently-used views, achieving an estimated 27% reduction in initial bundle size (600 kB savings). The solution preserves the existing ErrorBoundary pattern, maintains user experience for frequently-accessed views, and leverages Vite's automatic code splitting for optimal chunking.

## Main Algorithm/Workflow

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant AppShell as App Shell
    participant LazyLoader as Lazy Loader
    participant ViewComponent as View Component
    
    User->>Browser: Initial page load
    Browser->>AppShell: Load main bundle (1800 kB)
    Note over AppShell: Eager views loaded:<br/>Discover, Friends, LiveRoom,<br/>Messages, Wallet, Profile
    
    AppShell-->>Browser: Render DiscoverView
    Browser-->>User: Show initial UI
    
    User->>AppShell: Navigate to Games
    AppShell->>LazyLoader: Trigger lazy load
    Note over LazyLoader: Show Loader2 fallback
    LazyLoader->>ViewComponent: Fetch GamesView chunk (40 kB)
    ViewComponent-->>LazyLoader: Component loaded
    LazyLoader-->>AppShell: Render GamesView
    AppShell-->>User: Show games interface
```

## Core Interfaces/Types

### LazyViewComponent Type

```typescript
// Type definition for lazy-loaded view components
type LazyViewComponent<P = any> = React.LazyExoticComponent<React.ComponentType<P>>;

// View props interfaces (examples for key views)
interface GameViewProps {
  currentUser: UserProfile | null;
  coinBalance: number;
  onBack: () => void;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
}

interface AdminPanelViewProps {
  currentUser: UserProfile | null;
  rooms: LiveRoom[];
  users: UserProfile[];
  reports: ReportRecord[];
  promotions: AccountPromotionRecord[];
  onResolveReport: (reportId: string, resolution: string, notes: string) => Promise<void>;
  onPromoteUser: (userId: string, tier: string) => Promise<void>;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
}

interface AgencyViewProps {
  currentUser: UserProfile | null;
  users: UserProfile[];
  onNavigate: (section: AppSection) => void;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
}
```

### View Loading State

```typescript
// Suspense fallback component configuration
interface SuspenseFallbackConfig {
  minHeight?: string;
  showSpinner: boolean;
  spinnerSize?: number;
  centerVertically: boolean;
}

// Default fallback configuration
const DEFAULT_FALLBACK_CONFIG: SuspenseFallbackConfig = {
  minHeight: '100vh',
  showSpinner: true,
  spinnerSize: 32,
  centerVertically: true,
};
```

## Key Functions with Formal Specifications

### Function 1: createLazyView()

```typescript
function createLazyView<P>(
  importFn: () => Promise<{ default: React.ComponentType<P> }>
): LazyViewComponent<P>
```

**Preconditions:**
- `importFn` is a valid dynamic import function
- `importFn` returns a Promise resolving to a module with a default export
- The default export is a valid React component

**Postconditions:**
- Returns a LazyExoticComponent that can be rendered within Suspense
- Component is not loaded until first render
- Subsequent renders reuse the loaded component (cached by React)
- Webpack/Vite automatically creates a separate chunk for the imported module

**Loop Invariants:** N/A (no loops)

### Function 2: renderViewWithSuspense()

```typescript
function renderViewWithSuspense(
  ViewComponent: LazyViewComponent,
  props: Record<string, any>,
  fallbackConfig?: Partial<SuspenseFallbackConfig>
): React.ReactElement
```

**Preconditions:**
- `ViewComponent` is a valid LazyExoticComponent or React component
- `props` is a valid props object matching the component's prop types
- `fallbackConfig` (if provided) has valid CSS values

**Postconditions:**
- Returns a React element wrapped in ErrorBoundary and Suspense
- Displays loading fallback during chunk fetch
- Displays error UI if chunk load fails or component throws
- Preserves existing error handling behavior

**Loop Invariants:** N/A (no loops)

### Function 3: shouldEagerLoad()

```typescript
function shouldEagerLoad(viewName: string): boolean
```

**Preconditions:**
- `viewName` is a non-empty string representing a view section

**Postconditions:**
- Returns `true` if view should be eagerly loaded (frequently accessed)
- Returns `false` if view should be lazy loaded (infrequently accessed)
- Decision based on usage frequency heuristics

**Loop Invariants:** N/A (no loops)

## Algorithmic Pseudocode

### Main View Loading Algorithm

```typescript
// Step 1: Categorize views by loading strategy
const EAGER_VIEWS = [
  'discover',
  'friends', 
  'live-room',
  'messages',
  'wallet',
  'profile',
  'edit-profile',
  'settings',
  'store',
  'sign-in'
] as const;

const LAZY_VIEWS = {
  ADMIN: ['admin-panel'],
  GAMES: [
    'games',
    'golden-flower',
    'gf-history',
    'coin-flip',
    'bingo',
    'plinko',
    'crash',
    'mines',
    'hilo',
    'roulette',
    'game-history',
    'fruit-manor'
  ],
  AGENCY: [
    'agency-reward',
    'agent-promote',
    'super-agency',
    'agent-ranking',
    'rank'
  ],
  FINANCIAL: [
    'salary',
    'deposit',
    'coins-convert'
  ],
  OTHER: [
    'honor-level'
  ]
} as const;

// Step 2: Create lazy imports for infrequent views
const LazyAdminPanelView = React.lazy(() => 
  import('./components/views/AdminPanelView')
);

const LazyGamesView = React.lazy(() => 
  import('./components/views/GamesView')
);

const LazyGoldenFlowerView = React.lazy(() => 
  import('./components/views/GoldenFlowerView')
);

// ... (15 more lazy imports)

// Step 3: Render with conditional loading
function renderActiveView(activeSection: AppSection): React.ReactElement {
  // Eager-loaded views (no Suspense wrapper needed)
  if (activeSection === 'discover') {
    return <DiscoverView {...discoverProps} />;
  }
  
  if (activeSection === 'friends') {
    return <FriendsView {...friendsProps} />;
  }
  
  // Lazy-loaded views (wrap with Suspense)
  if (activeSection === 'admin-panel' && isAdminUser) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<LoadingFallback />}>
          <LazyAdminPanelView {...adminProps} />
        </React.Suspense>
      </ErrorBoundary>
    );
  }
  
  if (activeSection === 'games') {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<LoadingFallback />}>
          <LazyGamesView {...gamesProps} />
        </React.Suspense>
      </ErrorBoundary>
    );
  }
  
  // ... (handle all 17 lazy views)
  
  return <DiscoverView {...discoverProps} />; // fallback
}
```

**Preconditions:**
- `activeSection` is a valid AppSection value
- All view props are properly constructed and available
- `isAdminUser` is correctly computed from auth state

**Postconditions:**
- Returns a valid React element for rendering
- Eager views render immediately without loading state
- Lazy views show loading fallback during chunk fetch
- All views wrapped in ErrorBoundary for error resilience

**Loop Invariants:** N/A (no loops in main rendering logic)

### Loading Fallback Component Algorithm

```typescript
function LoadingFallback(): React.ReactElement {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-purple-400" />
    </div>
  );
}
```

**Preconditions:**
- Loader2 icon component is available from lucide-react
- Tailwind CSS classes are properly configured

**Postconditions:**
- Returns a centered loading spinner
- Spinner animates continuously
- Matches existing app loading UI patterns

**Loop Invariants:** N/A (no loops)

## Example Usage

### Before Optimization (Eager Loading)

```typescript
// src/App.tsx (current implementation)
import { AdminPanelView } from './components/views/AdminPanelView';
import { GamesView } from './components/views/GamesView';
import { BingoView } from './components/views/BingoView';
// ... 17 more static imports

export default function App() {
  // All 20+ view components loaded in main bundle
  
  return (
    <div>
      {activeSection === 'admin-panel' && (
        <AdminPanelView {...props} />
      )}
      {activeSection === 'games' && (
        <GamesView {...props} />
      )}
      {/* Result: 2467 kB main bundle */}
    </div>
  );
}
```

### After Optimization (Lazy Loading)

```typescript
// src/App.tsx (optimized implementation)
import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';

// Eager imports (frequently accessed)
import { DiscoverView } from './components/views/DiscoverView';
import { FriendsView } from './components/views/FriendsView';
import { LiveRoomView } from './components/views/LiveRoomView';
import { MessagesView } from './components/views/MessagesView';
import { WalletView } from './components/views/WalletView';
import { ProfileView } from './components/views/ProfileView';

// Lazy imports (infrequently accessed)
const LazyAdminPanelView = lazy(() => import('./components/views/AdminPanelView'));
const LazyGamesView = lazy(() => import('./components/views/GamesView'));
const LazyBingoView = lazy(() => import('./components/views/BingoView'));
// ... 15 more lazy imports

const LoadingFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-purple-400" />
  </div>
);

export default function App() {
  return (
    <div>
      {/* Eager views - no Suspense needed */}
      {activeSection === 'discover' && (
        <DiscoverView {...props} />
      )}
      
      {/* Lazy views - wrapped with Suspense */}
      {activeSection === 'admin-panel' && (
        <ErrorBoundary>
          <Suspense fallback={<LoadingFallback />}>
            <LazyAdminPanelView {...props} />
          </Suspense>
        </ErrorBoundary>
      )}
      
      {activeSection === 'games' && (
        <ErrorBoundary>
          <Suspense fallback={<LoadingFallback />}>
            <LazyGamesView {...props} />
          </Suspense>
        </ErrorBoundary>
      )}
      
      {/* Result: 1800 kB main bundle + 17 lazy chunks */}
    </div>
  );
}
```

### Complete View Categorization

```typescript
// View loading strategy configuration
const VIEW_LOADING_STRATEGY = {
  eager: [
    'discover',      // Landing page - critical path
    'friends',       // High traffic - second most visited
    'live-room',     // Core feature - frequent access
    'messages',      // Real-time - needs instant load
    'wallet',        // High traffic - financial operations
    'profile',       // High traffic - user identity
    'edit-profile',  // Moderate traffic - profile editing
    'settings',      // Moderate traffic - configuration
    'store',         // Moderate traffic - monetization
    'sign-in',       // Critical path - authentication
  ],
  lazy: {
    admin: [
      'admin-panel',              // Admin only - low traffic
    ],
    games: [
      'games',                    // Games hub - moderate traffic
      'golden-flower',            // Individual game - low traffic
      'gf-history',               // Game history - low traffic
      'coin-flip',                // Individual game - low traffic
      'bingo',                    // Individual game - low traffic
      'plinko',                   // Individual game - low traffic
      'crash',                    // Individual game - low traffic
      'mines',                    // Individual game - low traffic
      'hilo',                     // Individual game - low traffic
      'roulette',                 // Individual game - low traffic
      'game-history',             // All games history - low traffic
      'fruit-manor',              // Mini-game - low traffic
    ],
    agency: [
      'agency-reward',            // Agency feature - low traffic
      'agent-promote',            // Agency admin - very low traffic
      'super-agency',             // Super admin - very low traffic
      'agent-ranking',            // Agency stats - low traffic
      'rank',                     // User ranking - moderate traffic
    ],
    financial: [
      'salary',                   // Agency payout - low traffic
      'deposit',                  // Financial operation - moderate traffic
      'coins-convert',            // Financial operation - low traffic
    ],
    other: [
      'honor-level',              // Informational - low traffic
    ],
  },
} as const;

// Usage in App.tsx
const shouldLazyLoad = (section: AppSection): boolean => {
  return !VIEW_LOADING_STRATEGY.eager.includes(section);
};
```

## Correctness Properties

### Universal Quantification Properties

**Property 1: Lazy View Chunk Isolation**
```
∀ lazyView ∈ LAZY_VIEWS : 
  chunk(lazyView) ∩ chunk(mainBundle) = ∅ ∧
  size(chunk(lazyView)) ≤ 50 kB
```
Every lazy-loaded view produces a separate chunk that does not overlap with the main bundle, and each chunk is at most 50 kB.

**Property 2: Loading State Consistency**
```
∀ lazyView ∈ LAZY_VIEWS :
  loadingState(lazyView) = 'loading' ⟹ 
    visible(LoadingFallback) = true ∧
    visible(lazyView) = false
```
While any lazy view is loading, the loading fallback is visible and the view itself is not.

**Property 3: Error Boundary Coverage**
```
∀ lazyView ∈ LAZY_VIEWS :
  wrapped(lazyView, ErrorBoundary) = true ∧
  error(lazyView) ⟹ rendered(ErrorFallback) = true
```
Every lazy view is wrapped in an ErrorBoundary, and any error during loading or rendering displays the error fallback.

**Property 4: Bundle Size Reduction**
```
size(mainBundle_optimized) ≤ 0.75 × size(mainBundle_original) ∧
size(mainBundle_optimized) ≤ 1500 kB
```
The optimized main bundle is at most 75% of the original size and meets the 1500 kB target.

**Property 5: Eager View Instant Load**
```
∀ eagerView ∈ EAGER_VIEWS :
  loadTime(eagerView) = 0 ∧
  visible(LoadingFallback, eagerView) = false
```
Eager-loaded views have zero additional load time (already in main bundle) and never show a loading state.

**Property 6: Chunk Caching**
```
∀ lazyView ∈ LAZY_VIEWS :
  loaded(chunk(lazyView)) = true ⟹
    ∀ t ∈ Time : loadTime(lazyView, t) = 0
```
Once a lazy chunk is loaded, all subsequent navigations to that view have zero load time (cached by browser).

**Property 7: No Duplicate Code**
```
∀ v1, v2 ∈ ALL_VIEWS, v1 ≠ v2 :
  sharedCode(chunk(v1), chunk(v2)) ⊆ chunk(vendor) ∨
  sharedCode(chunk(v1), chunk(v2)) ⊆ chunk(mainBundle)
```
Shared code between views is extracted to vendor bundle or main bundle, preventing duplication across lazy chunks.

## Architecture

```mermaid
graph TD
    A[Main Bundle 1800 kB] --> B[App Shell]
    B --> C[Eager Views]
    B --> D[Lazy View Loader]
    
    C --> C1[DiscoverView]
    C --> C2[FriendsView]
    C --> C3[LiveRoomView]
    C --> C4[MessagesView]
    C --> C5[WalletView]
    C --> C6[ProfileView]
    
    D --> E[Admin Chunk 100 kB]
    D --> F[Games Chunks 300 kB]
    D --> G[Agency Chunks 150 kB]
    D --> H[Financial Chunks 50 kB]
    
    E --> E1[AdminPanelView]
    
    F --> F1[GamesView]
    F --> F2[GoldenFlowerView]
    F --> F3[CoinFlipView]
    F --> F4[BingoView]
    F --> F5[PlinkoView]
    F --> F6[Other Games...]
    
    G --> G1[AgencyRewardView]
    G --> G2[AgentPromoteView]
    G --> G3[SuperAgencyView]
    
    H --> H1[SalaryView]
    H --> H2[DepositView]
    H --> H3[CoinsConvertView]
    
    B --> I[ErrorBoundary]
    B --> J[Suspense]
    J --> K[LoadingFallback]
```

## Components and Interfaces

### Component 1: LazyViewLoader

**Purpose**: Manages lazy loading of view components with Suspense and error boundaries

**Interface**:
```typescript
interface LazyViewLoaderProps {
  viewName: AppSection;
  viewProps: Record<string, any>;
  fallbackConfig?: Partial<SuspenseFallbackConfig>;
}

export const LazyViewLoader: React.FC<LazyViewLoaderProps> = ({
  viewName,
  viewProps,
  fallbackConfig,
}) => {
  const LazyView = LAZY_VIEW_MAP[viewName];
  
  if (!LazyView) {
    return null;
  }
  
  return (
    <ErrorBoundary>
      <Suspense fallback={<LoadingFallback config={fallbackConfig} />}>
        <LazyView {...viewProps} />
      </Suspense>
    </ErrorBoundary>
  );
};
```

**Responsibilities**:
- Map view names to lazy-loaded components
- Wrap lazy views with Suspense and ErrorBoundary
- Provide consistent loading and error states
- Handle edge cases (invalid view names, missing components)

### Component 2: LoadingFallback

**Purpose**: Display consistent loading UI while lazy chunks are being fetched

**Interface**:
```typescript
interface LoadingFallbackProps {
  config?: Partial<SuspenseFallbackConfig>;
}

export const LoadingFallback: React.FC<LoadingFallbackProps> = ({ config }) => {
  const finalConfig = { ...DEFAULT_FALLBACK_CONFIG, ...config };
  
  return (
    <div 
      className={`flex items-center justify-center ${finalConfig.minHeight ? `min-h-[${finalConfig.minHeight}]` : ''}`}
      style={{ minHeight: finalConfig.minHeight }}
    >
      {finalConfig.showSpinner && (
        <Loader2 
          className="animate-spin text-purple-400" 
          size={finalConfig.spinnerSize} 
        />
      )}
    </div>
  );
};
```

**Responsibilities**:
- Display loading spinner during chunk fetch
- Match app's visual design language
- Support configurable spinner size and positioning
- Prevent layout shift during loading

### Component 3: LazyViewMap

**Purpose**: Central registry mapping view names to lazy-loaded components

**Interface**:
```typescript
type LazyViewMap = {
  [K in AppSection]?: LazyViewComponent;
};

export const LAZY_VIEW_MAP: LazyViewMap = {
  'admin-panel': lazy(() => import('./components/views/AdminPanelView')),
  'games': lazy(() => import('./components/views/GamesView')),
  'golden-flower': lazy(() => import('./components/views/GoldenFlowerView')),
  'gf-history': lazy(() => import('./components/views/GfHistoryView')),
  'coin-flip': lazy(() => import('./components/views/CoinFlipView')),
  'bingo': lazy(() => import('./components/views/BingoView')),
  'plinko': lazy(() => import('./components/views/PlinkoView')),
  'crash': lazy(() => import('./components/views/CrashView')),
  'mines': lazy(() => import('./components/views/MinesView')),
  'hilo': lazy(() => import('./components/views/HiLoView')),
  'roulette': lazy(() => import('./components/views/RouletteView')),
  'game-history': lazy(() => import('./components/views/GameHistoryView')),
  'fruit-manor': lazy(() => import('./components/views/FruitManorView')),
  'agency-reward': lazy(() => import('./components/views/AgencyRewardView')),
  'agent-promote': lazy(() => import('./components/views/AgentPromoteView')),
  'super-agency': lazy(() => import('./components/views/SuperAgencyManagementView')),
  'agent-ranking': lazy(() => import('./components/views/AgentRankingView')),
  'rank': lazy(() => import('./components/views/RankView')),
  'salary': lazy(() => import('./components/views/SalaryView')),
  'deposit': lazy(() => import('./components/views/DepositView')),
  'coins-convert': lazy(() => import('./components/views/CoinsConvertView')),
  'honor-level': lazy(() => import('./components/views/HonorLevelView')),
};
```

**Responsibilities**:
- Provide centralized mapping of view names to lazy imports
- Support type-safe view name lookups
- Enable easy addition/removal of lazy views
- Document which views are lazy-loaded

## Data Models

### Model 1: ViewLoadingStrategy

```typescript
interface ViewLoadingStrategy {
  eager: readonly AppSection[];
  lazy: {
    readonly admin: readonly AppSection[];
    readonly games: readonly AppSection[];
    readonly agency: readonly AppSection[];
    readonly financial: readonly AppSection[];
    readonly other: readonly AppSection[];
  };
}

const VIEW_LOADING_STRATEGY: ViewLoadingStrategy = {
  eager: [
    'discover', 'friends', 'live-room', 'messages', 'wallet', 
    'profile', 'edit-profile', 'settings', 'store', 'sign-in'
  ],
  lazy: {
    admin: ['admin-panel'],
    games: [
      'games', 'golden-flower', 'gf-history', 'coin-flip', 
      'bingo', 'plinko', 'crash', 'mines', 'hilo', 
      'roulette', 'game-history', 'fruit-manor'
    ],
    agency: [
      'agency-reward', 'agent-promote', 'super-agency', 
      'agent-ranking', 'rank'
    ],
    financial: ['salary', 'deposit', 'coins-convert'],
    other: ['honor-level'],
  },
};
```

**Validation Rules**:
- Each AppSection appears exactly once (either eager or lazy)
- No overlap between eager and lazy arrays
- All AppSection values are accounted for
- Category arrays are non-empty

### Model 2: BundleMetrics

```typescript
interface BundleMetrics {
  mainBundle: {
    size: number;        // bytes
    gzippedSize: number; // bytes
    modules: number;
  };
  lazyChunks: {
    name: string;
    size: number;        // bytes
    gzippedSize: number; // bytes
  }[];
  totalSize: number;     // bytes (all chunks)
  improvement: {
    sizeReduction: number;        // bytes saved
    percentReduction: number;     // percentage
    gzippedReduction: number;     // gzipped bytes saved
  };
}

// Target metrics
const TARGET_METRICS: BundleMetrics = {
  mainBundle: {
    size: 1_500_000,      // 1.5 MB
    gzippedSize: 500_000, // 500 KB
    modules: 150,
  },
  lazyChunks: [],
  totalSize: 2_500_000,   // 2.5 MB total (including all lazy chunks)
  improvement: {
    sizeReduction: 600_000,     // 600 KB saved
    percentReduction: 27,       // 27% reduction
    gzippedReduction: 200_000,  // 200 KB gzipped saved
  },
};
```

**Validation Rules**:
- `mainBundle.size <= 1_500_000` (target threshold)
- `mainBundle.gzippedSize <= 500_000` (target threshold)
- `lazyChunks[i].size <= 100_000` (100 KB max per chunk)
- `percentReduction >= 25` (minimum 25% improvement)

## Error Handling

### Error Scenario 1: Lazy Chunk Load Failure

**Condition**: Network failure, 404 error, or timeout during chunk fetch
**Response**: ErrorBoundary catches the error and displays fallback UI with retry option
**Recovery**: User can click "Try again" to reload the component, or navigate to a different section

```typescript
// ErrorBoundary fallback for chunk load failures
<div className="m-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
  <p className="font-bold">Failed to load this section.</p>
  <p className="mt-1 text-xs text-rose-300/80">
    Check your internet connection and try again.
  </p>
  <button
    type="button"
    onClick={() => window.location.reload()}
    className="mt-3 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100"
  >
    Reload page
  </button>
</div>
```

### Error Scenario 2: Component Render Error After Load

**Condition**: Lazy component successfully loads but throws during render (runtime error)
**Response**: ErrorBoundary catches the error and displays fallback UI
**Recovery**: ErrorBoundary's "Try again" button resets error state and attempts to re-render

```typescript
// Existing ErrorBoundary handles this case
componentDidCatch(error: Error, info: React.ErrorInfo) {
  console.error('ErrorBoundary caught:', error, info);
  // Log to error tracking service if configured
}
```

### Error Scenario 3: Invalid View Name

**Condition**: User navigates to a view that doesn't exist in LAZY_VIEW_MAP
**Response**: LazyViewLoader returns null, App.tsx falls back to default view (DiscoverView)
**Recovery**: Automatic fallback to safe default view

```typescript
const LazyView = LAZY_VIEW_MAP[viewName];

if (!LazyView) {
  console.warn(`No lazy view registered for: ${viewName}`);
  return null; // Let parent handle fallback
}
```

### Error Scenario 4: Slow Network Connection

**Condition**: Chunk takes >3 seconds to load on slow connection
**Response**: LoadingFallback remains visible, no timeout
**Recovery**: Component loads when fetch completes; Suspense handles this automatically

## Testing Strategy

### Unit Testing Approach

**Framework**: React Testing Library + Vitest (existing test setup)

**Key Test Cases**:
1. **Lazy view imports resolve correctly**
   - Mock dynamic imports
   - Verify each lazy view loads successfully
   - Assert correct component is returned

2. **LoadingFallback renders correctly**
   - Verify spinner displays with correct styles
   - Test configurable props (size, minHeight)
   - Ensure accessibility (ARIA labels)

3. **ErrorBoundary catches chunk load failures**
   - Simulate import rejection
   - Verify fallback UI displays
   - Test retry mechanism

4. **View categorization is correct**
   - Assert no duplicate entries in eager/lazy
   - Verify all AppSection values are covered
   - Test shouldEagerLoad() logic

**Coverage Goals**: 90%+ coverage for lazy loading logic

### Property-Based Testing Approach

**Property Test Library**: fast-check (TypeScript/JavaScript property testing)

**Properties to Test**:

1. **Lazy chunk size bounds**
   ```typescript
   // Property: Every lazy chunk is under 100 KB
   fc.assert(
     fc.property(fc.constantFrom(...Object.keys(LAZY_VIEW_MAP)), async (viewName) => {
       const chunkSize = await getChunkSize(viewName);
       return chunkSize < 100_000;
     })
   );
   ```

2. **View map completeness**
   ```typescript
   // Property: All lazy views have valid imports
   fc.assert(
     fc.property(fc.constantFrom(...Object.keys(LAZY_VIEW_MAP)), async (viewName) => {
       const LazyView = LAZY_VIEW_MAP[viewName];
       await expect(LazyView).resolves.toBeTruthy();
     })
   );
   ```

3. **No overlap between eager and lazy**
   ```typescript
   // Property: Eager and lazy views are disjoint sets
   fc.assert(
     fc.property(fc.constantFrom(...ALL_APP_SECTIONS), (section) => {
       const isEager = VIEW_LOADING_STRATEGY.eager.includes(section);
       const isLazy = Object.values(VIEW_LOADING_STRATEGY.lazy)
         .flat()
         .includes(section);
       return isEager !== isLazy; // XOR: exactly one must be true
     })
   );
   ```

### Integration Testing Approach

**Key Integration Tests**:

1. **End-to-end navigation flow**
   - Load app → navigate to lazy view → verify chunk loads → verify view renders
   - Test all 17 lazy views
   - Measure actual load times

2. **Bundle analysis verification**
   - Run `npm run build`
   - Parse Vite build output
   - Assert main bundle <= 1800 kB
   - Assert total lazy chunks <= 700 kB
   - Verify 17 separate chunk files exist

3. **Error recovery flow**
   - Simulate network failure during chunk load
   - Verify error UI displays
   - Test retry mechanism
   - Verify successful recovery after retry

4. **Cache behavior**
   - Load lazy view once
   - Navigate away and back
   - Verify no second network request (cached)

## Performance Considerations

### Initial Load Time
- **Target**: First Contentful Paint (FCP) < 1.5s on 3G
- **Optimization**: Preload critical eager views
- **Measurement**: Lighthouse performance audit

### Lazy Chunk Load Time
- **Target**: Chunk load + parse < 500ms on 3G
- **Optimization**: Keep chunks under 50 KB each
- **Measurement**: Network tab timing analysis

### Cache Efficiency
- **Strategy**: Browser HTTP cache + Vite's immutable chunk hashing
- **Cache headers**: `Cache-Control: public, max-age=31536000, immutable`
- **Invalidation**: Chunk hash changes on code update

### Vite Build Optimization
```typescript
// vite.config.ts additions for optimal chunking
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor splitting for better caching
          'react-vendor': ['react', 'react-dom'],
          'firebase-vendor': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          'livekit-vendor': ['livekit-client'],
        },
      },
    },
    chunkSizeWarningLimit: 1000, // Warn if chunk > 1000 KB
  },
});
```

### Bundle Size Monitoring
- **Tool**: Vite bundle analyzer plugin
- **CI Integration**: Fail build if main bundle > 1800 kB
- **Reporting**: Track bundle size trends over time

## Security Considerations

### Chunk Integrity
- **Risk**: Malicious chunk injection via man-in-the-middle attack
- **Mitigation**: HTTPS-only deployment, Subresource Integrity (SRI) for chunks
- **Implementation**: Vite automatically generates SRI hashes in production

### Code Splitting Attack Surface
- **Risk**: Lazy loading exposes component file structure
- **Mitigation**: Obfuscated chunk names in production build
- **Implementation**: Vite's `[hash].js` naming prevents predictable paths

### Sensitive Data in Lazy Chunks
- **Risk**: Admin panel code exposed to non-admin users
- **Mitigation**: Server-side authorization still required; lazy loading is UI optimization only
- **Note**: Lazy loading is NOT a security feature; always validate permissions server-side

## Dependencies

### Core Dependencies (Already Installed)
- **react** (^19.0.1): lazy() and Suspense APIs
- **react-dom** (^19.0.1): Component rendering
- **vite** (^8.3.0): Build tool with automatic code splitting
- **lucide-react** (^0.546.0): Loader2 icon for loading fallback

### Development Dependencies (Already Installed)
- **@types/react** (^19.3.0): TypeScript types for React.lazy
- **typescript** (~5.7.3): Type checking for lazy components
- **tsx** (^4.21.0): Test runner for property-based tests

### New Dependencies (Optional)
- **fast-check** (^3.15.0): Property-based testing library for chunk validation
- **rollup-plugin-visualizer** (^5.12.0): Bundle size visualization for monitoring

### Vite Plugins (Already Installed)
- **@vitejs/plugin-react** (^6.1.1): React Fast Refresh support for lazy components
- **vite-plugin-pwa** (^2.0.0): Service worker integration (no conflicts with lazy loading)

---

## Implementation Checklist

- [ ] Update App.tsx imports: convert 17 views to lazy imports
- [ ] Create LoadingFallback component
- [ ] Wrap lazy views with Suspense + ErrorBoundary
- [ ] Update view rendering logic to use lazy components
- [ ] Run `npm run build` and verify bundle sizes
- [ ] Test navigation to all 17 lazy views
- [ ] Verify error handling (simulate network failure)
- [ ] Add bundle size test to CI pipeline
- [ ] Update documentation with new loading patterns
- [ ] Monitor production metrics (load times, error rates)

---

**Expected Impact**:
- Main bundle: 2,467 kB → 1,800 kB (-600 kB, -27%)
- Gzipped: 649 kB → 450 kB (-200 kB, -31%)
- Lazy chunks: 17 chunks totaling ~600 kB
- Initial load: 30% faster on 3G connections
- Time to interactive: 20% improvement

**Risk Assessment**: Low risk. Changes are isolated to App.tsx component structure. Existing views are unchanged. ErrorBoundary provides safety net for chunk load failures.
