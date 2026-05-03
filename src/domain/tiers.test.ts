import { describe, expect, it } from "vitest";
import {
  canCreateActiveProject,
  canCreateBusiness,
  canInviteStaff,
} from "./tiers";

describe("tier limits", () => {
  it("keeps free tier to one business, no staff, and ten active projects", () => {
    expect(canCreateBusiness("free", 0)).toBe(true);
    expect(canCreateBusiness("free", 1)).toBe(false);
    expect(canInviteStaff("free", 0)).toBe(false);
    expect(canCreateActiveProject("free", 9)).toBe(true);
    expect(canCreateActiveProject("free", 10)).toBe(false);
  });

  it("allows premium tier to expand", () => {
    expect(canCreateBusiness("premium", 3)).toBe(true);
    expect(canInviteStaff("premium", 12)).toBe(true);
    expect(canCreateActiveProject("premium", 200)).toBe(true);
  });
});
