import React, {useRef, useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 66;
const MAX_PULL = 104;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({onRefresh, children}) => {
  const {tr} = useLanguage();
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);

  const canStartPull = (target: EventTarget | null) => {
    if (refreshing) return false;
    if (typeof window === 'undefined' || window.scrollY > 2) return false;
    if (target instanceof HTMLElement) {
      // Ignore drags starting inside modals, sheets, inputs, or scrollable sub-containers
      if (
        target.closest(
          '[role="dialog"], [data-no-ptr="true"], input, textarea, select'
        )
      ) {
        return false;
      }
      let node: HTMLElement | null = target;
      while (node && node !== document.body) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (
          (overflowY === 'auto' || overflowY === 'scroll') &&
          node.scrollTop > 2
        ) {
          return false;
        }
        if (style.position === 'fixed') {
          return false;
        }
        node = node.parentElement;
      }
    }
    return true;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    if (!canStartPull(e.target)) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    pullingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || startXRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - startYRef.current;
    const dx = Math.abs(e.touches[0].clientX - startXRef.current);

    if (dy <= 0) {
      if (pullingRef.current) {
        setPullDistance(0);
        pullingRef.current = false;
      }
      return;
    }

    // Cancel if horizontal swipe dominates
    if (!pullingRef.current && dx > dy * 0.85) {
      startYRef.current = null;
      return;
    }

    if (window.scrollY > 2) {
      startYRef.current = null;
      setPullDistance(0);
      return;
    }

    if (dy > 8) {
      pullingRef.current = true;
      // Smooth rubber-band damping
      const damped = Math.min(MAX_PULL, (dy - 8) * 0.55);
      setPullDistance(damped);
    }
  };

  const handleTouchEnd = async () => {
    const shouldRefresh = pullingRef.current && pullDistance >= PULL_THRESHOLD && !refreshing;
    startYRef.current = null;
    startXRef.current = null;
    pullingRef.current = false;

    if (!shouldRefresh) {
      setPullDistance(0);
      return;
    }

    setRefreshing(true);
    setPullDistance(52);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => {
        setRefreshing(false);
        setPullDistance(0);
      }, 280);
    }
  };

  const ready = pullDistance >= PULL_THRESHOLD;
  const visible = pullDistance > 6 || refreshing;

  return (
    <div
      className="relative flex-1 flex flex-col min-w-0"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        startYRef.current = null;
        pullingRef.current = false;
        if (!refreshing) setPullDistance(0);
      }}
    >
      {/* Floating Pull-to-Refresh Indicator */}
      <div
        aria-hidden={!visible}
        className="no-print pointer-events-none fixed top-[60px] lg:top-4 left-1/2 -translate-x-1/2 z-[60] transition-opacity duration-150"
        style={{
          opacity: visible ? 1 : 0,
          transform: `translate(-50%, ${Math.max(0, pullDistance - 28)}px)`,
        }}
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-[#0B192C] text-[#E5CF97] border border-[#C9A962]/60 px-3.5 py-1.5 text-xs font-bold shadow-xl">
          <RefreshCw
            className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`}
            style={
              !refreshing
                ? {transform: `rotate(${Math.min(360, pullDistance * 4.5)}deg)`}
                : undefined
            }
          />
          <span>
            {refreshing
              ? tr('ریفریش ہو رہا ہے...', 'Refreshing...')
              : ready
              ? tr('چھوڑیں، ریفریش ہو جائے گا', 'Release to refresh')
              : tr('ریفریش کے لیے نیچے کھینچیں', 'Pull down to refresh')}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
};
