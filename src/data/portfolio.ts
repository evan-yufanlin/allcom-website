export type PortfolioCategory = "公共工程" | "廠辦" | "住宅開發";

export interface PortfolioPhoto {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface PortfolioItem {
  id: string;
  category: PortfolioCategory;
  title: string;
  description: string;
  /** 第一張為封面；照片放在 public/portfolio/<id>/，上傳前須移除 EXIF（含 GPS）。 */
  photos?: PortfolioPhoto[];
  /** 照片來源標註（提供者要求使用時須標註）。 */
  credit?: string;
}

const L = (n: string, alt: string): PortfolioPhoto => ({ src: `/portfolio/county-library/${n}.jpg`, width: 1567, height: 1045, alt });
const P = (n: string, alt: string): PortfolioPhoto => ({ src: `/portfolio/county-library/${n}.jpg`, width: 1045, height: 1567, alt });

// 決定將案名/業主匿名化處理，不具名呈現。
export const portfolio: PortfolioItem[] = [
  // 廠辦
  {
    id: "fab-office",
    category: "廠辦",
    title: "半導體廠區辦公大樓新建工程",
    description: "MEP 標機電系統規劃設計｜40,000 M²",
  },
  {
    id: "postal-center",
    category: "廠辦",
    title: "公家機構資訊中心新建工程",
    description: "機電系統整合設計｜28,355 M²",
  },
  {
    id: "wind-plant",
    category: "廠辦",
    title: "港區風力發電設備廠房（一、二期）",
    description: "機電空調系統設計｜合計約 14,248 M²",
  },
  {
    id: "pharma-park",
    category: "廠辦",
    title: "國際藥廠生產園區機電工程",
    description: "機電系統規劃設計｜21,659 M²",
  },
  {
    id: "electronics-plant",
    category: "廠辦",
    title: "電子零組件廠新建工程",
    description: "機電空調系統設計（含無塵室 10K）｜61,000 M²",
  },
  {
    id: "electronics-plant-2",
    category: "廠辦",
    title: "電子廠二期新建工程",
    description: "機電系統規劃設計｜25,000 M²",
  },
  {
    id: "pharma-warehouse",
    category: "廠辦",
    title: "製藥廠倉庫新建工程",
    description: "機電系統規劃設計",
  },
  {
    id: "compound-semi",
    category: "廠辦",
    title: "化合物半導體廠電氣工程",
    description: "電氣系統設計｜7,000 KW",
  },
  {
    id: "factory-expansion",
    category: "廠辦",
    title: "廠房新建工程",
    description: "機電系統規劃設計",
  },

  // 公共工程
  {
    id: "county-library",
    category: "公共工程",
    title: "縣立圖書館新建工程",
    description: "機電設計｜7,000 M²",
    photos: [
      L("01", "圖書館正面夜景"),
      L("02", "圖書館與周邊街區鳥瞰（傍晚）"),
      L("03", "圖書館與前方草坪鳥瞰（白天）"),
      L("04", "圖書館與前廣場夜景"),
      P("05", "圖書館入口步道夜景"),
      P("06", "圖書館外牆木格柵與玻璃帷幕"),
      L("07", "室內挑高空間"),
    ],
    credit: "圖片提供：寬和建築　攝影：丰宇影像",
  },
  {
    id: "elementary-school",
    category: "公共工程",
    title: "國小校園整體規劃暨老舊校舍拆除重建工程",
    description: "機電設計",
  },
  {
    id: "university-lab",
    category: "公共工程",
    title: "大學海洋生物培育館新建工程",
    description: "機電空調設計",
  },
  {
    id: "hospital-renovation",
    category: "公共工程",
    title: "醫院急診大樓及醫療大樓裝修案",
    description: "機電空調設計｜9,500 萬",
  },
  {
    id: "medical-center",
    category: "公共工程",
    title: "醫學中心門診整修工程",
    description: "機電設計",
  },
  {
    id: "public-market",
    category: "公共工程",
    title: "公有零售市場及攤集場(區)水電設備改善工程",
    description: "設計監造技術服務（開口契約）｜約 3,460 萬",
  },

  // 住宅開發
  {
    id: "residential-green",
    category: "住宅開發",
    title: "集合住宅新建工程",
    description: "綠建築候選標章（銀級）空調節能評估",
  },
  {
    id: "residential-highrise",
    category: "住宅開發",
    title: "高層集合住宅新建工程",
    description: "機電系統規劃設計",
  },
  {
    id: "mixed-use-building",
    category: "住宅開發",
    title: "住商大樓統包工程",
    description: "機電系統規劃設計",
  },
];

/** 首頁精選：有照片的案例優先。 */
export function featuredPortfolio(n: number): PortfolioItem[] {
  return [...portfolio.filter((p) => p.photos?.length), ...portfolio.filter((p) => !p.photos?.length)].slice(0, n);
}

export const portfolioCategories: PortfolioCategory[] = ["廠辦", "公共工程", "住宅開發"];
