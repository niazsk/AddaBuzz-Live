import { useEffect } from 'react';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'TEXTAREA',
  'INPUT',
  'OPTION',
  'CODE',
  'PRE',
]);

/**
 * Hides percentage indicators across the UI by removing the '%' glyph from
 * rendered text nodes only. CSS widths (progress bars), inline styles and
 * input values are untouched, so layout and functionality are unchanged.
 */
export function useHidePercentText(enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;

    const clean = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = (node as Text).parentElement;
          if (!parent || SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          const value = node.nodeValue ?? '';
          return value.includes('%') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      for (const node of nodes) {
        node.nodeValue = (node.nodeValue ?? '').replace(/\s*%/g, '');
      }
    };

    clean(document.body);

    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        clean(document.body);
      });
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [enabled]);
}
