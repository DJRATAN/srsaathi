import { createFileRoute } from "@tanstack/react-router";
import {
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
} from "date-fns";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  MapPin,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/employee/calendar")({
  head: () => ({
    meta: [{ title: "Calendar — TenantHub" }],
  }),
  component: EmployeeCalendarPage,
});

// ─── Sample events ────────────────────────────────────────────────────────────

interface CalendarEvent {
  id: number;
  title: string;
  date: Date;
  time?: string;
  location?: string;
  type: "meeting" | "outing" | "holiday" | "deadline";
}

const NOW = new Date();

const SAMPLE_EVENTS: CalendarEvent[] = [
  {
    id: 1,
    title: "Q3 All-Hands Meeting",
    date: new Date(NOW.getFullYear(), NOW.getMonth(), 14),
    time: "3:00 PM",
    location: "Main Conference Room",
    type: "meeting",
  },
  {
    id: 2,
    title: "Team Outing",
    date: new Date(NOW.getFullYear(), NOW.getMonth(), 21),
    time: "10:00 AM",
    location: "Riverside Park",
    type: "outing",
  },
  {
    id: 3,
    title: "Public Holiday",
    date: new Date(NOW.getFullYear(), NOW.getMonth(), 26),
    type: "holiday",
  },
  {
    id: 4,
    title: "Project Deadline",
    date: new Date(NOW.getFullYear(), NOW.getMonth() + 1, 5),
    time: "11:59 PM",
    type: "deadline",
  },
  {
    id: 5,
    title: "Quarterly Review",
    date: new Date(NOW.getFullYear(), NOW.getMonth() + 1, 12),
    time: "2:00 PM",
    location: "Board Room",
    type: "meeting",
  },
];

const EVENT_TYPE_CONFIG: Record<
  CalendarEvent["type"],
  { color: string; dot: string; bg: string }
> = {
  meeting: {
    color: "text-accent",
    dot: "bg-accent",
    bg: "bg-accent/10 border-accent/20",
  },
  outing: {
    color: "text-emerald-400",
    dot: "bg-emerald-400",
    bg: "bg-emerald-500/10 border-emerald-500/20",
  },
  holiday: {
    color: "text-amber-400",
    dot: "bg-amber-400",
    bg: "bg-amber-500/10 border-amber-500/20",
  },
  deadline: {
    color: "text-red-400",
    dot: "bg-red-400",
    bg: "bg-red-500/10 border-red-500/20",
  },
};

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ─── Page Component ───────────────────────────────────────────────────────────

