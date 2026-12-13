import { FileUploadPage } from "@/components/ProjectFilePages";

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/files/new">) {
  const tool = (await searchParams).tool;
  return <FileUploadPage code={decodeURIComponent((await params).code)} tool={typeof tool === "string" ? tool : ""} />;
}
