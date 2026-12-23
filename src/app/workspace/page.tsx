import type { Metadata } from "next";
import { WorkspaceStudio } from "@/components/workspace/WorkspaceStudio";
import { StudioErrorBoundary } from "@/components/workspace/StudioErrorBoundary";

export const metadata: Metadata = {
  title: "Workspace",
  description:
    "Interactive 2D floor plan drafting and real-time Three.js 3D architectural visualization studio.",
};

export default function WorkspacePage() {
  return (
    <StudioErrorBoundary>
      <WorkspaceStudio />
    </StudioErrorBoundary>
  );
}