function EmployeeCalendarPage() {
  const [currentMonth, setCurrentMonth] = useState<Date>(
    new Date(NOW.getFullYear(), NOW.getMonth(), 1),
  );
  const [selectedDay, setSelectedDay] = useState<Date | null>(NOW);

  // Build full calendar grid (pad to complete weeks)
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = endOfWeek(monthEnd);
  const calendarDays = eachDayOfInterval({ start: gridStart, end: gridEnd });

  // Events for selected day
  const selectedDayEvents = selectedDay
    ? SAMPLE_EVENTS.filter((e) => isSameDay(e.date, selectedDay))
    : [];

  // All upcoming events (sorted, from today)
  const upcomingEvents = SAMPLE_EVENTS.filter(
    (e) => e.date >= new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()),
  ).sort((a, b) => a.date.getTime() - b.date.getTime());

  const eventsOnDay = (day: Date) =>
    SAMPLE_EVENTS.filter((e) => isSameDay(e.date, day));

  return (
    <div className="h-full overflow-y-auto">
      {/* ── Header ── */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Calendar</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Company events, holidays, and important dates.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              className="size-9 rounded-lg border border-border hover:bg-panel hover:text-foreground text-muted-foreground flex items-center justify-center transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-bold text-foreground min-w-[130px] text-center">
              {format(currentMonth, "MMMM yyyy")}
            </span>
            <button
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              className="size-9 rounded-lg border border-border hover:bg-panel hover:text-foreground text-muted-foreground flex items-center justify-center transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Main layout ── */}
      <div className="px-8 py-6 flex gap-6 items-start">
        {/* ── Calendar grid ── */}
        <div className="flex-1 min-w-0">
          <div className="bg-panel border border-border rounded-2xl overflow-hidden">
            {/* Week day headers */}
            <div className="grid grid-cols-7 border-b border-border">
              {WEEK_DAYS.map((d) => (
                <div
                  key={d}
                  className="py-3 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7">
              {calendarDays.map((day, idx) => {
                const inMonth = isSameMonth(day, currentMonth);
                const today = isToday(day);
                const selected = selectedDay && isSameDay(day, selectedDay);
                const dayEvents = eventsOnDay(day);
                const isLastRow =
                  idx >= calendarDays.length - 7;

                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelectedDay(day)}
                    className={`relative flex flex-col items-center py-3 px-1 min-h-[72px] border-r border-b border-border last:border-r-0 transition-colors
                      ${isLastRow ? "border-b-0" : ""}
                      ${idx % 7 === 6 ? "border-r-0" : ""}
                      ${!inMonth ? "opacity-30" : ""}
                      ${selected ? "bg-accent/10" : "hover:bg-background/60"}
                    `}
                  >
                    {/* Day number */}
                    <span
                      className={`size-7 flex items-center justify-center rounded-full text-xs font-semibold transition-colors
                        ${today ? "bg-accent text-accent-foreground font-bold" : ""}
                        ${selected && !today ? "ring-2 ring-accent text-accent" : ""}
                        ${!today && !selected ? "text-foreground" : ""}
                      `}
                    >
                      {format(day, "d")}
                    </span>

                    {/* Event dots */}
                    {dayEvents.length > 0 && (
                      <div className="flex gap-0.5 mt-1.5 flex-wrap justify-center max-w-[40px]">
                        {dayEvents.slice(0, 3).map((e) => (
                          <span
                            key={e.id}
                            className={`size-1.5 rounded-full ${EVENT_TYPE_CONFIG[e.type].dot}`}
                          />
                        ))}
                        {dayEvents.length > 3 && (
                          <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Selected day detail ── */}
          {selectedDay && (
            <div className="mt-4 bg-panel border border-border rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Calendar className="size-4 text-accent" />
                <h3 className="text-sm font-bold text-foreground">
                  {format(selectedDay, "EEEE, MMMM d, yyyy")}
                  {isToday(selectedDay) && (
                    <span className="ml-2 text-[9px] font-bold uppercase tracking-widest bg-accent/10 text-accent px-2 py-0.5 rounded-full border border-accent/20">
                      Today
                    </span>
                  )}
                </h3>
              </div>

              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No events scheduled for this day.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDayEvents.map((e) => {
                    const cfg = EVENT_TYPE_CONFIG[e.type];
                    return (
                      <div
                        key={e.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border ${cfg.bg}`}
                      >
                        <span
                          className={`size-2 rounded-full mt-1.5 shrink-0 ${cfg.dot}`}
                        />
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs font-semibold ${cfg.color}`}>
                            {e.title}
                          </p>
                          {e.time && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <Clock className="size-3 text-muted-foreground" />
                              <span className="text-[10px] text-muted-foreground">
                                {e.time}
                              </span>
                            </div>
                          )}
                          {e.location && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <MapPin className="size-3 text-muted-foreground" />
                              <span className="text-[10px] text-muted-foreground">
                                {e.location}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Upcoming events sidebar ── */}
        <div className="w-72 shrink-0">
          <div className="bg-panel border border-border rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Calendar className="size-4 text-accent" />
              <h2 className="text-sm font-bold text-foreground">
                Upcoming Events
              </h2>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="text-center py-8">
                <Calendar className="size-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">
                  No upcoming events.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingEvents.map((e) => {
                  const cfg = EVENT_TYPE_CONFIG[e.type];
                  const isSelected =
                    selectedDay && isSameDay(e.date, selectedDay);

                  return (
                    <button
                      key={e.id}
                      onClick={() => {
                        setSelectedDay(e.date);
                        setCurrentMonth(
                          new Date(e.date.getFullYear(), e.date.getMonth(), 1),
                        );
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${cfg.bg} ${
                        isSelected
                          ? "ring-1 ring-accent/40"
                          : "hover:opacity-80"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {/* Date badge */}
                        <div className="shrink-0 w-10 text-center">
                          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                            {format(e.date, "MMM")}
                          </p>
                          <p className={`text-lg font-bold leading-none ${cfg.color}`}>
                            {format(e.date, "d")}
                          </p>
                        </div>

                        {/* Event info */}
                        <div className="flex-1 min-w-0 pt-0.5">
                          <p className={`text-xs font-semibold truncate ${cfg.color}`}>
                            {e.title}
                          </p>
                          {e.time && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <Clock className="size-2.5 text-muted-foreground shrink-0" />
                              <span className="text-[10px] text-muted-foreground">
                                {e.time}
                              </span>
                            </div>
                          )}
                          {e.location && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <MapPin className="size-2.5 text-muted-foreground shrink-0" />
                              <span className="text-[10px] text-muted-foreground truncate">
                                {e.location}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Legend ── */}
          <div className="mt-4 bg-panel border border-border rounded-2xl p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
              Legend
            </h3>
            <div className="space-y-2">
              {(
                Object.entries(EVENT_TYPE_CONFIG) as [
                  CalendarEvent["type"],
                  (typeof EVENT_TYPE_CONFIG)[CalendarEvent["type"]],
                ][]
              ).map(([type, cfg]) => (
                <div key={type} className="flex items-center gap-2">
                  <span className={`size-2 rounded-full shrink-0 ${cfg.dot}`} />
                  <span className="text-xs text-muted-foreground capitalize">
                    {type === "outing" ? "Team Outing" : type.charAt(0).toUpperCase() + type.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
