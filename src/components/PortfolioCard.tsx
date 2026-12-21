import Image from "next/image";
import Link from "next/link";
import type { PortfolioItem } from "@/data/portfolio";

/** 實績卡片：有照片者顯示封面並連到案例頁；無照片者維持斜線底圖框。 */
export default function PortfolioCard({ item, showCategory = false }: { item: PortfolioItem; showCategory?: boolean }) {
  const cover = item.photos?.[0];
  const body = (
    <>
      {cover ? (
        <div className="relative aspect-[4/3] overflow-hidden bg-accent-soft">
          <Image
            src={cover.src}
            alt={`${item.title}　${cover.alt}`}
            fill
            sizes="(max-width: 640px) 100vw, 336px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <span className="absolute right-2 bottom-2 bg-black/55 px-1.5 py-0.5 font-mono text-[0.66rem] text-white">
            {item.photos!.length} 張照片
          </span>
        </div>
      ) : (
        <div className="flex aspect-[4/3] items-end bg-[repeating-linear-gradient(45deg,var(--line)_0,var(--line)_1px,transparent_1px,transparent_14px)] bg-accent-soft p-2.5">
          <span className="font-mono text-[0.68rem] text-muted">{item.id.toUpperCase()}</span>
        </div>
      )}
      <div className="p-4">
        {showCategory && <div className="mb-1 text-[0.7rem] font-semibold tracking-wide text-accent">{item.category}</div>}
        <h3 className="text-[0.92rem] font-bold leading-snug">{item.title}</h3>
        <p className="mt-1 text-[0.8rem] text-muted">{item.description}</p>
        {cover && <p className="mt-2 text-[0.78rem] font-semibold text-accent group-hover:underline">查看照片 →</p>}
      </div>
    </>
  );
  return cover ? (
    <Link href={`/portfolio/${item.id}`} className="group block border border-line hover:border-accent">
      {body}
    </Link>
  ) : (
    <div className="border border-line">{body}</div>
  );
}
