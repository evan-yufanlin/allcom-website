import { FileListPage } from "@/components/ProjectFilePages";

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/files">) {
  const tool = (await searchParams).tool;
  return <FileListPage code={decodeURIComponent((await params).code)} tool={typeof tool === "string" ? tool : ""} />;
}
