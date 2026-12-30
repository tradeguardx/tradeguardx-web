import { useEffect, useState } from 'react';
import { listPublicReviews } from '../api/reviewsApi';

/** The live public reviews, newest first; null while loading, false if they could not be loaded. */
export function usePublicReviews() {
  const [data, setData] = useState(null);
  useEffect(() => {
    const ctrl = new AbortController();
    listPublicReviews({ limit: 50, signal: ctrl.signal })
      .then((d) => setData(d?.stats && Array.isArray(d.reviews) ? d : false))
      .catch(() => { if (!ctrl.signal.aborted) setData(false); });
    return () => ctrl.abort();
  }, []);
  return data;
}
