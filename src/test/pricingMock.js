import { useEffect, useState } from 'react';

/**
 * For tests that mock api/pricingApi: a usePricingPlans built on the test's
 * own getPricingPlans, behaving like the real hook on a first visit (null,
 * then the list; [] if it fails).
 */
export function hookFrom(getPricingPlans) {
  return function usePricingPlans() {
    const [plans, setPlans] = useState(null);
    useEffect(() => {
      let live = true;
      Promise.resolve(getPricingPlans())
        .then((p) => { if (live) setPlans(p); })
        .catch(() => { if (live) setPlans([]); });
      return () => { live = false; };
    }, []);
    return plans;
  };
}
