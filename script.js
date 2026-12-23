// Exam Runway page script. It builds one page object, App.page, that both the page's own
// controls and the assistant's actions call, so they follow the same rules.
import { Planner } from "./planner.js";

const STORE_KEY = "examrunway.agentic.v1";

/**
 * The page object: form values, the plan, ticked sessions and a version counter.
 */
class Page {
  /**
   * Create the page object and restore what the visitor saved in this browser.
   */
  constructor() {
    this.version = 0;
    this.form = { name: "My exam", exam: "", mins: 60, dpw: 5, topics: [] };
    this.plan = null;
    this.done = {};
    this.message = "";
    this.restore();
  }

  /**
   * Today's date as YYYY-MM-DD. A ?today= query parameter fixes it for demos and tests.
   *
   * :return: The date string.
   */
  today() {
    const fixed = globalThis.EXAM_RUNWAY_TODAY || (typeof location !== "undefined" ? new URLSearchParams(location.search).get("today") : null);
    return fixed || new Date().toISOString().slice(0, 10);
  }

  /**
   * Weekday name for a YYYY-MM-DD date, so the model needs no calendar.
   *
   * :param day: The date string.
   * :return: A string such as "Mon, 2027-01-04".
   */
  label(day) {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return `${names[new Date(Planner.parseDay(day) * 864e5).getUTCDay()]}, ${day}`;
  }

