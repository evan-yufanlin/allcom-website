import { EquipmentEditPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment/[id]">) {
  const { code, id } = await params;
  return <EquipmentEditPage code={decodeURIComponent(code)} id={id} />;
}
