import type { AtelierDecisionStatus } from "@/domain/atelier-production";

export type DecisionSnapshot = {
  projects: { id: string; name: string }[];
  decisions: {
    assigned_to: string | null;
    id: string;
    notes: string | null;
    project_id: string;
    projects: { name: string } | null;
    reviewer_region: string | null;
    status: AtelierDecisionStatus;
    target_date: string | null;
    title: string;
    updated_at: string;
  }[];
};
