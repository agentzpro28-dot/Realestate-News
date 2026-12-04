import { RegionPage, regionMetadata } from "@/components/RegionPage";

export const metadata = regionMetadata("tamilnadu");

export default function Page() {
  return <RegionPage region="tamilnadu" />;
}
