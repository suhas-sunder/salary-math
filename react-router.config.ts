import type { Config } from "@react-router/dev/config";

// Netlify serves generated HTML, JS and CSS without request-time functions.
// Keep the existing Express/Docker build unchanged.
const staticNetlify = process.env.NETLIFY_STATIC_BUILD === "1";

export default (
  staticNetlify ? { ssr: false, prerender: true } : { ssr: true }
) satisfies Config;
