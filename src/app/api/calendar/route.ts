import { isCalendarMonth } from "@/domain/calendar";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readCalendarMonth } from "@/lib/calendar/month";
import { saveCalendarSchedule, saveMonthlyPlanningNotes } from "@/app/(app)/workspace/actions";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month");
  if (!isCalendarMonth(month)) return Response.json({ error: "Bulan tidak valid." }, { status: 400, headers });

  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) {
      return Response.json({ error: "Sesi atau akses bisnis tidak tersedia." }, { status: access.status, headers });
    }
    return Response.json(await readCalendarMonth(access.business.id, month, access.ledger), { headers });
  } catch (error) {
    console.error("Calendar month read failed", error);
    return Response.json({ error: "Kalender gagal dimuat." }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403, headers });
  }

  try {
    const body = await request.formData();
    const kind = body.get("kind");
    if (kind === "notes") {
      const result = await saveMonthlyPlanningNotes(body);
      return Response.json(result, { status: result.status ?? 200, headers });
    }
    const id = body.get("requestId");
    if ((kind !== "task" && kind !== "agenda") || typeof id !== "string") {
      return Response.json({ error: "Permintaan jadwal tidak valid." }, { status: 400, headers });
    }
    const result = await saveCalendarSchedule(kind, id, body);
    return Response.json(result, { status: result.status ?? (result.error ? 422 : 200), headers });
  } catch (error) {
    console.error("Calendar creation failed", error);
    return Response.json({ error: "Jadwal belum dapat dikonfirmasi. Silakan coba lagi." }, { status: 500, headers });
  }
}
