import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { portfolio } from "@/data/portfolio";

export const dynamicParams = false;

const withPhotos = portfolio.filter((p) => p.photos?.length);

export function generateStaticParams() {
  return withPhotos.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/portfolio/[id]">): Promise<Metadata> {
  const { id } = await params;
  const item = withPhotos.find((p) => p.id === id);
  return item ? { title: item.title, description: `${item.category}｜${item.description}` } : {};
}

export default async function PortfolioItemPage({ params }: PageProps<"/portfolio/[id]">) {
  const { id } = await params;
  const item = withPhotos.find((p) => p.id === id);
  if (!item) notFound();
  const photos = item.photos!;

  return (
    <>
      <section className="border-b border-line px-5 pt-11 pb-7">
        <div className="mx-auto max-w-2xl">
          <Link href="/portfolio" className="text-[0.8rem] font-semibold text-accent hover:underline">
            ← 實績案例
          </Link>
          <span className="eyebrow mt-4 block">{item.category}</span>
          <h1 className="mt-2 text-[1.5rem] font-extrabold leading-snug">{item.title}</h1>
          <p className="mt-2 text-[0.92rem] text-muted">{item.description}</p>
        </div>
      </section>

      <section className="px-5 py-9">
        <div className="mx-auto grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
          {photos.map((ph, i) => (
            <figure key={ph.src} className={ph.width > ph.height ? "sm:col-span-2" : ""}>
              <Image
                src={ph.src}
                width={ph.width}
                height={ph.height}
                alt={`${item.title}　${ph.alt}`}
                sizes={ph.width > ph.height ? "(max-width: 672px) 100vw, 672px" : "(max-width: 640px) 100vw, 336px"}
                className="h-auto w-full border border-line bg-accent-soft"
                preload={i === 0}
              />
              <figcaption className="mt-1.5 text-[0.76rem] text-muted">{ph.alt}</figcaption>
            </figure>
          ))}
        </div>
        {item.credit && <p className="mx-auto mt-6 max-w-2xl text-[0.78rem] text-muted">{item.credit}</p>}
      </section>
    </>
  );
}
