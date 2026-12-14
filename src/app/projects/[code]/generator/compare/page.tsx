import { ComparePage } from "@/components/ProjectVersionPages";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/generator/compare">) {
  const [{ code }, q] = await Promise.all([params, searchParams]);
  return <ComparePage code={decodeURIComponent(code)} tool="generator" a={one(q.a)} b={one(q.b)} />;
}
