import type { Metadata } from "next";
import { PipelineBoard } from "@/components/pipeline/PipelineBoard";

export const metadata: Metadata = {
  title: "选题看板",
};

export default function PipelinePage() {
  return <PipelineBoard />;
}
