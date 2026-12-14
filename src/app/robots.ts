import type { MetadataRoute } from "next";

/** 検索エンジンに出すのはトップと規約だけ。ギルドやクエストのページは出さない */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/$", "/privacy", "/terms"],
      disallow: "/",
    },
  };
}
