import { EquipmentComparePage } from "@/components/EquipmentPages";

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/equipment/compare">) {
  const [{ code }, q] = await Promise.all([params, searchParams]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <EquipmentComparePage code={decodeURIComponent(code)} a={one(q.a)} b={one(q.b)} />;
}
