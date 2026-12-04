import { RegionPage, regionMetadata } from "@/components/RegionPage";

export const metadata = regionMetadata("india");

export default function Page() {
  return <RegionPage region="india" />;
}
