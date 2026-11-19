import { CalendarInteractions } from "@/app/(app)/calendar/calendar-interactions";
import { atelierProjectStatuses, currentJakartaDate } from "@/domain/atelier-production";
import { calendarLocation } from "@/domain/calendar";
import { requireCurrentBusiness } from "@/lib/business-context";
import { readCalendarMonth } from "@/lib/calendar/month";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (typeof value === "string") params.set(name, value);
  }
  const today = currentJakartaDate();
  const location = calendarLocation(params, today);
  const business = await requireCurrentBusiness();
  const initialMonth = await readCalendarMonth(business.id, location.month);

  return (
    <CalendarInteractions
      key={business.id}
      initialLocation={location}
      initialMonth={initialMonth}
      statuses={atelierProjectStatuses}
      today={today}
    />
  );
}
