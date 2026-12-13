import { FileDetailPage } from "@/components/ProjectFilePages";

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/files/[id]">) {
  const p = await params;
  const v = (await searchParams).v;
  return <FileDetailPage code={decodeURIComponent(p.code)} id={Number(p.id)} version={typeof v === "string" ? Number(v) : null} />;
}
