import type { NextConfig } from "next";

// خواندن از محیط، با مقدار پیش‌فرض خالی برای جلوگیری از خطا
const wordpressHostname = process.env.WORDPRESS_HOSTNAME || "";
const wordpressUrl = process.env.WORDPRESS_URL || "";
const sanityProjectId = process.env.SANITY_PROJECT_ID || "2pzbpxyu";
const sanityDataset = process.env.SANITY_DATASET || "production";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      ...(wordpressHostname
        ? [
            {
              protocol: "https" as const,
              hostname: wordpressHostname,
              port: "",
              pathname: "/wp-content/uploads/**",
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        port: "",
        pathname: `/images/${sanityProjectId}/${sanityDataset}/**`,
      },
    ],
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  async redirects() {
    // اگر آدرس وردپرس وجود نداشت، هیچ ریدایرکتی انجام نده
    if (!wordpressUrl) return [];
    
    return [
      {
        source: "/admin",
        destination: `${wordpressUrl}/wp-admin`,
        permanent: true,
      },
    ];
  },
};
console.log("WORDPRESS_HOSTNAME =", process.env.WORDPRESS_HOSTNAME);
export default nextConfig;