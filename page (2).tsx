import type { Metadata } from "next";
import Shell from "@/components/Shell";
import CreateFlow from "@/components/CreateFlow";

export const metadata: Metadata = { title: "Create video" };

export default function CreatePage() {
  return (
    <Shell>
      <CreateFlow />
    </Shell>
  );
}
