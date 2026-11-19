import { readFile } from "node:fs/promises";
import pg from "pg";

function args() {
  return Object.fromEntries(process.argv.slice(2).map((arg) => {
    const [key, ...parts] = arg.replace(/^--/, "").split("=");
    return [key, parts.length ? parts.join("=") : true];
  }));
}

const options = args();
const connectionString = process.env.LEDGER_MIGRATION_URL;
const expectedHost = process.env.LEDGER_MIGRATION_HOST;
if (!connectionString || !expectedHost || new URL(connectionString).hostname !== expectedHost || expectedHost.includes("-pooler")) {
  throw new Error("Set LEDGER_MIGRATION_HOST and a direct LEDGER_MIGRATION_URL for the intended Neon branch.");
}

const client = new pg.Client({ connectionString });
await client.connect();
try {
  if (options["list-businesses"]) {
    const { rows } = await client.query("select id, name from public.businesses order by created_at");
    for (const row of rows) console.log(`${row.id}\t${row.name}`);
    if (!rows.length) console.log("No businesses found.");
  } else {
    if (!options.file || !options["business-id"]) {
      throw new Error("Usage: node scripts/import-atelier-site-data.mjs --file=<json> --business-id=<uuid>; use --list-businesses to inspect destinations.");
    }
    const input = JSON.parse(await readFile(options.file, "utf8"));
    if (input.version !== 1 || input.complete !== true || !input.sourceSiteId || !Array.isArray(input.projects) || !Array.isArray(input.clients)) {
      throw new Error("Import file is incomplete or has an unsupported format.");
    }
    const active = input.projects.filter((row) => {
      const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      return !payload.deleted && !payload.mergedInto && payload.demo !== true;
    });
    if (active.length !== input.expectedActiveProjects) {
      throw new Error(`Expected ${input.expectedActiveProjects} active projects but found ${active.length}.`);
    }
    const projectIds = new Set();
    const workIds = [];
    for (const row of active) {
      const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      if (!row.id || !payload.name || typeof payload.status !== "string" || !Array.isArray(payload.work)) {
        throw new Error(`Project ${row.id ?? "(missing id)"} has incomplete project/work data.`);
      }
      if (projectIds.has(row.id)) throw new Error(`Duplicate source project id ${row.id}.`);
      projectIds.add(row.id);
      for (const [index, work] of payload.work.entries()) {
        if (!work.name) throw new Error(`Project ${row.id} work item ${index} has no title.`);
        workIds.push(`${row.id}:work:${index}`);
      }
      for (const key of ["timeline", "events", "materials", "decisions", "quality"]) {
        if (payload[key] != null && !Array.isArray(payload[key])) throw new Error(`Project ${row.id} has malformed ${key} data.`);
      }
    }
    if (!input.monthNotes || !Array.isArray(input.monthNotes)) throw new Error("Monthly planning notes must be included, even when empty.");

    await client.query("begin");
    const business = await client.query("select id from public.businesses where id = $1", [options["business-id"]]);
    if (business.rowCount !== 1) throw new Error("Destination business id was not found on this Neon branch.");
    const clientBySourceId = new Map();
    for (const source of input.clients) {
      if (!source.id || !source.name) throw new Error("A source client is missing its id or name.");
      await client.query(`
        insert into public.clients (business_id, name, phone, source_site_client_id)
        values ($1, $2, $3, $4)
        on conflict (business_id, source_site_client_id) where source_site_client_id is not null do nothing
      `, [options["business-id"], source.name, source.phone || null, source.id]);
      const result = await client.query("select id from public.clients where business_id = $1 and source_site_client_id = $2", [options["business-id"], source.id]);
      clientBySourceId.set(source.id, result.rows[0].id);
    }

    for (const row of active) {
      const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      const explicitClient = payload.client ? input.clients.find((source) => source.id === payload.client || source.name === payload.client) : null;
      await client.query(`
        insert into public.projects (
          business_id, client_id, name, project_type, status, quoted_amount,
          estimated_cost_amount, deadline_date, notes, financial_tracking_enabled,
          atelier_type, atelier_group, atelier_stage, atelier_owner, atelier_workflow,
          atelier_status, source_site_project_id
        ) values ($1, $2, $3, $4, 'inquiry', 0, 0, null, $5, false, $4, $6, $7, $8, $9, $10, $11)
        on conflict (business_id, source_site_project_id) where source_site_project_id is not null do nothing
      `, [options["business-id"], explicitClient ? clientBySourceId.get(explicitClient.id) : null,
        payload.name, payload.type || null, payload.note || null, payload.group || null, payload.stage || null,
        payload.owner || null, payload.workflow || null, payload.status || "Planning", row.id]);
      const projectResult = await client.query("select id from public.projects where business_id = $1 and source_site_project_id = $2", [options["business-id"], row.id]);
      const projectId = projectResult.rows[0].id;

      for (const [index, work] of payload.work.entries()) {
        const dates = String(work.workDates ?? "").split(",").map((value) => value.trim()).filter(Boolean);
        for (const date of [...dates, work.startDate, work.date].filter(Boolean)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
            throw new Error(`Invalid date ${date} in ${row.id}, work item ${index}.`);
          }
        }
        const taskStatus = work.status === "Done" || work.status === "Handover" || work.status === "Hand Over"
          ? "done"
          : work.status === "In Progress" || work.status === "Needs Checking" || work.status === "Check"
            ? "in_progress"
            : "pending";
        const sourceWorkId = `${row.id}:work:${index}`;
        await client.query(`
          insert into public.project_tasks (
            business_id, project_id, title, status, sort_order, due_date,
            completed_at, notes, work_category, work_subline, assigned_role,
            start_date, scheduled_dates, atelier_status, source_site_work_id, is_tentative
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::date[], $14, $15, $16)
          on conflict (business_id, source_site_work_id) where source_site_work_id is not null do nothing
        `, [options["business-id"], projectId, work.name, taskStatus, index + 1, work.date || null,
          taskStatus === "done" ? work.date || null : null, work.note || null, work.kind || null,
          work.subline || null, work.owner || null, work.startDate || null, dates,
          work.status || "Planning", sourceWorkId, work.tentative === true]);
      }

      const timelineItems = [...(payload.timeline ?? []), ...(payload.events ?? [])];
      for (const [index, event] of timelineItems.entries()) {
        const eventType = /fit/i.test(event.type ?? event.kind ?? event.title ?? event.name ?? "") ? "fitting"
          : /revis/i.test(event.type ?? event.kind ?? event.title ?? event.name ?? "") ? "revision"
            : /approv|acc/i.test(event.type ?? event.kind ?? event.title ?? event.name ?? "") ? "approval"
              : /pickup|delivery/i.test(event.type ?? event.kind ?? event.title ?? event.name ?? "") ? "pickup_delivery" : "note";
        const eventStatus = /cancel/i.test(event.status ?? "") ? "cancelled"
          : /done|complete|selesai/i.test(event.status ?? "") ? "completed" : "scheduled";
        const eventDate = event.scheduledAt ?? event.scheduled_at ?? event.date ?? null;
        const sourceEventId = event.id ?? `${row.id}:event:${index}`;
        await client.query(`
          insert into public.project_timeline_entries (
            business_id, project_id, entry_type, status, scheduled_at, notes,
            title, assigned_role, scheduled_time, timezone, is_tentative, source_site_event_id
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          on conflict (business_id, source_site_event_id) where source_site_event_id is not null do nothing
        `, [options["business-id"], projectId, eventType, eventStatus, eventDate,
          event.notes ?? event.note ?? null, event.title ?? event.name ?? null,
          event.assigned_role ?? event.owner ?? null, event.time ?? event.scheduledTime ?? null,
          event.timezone ?? "Asia/Jakarta", event.tentative === true, sourceEventId]);
      }

      for (const [index, decision] of (payload.decisions ?? []).entries()) {
        const decisionStatus = ["tentative", "approved", "changes_requested", "cancelled"].includes(decision.status)
          ? decision.status : "needs_checking";
        await client.query(`
          insert into public.project_decisions (business_id, project_id, title, status, assigned_to, reviewer_region, target_date, notes, source_site_decision_id)
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          on conflict (business_id, source_site_decision_id) where source_site_decision_id is not null do nothing
        `, [options["business-id"], projectId, decision.title ?? decision.name ?? `Keputusan ${index + 1}`,
          decisionStatus, decision.assigned_to ?? decision.owner ?? null, decision.reviewer_region ?? null,
          decision.target_date ?? decision.date ?? null, decision.notes ?? decision.note ?? null,
          decision.id ?? `${row.id}:decision:${index}`]);
      }

      for (const [index, material] of (payload.materials ?? []).entries()) {
        const materialStatus = ["needs_checking", "unavailable", "ordered", "ready", "cancelled"].includes(material.status)
          ? material.status : "planned";
        await client.query(`
          insert into public.project_material_needs (business_id, project_id, name, quantity, unit, status, target_date, notes, source_site_material_id)
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          on conflict (business_id, source_site_material_id) where source_site_material_id is not null do nothing
        `, [options["business-id"], projectId, material.name ?? material.title ?? `Bahan ${index + 1}`,
          material.quantity ?? null, material.unit ?? null, materialStatus,
          material.target_date ?? material.date ?? null, material.notes ?? material.note ?? null,
          material.id ?? `${row.id}:material:${index}`]);
      }

      for (const [index, check] of (payload.quality ?? []).entries()) {
        const rawStatus = String(check.status ?? "").toLowerCase();
        const checkStatus = /pass|done|lulus|complete|approved/.test(rawStatus) ? "passed"
          : /fail|revisi|repair|reject/.test(rawStatus) ? "failed"
            : /waiv|skip|not applicable/.test(rawStatus) ? "waived" : "pending";
        await client.query(`
          insert into public.project_quality_checks (business_id, project_id, title, status, sort_order, notes, source_site_quality_id)
          values ($1, $2, $3, $4, $5, $6, $7)
          on conflict (business_id, source_site_quality_id) where source_site_quality_id is not null do nothing
        `, [options["business-id"], projectId, check.title ?? check.name ?? `Pemeriksaan ${index + 1}`,
          checkStatus, index + 1, check.notes ?? check.note ?? null, check.id ?? `${row.id}:quality:${index}`]);
      }
    }

    for (const note of input.monthNotes) {
      if (!/^\d{4}-\d{2}(-\d{2})?$/.test(note.month)) throw new Error(`Invalid planning month ${note.month}.`);
      const month = note.month.length === 7 ? `${note.month}-01` : note.month;
      await client.query(`
        insert into public.monthly_planning_notes (business_id, month, focus, notes, source_site_month)
        values ($1, $2, $3, $4, $5)
        on conflict (business_id, month) do nothing
      `, [options["business-id"], month, note.focus ?? "", note.notes ?? "", note.month]);
    }

    const projectCount = await client.query("select count(*)::int as count from public.projects where business_id=$1 and source_site_project_id = any($2::text[])", [options["business-id"], [...projectIds]]);
    const taskCount = await client.query("select count(*)::int as count from public.project_tasks where business_id=$1 and source_site_work_id = any($2::text[])", [options["business-id"], workIds]);
    if (projectCount.rows[0].count !== active.length || taskCount.rows[0].count !== workIds.length) {
      throw new Error(`Import verification failed: ${projectCount.rows[0].count}/${active.length} projects and ${taskCount.rows[0].count}/${workIds.length} work items.`);
    }
    await client.query("commit");
    console.log(`Imported ${active.length} projects, ${workIds.length} work items, ${input.clients.length} clients, ${input.monthNotes.length} monthly notes.`);
  }
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(error.code ?? error.name, error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
