import { createClient } from "@/lib/supabase/server";
import { buildChairCommandCenter } from "@/lib/operational-memory/chair-command-center";
import { ChairCommandCenterView } from "@/components/chair/chair-command-center-view";

export default async function ChairCommandCenterPage() {
  const supabase = createClient();
  const data = await buildChairCommandCenter(supabase);
  return <ChairCommandCenterView data={data} />;
}
