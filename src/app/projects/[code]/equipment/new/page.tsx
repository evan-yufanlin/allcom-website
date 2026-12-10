import { EquipmentEditPage } from "@/components/EquipmentPages";

export default async function Page({ params, searchParams }: PageProps<"/projects/[code]/equipment/new">) {
  const [{ code }, q] = await Promise.all([params, searchParams]);
  const from = Array.isArray(q.from) ? q.from[0] : q.from;
  return <EquipmentEditPage code={decodeURIComponent(code)} from={from} />;
}
