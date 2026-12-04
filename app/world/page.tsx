import { RegionPage, regionMetadata } from "@/components/RegionPage";

export const metadata = regionMetadata("world");

export default function Page() {
  return <RegionPage region="world" />;
}
