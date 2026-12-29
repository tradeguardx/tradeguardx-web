/** Razorpay's checkout window. Loaded only on our payment page, never site-wide. */
const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('unavailable')));
    s.onerror = () => reject(new Error('unavailable'));
    document.head.appendChild(s);
  }).catch((err) => {
    loading = null; // the button tries again
    throw new Error('The payment window did not load. Check your connection or ad blocker, then try again.', { cause: err });
  });
  return loading;
}

/** Billed by Razorpay? The server stores their ids with this prefix. */
export const isRazorpayBilled = (subscription) => String(subscription?.externalSubscriptionId ?? '').startsWith('rzp_');
