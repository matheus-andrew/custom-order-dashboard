"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultProjectTasks } from "@/domain/atelier-workflow";
import { projectStatuses } from "@/domain/project-status";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";

const projectSchema = z.object({
  clientId: z.string().uuid(),
  deadlineDate: z.string().optional(),
  estimatedCostAmount: z.coerce.number().min(0),
  name: z.string().min(2),
  notes: z.string().optional(),
  projectType: z.string().optional(),
  quotedAmount: z.coerce.number().min(0),
  status: z.enum(projectStatuses),
});

export async function createProjectAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = projectSchema.parse({
    clientId: formData.get("clientId"),
    deadlineDate: formData.get("deadlineDate"),
    estimatedCostAmount: formData.get("estimatedCostAmount"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    projectType: formData.get("projectType"),
    quotedAmount: formData.get("quotedAmount"),
    status: formData.get("status"),
  });
  const supabase = await createClient();

  const { data: createdProject, error } = await supabase
    .from("projects")
    .insert({
      business_id: business.id,
      client_id: payload.clientId,
      deadline_date: payload.deadlineDate || null,
      estimated_cost_amount: payload.estimatedCostAmount,
      name: payload.name,
      notes: payload.notes || null,
      project_type: payload.projectType || null,
      quoted_amount: payload.quotedAmount,
      status: payload.status,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) {
    redirect(`/projects/new?error=${encodeURIComponent(error.message)}`);
  }

  if (createdProject) {
    const { error: tasksError } = await supabase.from("project_tasks").insert(
      defaultProjectTasks.map((title, index) => ({
        business_id: business.id,
        project_id: createdProject.id,
        sort_order: index + 1,
        title,
      })),
    );

    if (tasksError) {
      redirect(`/projects/new?error=${encodeURIComponent(tasksError.message)}`);
    }
  }

  redirect("/projects");
}

const updateProjectSchema = z.object({
  deadlineDate: z.string().optional(),
  estimatedCostAmount: z.coerce.number().min(0),
  name: z.string().min(2),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  projectType: z.string().optional(),
  quotedAmount: z.coerce.number().min(0),
  status: z.enum(projectStatuses),
});

export async function updateProjectAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = updateProjectSchema.parse({
    deadlineDate: formData.get("deadlineDate"),
    estimatedCostAmount: formData.get("estimatedCostAmount"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    projectType: formData.get("projectType"),
    quotedAmount: formData.get("quotedAmount"),
    status: formData.get("status"),
  });
  const supabase = await createClient();

  const deliveredAt = payload.status === "delivered" ? new Date().toISOString() : null;
  const completedAt = payload.status === "completed" ? new Date().toISOString() : null;

  const { error } = await supabase
    .from("projects")
    .update({
      completed_at: completedAt,
      deadline_date: payload.deadlineDate || null,
      delivered_at: deliveredAt,
      estimated_cost_amount: payload.estimatedCostAmount,
      name: payload.name,
      notes: payload.notes || null,
      project_type: payload.projectType || null,
      quoted_amount: payload.quotedAmount,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.projectId);

  if (error) {
    redirect(
      `/projects/${payload.projectId}/edit?error=${encodeURIComponent(
        error.message,
      )}`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect(`/projects/${payload.projectId}`);
}
