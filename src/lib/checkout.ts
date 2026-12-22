// Keep mock access separate from the paid flag, even if a dev cookie is reused.
// Development uses the demo checkout by default. A live site must ask for it, because it gives access for free.
const setting = process.env.PETCARE_DEMO_CHECKOUT;
export const demoCheckoutEnabled =
  process.env.NODE_ENV === 'development' ? setting !== 'false' : setting === 'true';
