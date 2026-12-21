import type { MetadataRoute } from "next";
import { newsWithPage } from "@/data/news";
import { portfolio } from "@/data/portfolio";

const siteUrl = "https://www.allcom.com.tw";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/services",
    "/about",
    "/portfolio",
    "/news",
    "/tools",
    "/tools/distribution-room",
    "/tools/lightning",
    "/tools/transformers",
    "/tools/substation",
    "/tools/generator",
    "/tools/telecom",
    "/tools/parking-ventilation",
    "/tools/water-supply",
    "/tools/fire-water",
    "/contact",
    ...portfolio.filter((p) => p.photos?.length).map((p) => `/portfolio/${p.id}`),
    ...newsWithPage.map((n) => `/news/${n.slug}`),
  ];
  return routes.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date(),
  }));
}
