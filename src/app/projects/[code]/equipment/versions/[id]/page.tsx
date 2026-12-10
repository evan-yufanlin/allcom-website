import { EquipmentVersionViewPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment/versions/[id]">) {
  const { code, id } = await params;
  return <EquipmentVersionViewPage code={decodeURIComponent(code)} id={id} />;
}
