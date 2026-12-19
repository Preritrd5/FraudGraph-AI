import React from "react";
import { WorkspaceRouteSkeleton } from "@/components/shared/loading/WorkspaceRouteSkeleton";

export default function Loading() {
  return <WorkspaceRouteSkeleton title="Transaction Replay" variant="table" />;
}
