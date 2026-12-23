// A what-if plan that touches no page state. The page and the shared bridge both use it.
import { Planner } from "./planner.js";

/**
 * Build a plan from the given arguments without changing the page.
 *
 * :param args: examDate, minutesPerDay, studyDaysPerWeek and topics [{name, hours}].
 * :param today: Today's date as YYYY-MM-DD.
 * :return: The plan as plain data, or {ok: false, reason, field}.
 */
export function previewPlan(args, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.examDate || "") || Number.isNaN(Planner.parseDay(args.examDate))) {
    return { ok: false, reason: "The exam date must look like 2027-01-25.", field: "examDate" };
  }
  if (Planner.parseDay(args.examDate) <= Planner.parseDay(today)) {
    return { ok: false, reason: `The exam date must be after today (${today}).`, field: "examDate" };
  }
  const topics = (args.topics || []).map((t) => ({ name: String(t.name || "").trim(), hours: Number(t.hours) }));
  if (!topics.length || topics.some((t) => !t.name || !(t.hours >= 0.25 && t.hours <= 40))) {
    return { ok: false, reason: "Give at least one topic, each with a name and 0.25 to 40 hours.", field: "topics" };
  }
  const plan = Planner.buildPlan({
    today,
    exam: args.examDate,
    topics,
    daysPerWeek: args.studyDaysPerWeek || 5,
    minutesPerDay: args.minutesPerDay || 60,
  });
  if (plan.error) {
    return { ok: false, reason: plan.error, field: "topics" };
  }
  return {
    today,
    warning: plan.overloaded ? `More than fits at ${plan.budget} min a day.` : null,
    days: plan.days.map((d) => ({ date: d.date, minutes: d.minutes, sessions: d.sessions.map((s) => ({ topic: s.topic, kind: s.kind, minutes: s.minutes })) })),
  };
}
