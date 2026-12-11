import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev only: the portal is opened from the LAN address as well as localhost.
  // Without this, Next blocks the dev assets and the session request fails in the browser.
  allowedDevOrigins: ["10.0.0.182"],
  // Station Fuelings moved under Stations; old links (notifications, bookmarks) still work.
  redirects() {
    return [{ source: "/fuelings/:path*", destination: "/stations/fuelings/:path*", permanent: true }]
  },
  experimental: {
    serverActions: {
      // Workflow documents (proof of payment, receipts, EPRA lists) are uploaded through a server action.
      // The ERP applies its own file-size limit too. Override with PORTAL_UPLOAD_LIMIT, e.g. "25mb".
      bodySizeLimit: (process.env.PORTAL_UPLOAD_LIMIT ?? "10mb") as `${number}mb`,
    },
  },
};

export default nextConfig;
