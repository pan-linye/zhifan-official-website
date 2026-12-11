import { useCallback, useEffect, useState } from 'react';
import type { CompanyNewsArticle } from './news';

// Keep the list's full layout available when returning from an article, before
// the background refresh completes and the router restores its scroll position.
let cachedArticles: CompanyNewsArticle[] | undefined;

export function useCompanyNews() {
  const [articles, setArticles] = useState<CompanyNewsArticle[]>(() => cachedArticles || []);
  const [loading, setLoading] = useState(() => cachedArticles === undefined);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const refresh = useCallback(() => {
    setLoading(!cachedArticles?.length);
    setError(false);
    setRetry((value) => value + 1);
  }, []);
  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;
    let timeout = 0;
    const load = async () => {
      request?.abort();
      window.clearTimeout(timeout);
      request = new AbortController();
      const controller = request;
      timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/api/news', { signal: controller.signal, cache: 'no-cache' });
        const value = await response.json();
        if (!response.ok || value.ok !== true || !Array.isArray(value.articles)) throw new Error();
        if (active && !controller.signal.aborted) { cachedArticles = value.articles; setArticles(value.articles); setError(false); }
      } catch {
        if (active && request === controller) setError(true);
      } finally {
        if (active && request === controller) { setLoading(false); window.clearTimeout(timeout); }
      }
    };
    void load();
    const visible = () => { if (!document.hidden) void load(); };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zhifan-news') : null;
    if (channel) channel.onmessage = () => { void load(); };
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    const interval = window.setInterval(visible, 60000);
    return () => {
      active = false; request?.abort(); window.clearTimeout(timeout); window.clearInterval(interval);
      channel?.close(); window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible);
    };
  }, [retry]);
  return { articles, loading, error, refresh };
}
