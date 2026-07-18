import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { StepProgress } from "@/components/layout/StepProgress";

export const Route = createFileRoute("/workflow")({
  component: () => (
    <AppShell>
      <div className="space-y-6">
        <StepProgress />
        <Outlet />
      </div>
    </AppShell>
  ),
});
