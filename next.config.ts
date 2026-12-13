import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // 參考檔案上傳：單檔 4 MB（docs/project-files-spec.md 第 2 節）；Vercel 請求上限 4.5 MB
      bodySizeLimit: "4.5mb",
    },
  },
};

export default nextConfig;