  /**
   * Load the saved form and ticks from localStorage, if any.
   */
  restore() {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(STORE_KEY) || "null");
      if (saved) {
        this.form = { ...this.form, ...saved.form };
        this.done = saved.done || {};
      }
    } catch (error) {
      // Saved data is optional.
    }
  }

  /**
   * Save the form and ticks in this browser.
   */
  persist() {
    try {
      globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ form: this.form, done: this.done }));
    } catch (error) {
      // Saving is optional.
    }
  }

  /**
   * Record a change: bump the version, save, and redraw the page.
   */
  changed() {
    this.version += 1;
    this.persist();
    this.render();
  }

  /**
   * The current state as plain JSON. It returns copies, never live objects.
   *
   * :return: Today, the form, the plan summary, progress and the version.
   */
  getState() {
    const today = this.today();
    const sessions = this.plan ? this.plan.days.flatMap((d) => d.sessions.map((s) => ({ ...s, id: this.sessionId(s), done: Boolean(this.done[this.sessionId(s)]) }))) : [];
    return {
      version: this.version,
      today: this.label(today),
      todayDate: today,
      exam: {
        name: this.form.name,
        date: this.form.exam || null,
        dateLabel: this.form.exam ? this.label(this.form.exam) : null,
        minutesPerDay: this.form.mins,
        studyDaysPerWeek: this.form.dpw,
      },
      topics: this.form.topics.map((t) => ({ name: t.name, hours: t.hours })),
      plan: this.plan ? {
        warning: this.plan.overloaded ? `This is more than fits at ${this.plan.budget} min a day.` : null,
        days: this.plan.days.map((d) => ({
          date: d.date,
          label: this.label(d.date),
          minutes: d.minutes,
          sessions: d.sessions.map((s) => ({ topic: s.topic, kind: s.kind, minutes: s.minutes, done: Boolean(this.done[this.sessionId(s)]) })),
        })),
        total: sessions.length,
        doneCount: sessions.filter((s) => s.done).length,
      } : null,
      message: this.message,
    };
  }

  /**
   * Build the id that ticks are stored under.
   *
   * :param s: A session with date, topic and kind.
   * :return: The id string.
   */
  sessionId(s) {
    return `${s.date}|${s.topic}|${s.kind}`;
  }

  /**
   * Change the exam name, date, minutes per day or study days per week.
   *
   * :param args: Any of name, date, minutesPerDay, studyDaysPerWeek.
   * :return: The new state, or {ok: false, reason, field} and nothing changes.
   */
  setExam(args) {
    const next = { ...this.form };
    if (args.name !== undefined) {
      if (!String(args.name).trim()) {
        return { ok: false, reason: "The exam name cannot be empty.", field: "name" };
      }
      next.name = String(args.name).trim().slice(0, 80);
    }
    if (args.date !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || Number.isNaN(Planner.parseDay(args.date))) {
        return { ok: false, reason: "The exam date must look like 2027-01-25.", field: "date" };
      }
      if (Planner.parseDay(args.date) <= Planner.parseDay(this.today())) {
        return { ok: false, reason: `The exam date must be after today (${this.today()}).`, field: "date" };
      }
      next.exam = args.date;
    }
    if (args.minutesPerDay !== undefined) {
      if (!Number.isInteger(args.minutesPerDay) || args.minutesPerDay < 15 || args.minutesPerDay > 480) {
        return { ok: false, reason: "Minutes per day must be a whole number from 15 to 480.", field: "minutesPerDay" };
      }
      next.mins = args.minutesPerDay;
    }
    if (args.studyDaysPerWeek !== undefined) {
      if (!Number.isInteger(args.studyDaysPerWeek) || args.studyDaysPerWeek < 1 || args.studyDaysPerWeek > 7) {
        return { ok: false, reason: "Study days per week must be a whole number from 1 to 7.", field: "studyDaysPerWeek" };
      }
      next.dpw = args.studyDaysPerWeek;
    }
    this.form = next;
    this.message = "";
    this.changed();
    return this.getState();
  }

  /**
   * Replace the topic list.
   *
   * :param topics: A list of {name, hours}.
   * :return: The new state, or {ok: false, reason, field} and nothing changes.
   */
  setTopics(topics) {
    if (!Array.isArray(topics) || topics.length === 0) {
      return { ok: false, reason: "Give at least one topic.", field: "topics" };
    }
    const clean = [];
    for (const t of topics) {
      const name = String(t.name || "").trim();
      const hours = Number(t.hours);
      if (!name) {
        return { ok: false, reason: "Every topic needs a name.", field: "topics" };
      }
      if (!(hours >= 0.25 && hours <= 40)) {
        return { ok: false, reason: `Hours for "${name}" must be between 0.25 and 40.`, field: "topics" };
      }
      clean.push({ name: name.slice(0, 80), hours });
    }
    if (new Set(clean.map((t) => t.name.toLowerCase())).size !== clean.length) {
      return { ok: false, reason: "Two topics have the same name.", field: "topics" };
    }
    this.form = { ...this.form, topics: clean };
    this.message = "";
    this.changed();
    return this.getState();
  }

  /**
   * Build the plan from the current form. Ticks of sessions that stay in the plan are kept.
   *
   * :return: The new state, or {ok: false, reason, field} and nothing changes.
   */
  makePlan() {
    if (!this.form.exam) {
      return { ok: false, reason: "Set the exam date first.", field: "date" };
    }
    const plan = Planner.buildPlan({
      today: this.today(),
      exam: this.form.exam,
      topics: this.form.topics,
      daysPerWeek: this.form.dpw,
      minutesPerDay: this.form.mins,
    });
    if (plan.error) {
      return { ok: false, reason: plan.error, field: "topics" };
    }
    this.plan = plan;
    this.message = "";
    this.changed();
    return this.getState();
  }

  /**
   * Tick or untick one session of the plan.
   *
   * :param args: date, topic, kind and done.
   * :return: The new state, or {ok: false, reason} when no such session exists.
   */
  markSession(args) {
    if (!this.plan) {
      return { ok: false, reason: "There is no plan yet. Make a plan first.", field: "date" };
    }
    const found = this.plan.days.flatMap((d) => d.sessions).find((s) => s.date === args.date && s.topic === args.topic && s.kind === args.kind);
    if (!found) {
      return { ok: false, reason: "No such session in the plan. Check the date, topic and kind in the plan.", field: "topic" };
    }
    this.done[this.sessionId(found)] = Boolean(args.done);
    this.changed();
    return this.getState();
  }

  /**
   * Calendar file text for the current plan.
   *
   * :return: The .ics text, or null when there is no plan.
   */
  calendar() {
    return this.plan ? Planner.toICS(this.plan, this.form.name || "Exam") : null;
  }

  /**
   * Draw the form values and the plan. A page without DOM (tests) does nothing.
   */
  render() {
    if (typeof document === "undefined" || !document.getElementById("plan-out")) {
      return;
    }
    const $ = (id) => document.getElementById(id);
    const set = (id, v) => { if ($(id) && $(id) !== document.activeElement) { $(id).value = v; } };
    set("name", this.form.name);
    set("exam", this.form.exam);
    set("mins", this.form.mins);
    set("dpw", this.form.dpw);
    set("topics", this.form.topics.map((t) => `${t.name} | ${t.hours}h`).join("\n"));
    const out = $("plan-out");
    out.textContent = "";
    if (this.message) {
      const m = document.createElement("p");
      m.className = "msg";
      m.textContent = this.message;
      out.append(m);
    }
    if (!this.plan) {
      const p = document.createElement("p");
      p.textContent = "Your plan appears here.";
      out.append(p);
      return;
    }
    const state = this.getState();
    if (state.plan.warning) {
      const w = document.createElement("p");
      w.className = "msg";
      w.textContent = `${state.plan.warning} Add study minutes or days, or cut topics.`;
      out.append(w);
    }
    const prog = document.createElement("p");
    prog.textContent = `${state.plan.doneCount} of ${state.plan.total} sessions done. Exam on ${state.exam.date}.`;
    out.append(prog);
    for (const day of state.plan.days) {
      const box = document.createElement("div");
      box.className = "day";
      const h = document.createElement("h3");
      h.textContent = `${day.label}${day.date === state.todayDate ? " (today)" : ""} \u2013 ${day.minutes} min`;
      box.append(h);
      for (const s of day.sessions) {
        const label = document.createElement("label");
        label.className = "s" + (s.done ? " done" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = s.done;
        cb.addEventListener("change", () => this.markSession({ date: day.date, topic: s.topic, kind: s.kind, done: cb.checked }));
        const name = document.createElement("span");
        name.className = "t";
        name.textContent = s.topic;
        const kind = document.createElement("span");
        kind.className = "k";
        kind.textContent = s.kind;
        const mins = document.createElement("span");
        mins.textContent = `${s.minutes} min`;
        label.append(cb, name, kind, mins);
        box.append(label);
      }
      out.append(box);
    }
  }

  /**
   * Wire the page's own form to the same methods the assistant calls.
   */
  bind() {
    const $ = (id) => document.getElementById(id);
    $("go").addEventListener("click", () => {
      const topics = Planner.parseTopics($("topics").value);
      const exam = this.setExam({ name: $("name").value, date: $("exam").value || undefined, minutesPerDay: Number($("mins").value), studyDaysPerWeek: Number($("dpw").value) });
      if (exam.ok === false) { this.message = exam.reason; this.render(); return; }
      const t = this.setTopics(topics);
      if (t.ok === false) { this.message = t.reason; this.render(); return; }
      const p = this.makePlan();
      if (p.ok === false) { this.message = p.reason; this.render(); }
    });
    $("ics").addEventListener("click", () => {
      const text = this.calendar();
      if (!text) { this.message = "Make a plan first."; this.render(); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
      a.download = "exam-runway.ics";
      a.click();
    });
    $("prt").addEventListener("click", () => window.print());
    this.render();
  }
}

/**
 * Holds the one page object that the page and the assistant share.
 */
export class App {
  static page = new Page();
}

if (typeof document !== "undefined" && document.getElementById("go")) {
  App.page.bind();
}
