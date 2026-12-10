import { EquipmentVersionsPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment/versions">) {
  return <EquipmentVersionsPage code={decodeURIComponent((await params).code)} />;
}
