export type PlanSlug = "free" | "premium";

export type TierLimits = {
  businessLimit: number | null;
  staffLimit: number | null;
  activeProjectLimit: number | null;
  includesAdvancedReports: boolean;
  includesExport: boolean;
};

export const tierLimits: Record<PlanSlug, TierLimits> = {
  free: {
    businessLimit: 1,
    staffLimit: 0,
    activeProjectLimit: 10,
    includesAdvancedReports: false,
    includesExport: false,
  },
  premium: {
    businessLimit: null,
    staffLimit: null,
    activeProjectLimit: null,
    includesAdvancedReports: true,
    includesExport: true,
  },
};

export function canCreateBusiness(plan: PlanSlug, currentBusinessCount: number) {
  const limit = tierLimits[plan].businessLimit;
  return limit === null || currentBusinessCount < limit;
}

export function canInviteStaff(plan: PlanSlug, currentStaffCount: number) {
  const limit = tierLimits[plan].staffLimit;
  return limit === null || currentStaffCount < limit;
}

export function canCreateActiveProject(
  plan: PlanSlug,
  currentActiveProjectCount: number,
) {
  const limit = tierLimits[plan].activeProjectLimit;
  return limit === null || currentActiveProjectCount < limit;
}
