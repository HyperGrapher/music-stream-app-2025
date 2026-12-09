/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";

/** @type {import("next").NextConfig} */
const config = {
    images: {
        remotePatterns: [new URL('https://placehold.co/**'), new URL('https://loremflickr.com/**')],
      },
    // Embeds may be framed anywhere; every other page only by itself (clickjacking).
    async headers() {
        // Hardening for every route (secret links keep their token out of the Referer header).
        const hardening = [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ];
        return [
            { source: "/sitemap.xml", headers: [{ key: "Cache-Control", value: "public, s-maxage=3600, stale-while-revalidate=86400" }] },
            { source: "/embed/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }, ...hardening] },
            { source: "/((?!embed/).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }, { key: "X-Frame-Options", value: "SAMEORIGIN" }, ...hardening] },
        ];
    },
};


export default config;
