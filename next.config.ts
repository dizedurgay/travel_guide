import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "@huggingface/transformers", "onnxruntime-node", "sharp"],
  async headers() {
    return [
      {
        // Service worker her açılışta tazelensin (yeni sürüm hemen devreye girsin)
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  webpack: (config, { dev }) => {
    if (dev) {
      // data/ (eski SQLite dosyası, çeviri modelleri) değiştikçe dev sunucusu yeniden derleme yapmasın
      config.watchOptions = {
        ...config.watchOptions,
        ignored: ["**/node_modules/**", "**/.git/**", "**/data/**", "**/data-raw/**"],
      };
    }
    return config;
  },
};

export default withNextIntl(nextConfig);
