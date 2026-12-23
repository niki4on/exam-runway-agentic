// Registers Exam Runway's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// The actions wrap the page object's methods, so the page's own form and the assistant
// follow the same rules.
import { App } from "./script.js";
import { previewPlan } from "./preview.js";

/**
 * Describes the site's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.previewAction());
    actions.register(SiteActions.setExamAction());
    actions.register(SiteActions.setTopicsAction());
    actions.register(SiteActions.makePlanAction());
    actions.register(SiteActions.markSessionAction());
  }

  /**
   * Describe the read action that returns the planner's state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_planner_state",
      description: "Read today's date, the exam name, date, minutes per day and study days per week, the topic list, and the current plan with each session's done flag and the progress count. Call it first in a turn that needs the plan or the form, and again after the visitor used the page: they can edit the form and tick sessions themselves.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }

  /**
   * Describe the read that builds a what-if plan without touching the form.
   *
   * :return: The action definition.
   */
  static previewAction() {
    return {
      name: "preview_plan",
      description: "Build a what-if study plan from the arguments and return it. Changes nothing on the page. Use it to answer questions such as how a plan looks with fewer minutes a day. The exam date must be after today's date from website_get_planner_state. To fill the visitor's form and keep a plan, use website_set_exam_details, website_set_topics and website_make_plan instead.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["examDate", "topics"],
        properties: {
          examDate: { type: "string", format: "date", description: "Exam date as YYYY-MM-DD." },
          minutesPerDay: { type: "integer", minimum: 15, maximum: 480, description: "Minutes per study day. Default 60." },
          studyDaysPerWeek: { type: "integer", minimum: 1, maximum: 7, description: "Study days per week. Default 5." },
          topics: {
            type: "array",
            minItems: 1,
            maxItems: 40,
            description: "Topics with the hours each needs.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "hours"],
              properties: {
                name: { type: "string", minLength: 1, maxLength: 80, description: "Topic name." },
                hours: { type: "number", minimum: 0.25, maximum: 40, description: "Hours of study the topic needs." },
              },
            },
          },
        },
      },
      execute: SiteActions.preview,
    };
  }

  /**
   * Build the what-if plan with the page's own clock.
   *
   * :param args: The validated arguments.
   * :return: The plan as plain data, or a refusal.
   */
  static preview(args) {
    return previewPlan(args, App.page.today());
  }

  /**
   * Describe the write that sets exam details.
   *
   * :return: The action definition.
   */
  static setExamAction() {
    return {
      name: "set_exam_details",
      description: "Fill in the exam form. Pass only the fields the visitor gave. The date must be after today's date from website_get_planner_state. Does not build the plan: call website_make_plan after the topics are set. Returns the updated state, or ok false with a reason and nothing changes.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80, description: "Exam name the visitor gave, such as Biology." },
          date: { type: "string", format: "date", description: "Exam date as YYYY-MM-DD." },
          minutesPerDay: { type: "integer", minimum: 15, maximum: 480, description: "Minutes the visitor can study on a study day." },
          studyDaysPerWeek: { type: "integer", minimum: 1, maximum: 7, description: "How many days a week the visitor studies." },
        },
      },
      execute: SiteActions.setExam,
    };
  }

  /**
   * Set exam details through the page's own function.
   *
   * :param args: The validated arguments.
   * :return: The new state or a refusal.
   */
  static setExam(args) {
    return App.page.setExam(args);
  }

  /**
   * Describe the write that replaces the topic list.
   *
   * :return: The action definition.
   */
  static setTopicsAction() {
    return {
      name: "set_topics",
      description: "Replace the whole topic list with the topics the visitor named, each with the hours of study it needs. If the visitor gave no hours for a topic, ask; do not guess. Does not build the plan. Returns the updated state, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topics"],
        properties: {
          topics: {
            type: "array",
            minItems: 1,
            maxItems: 40,
            description: "All topics, in the visitor's order.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "hours"],
              properties: {
                name: { type: "string", minLength: 1, maxLength: 80, description: "Topic name." },
                hours: { type: "number", minimum: 0.25, maximum: 40, description: "Hours of study the topic needs." },
              },
            },
          },
        },
      },
      execute: SiteActions.setTopics,
    };
  }

  /**
   * Set topics through the page's own function.
   *
   * :param args: The validated arguments.
   * :return: The new state or a refusal.
   */
  static setTopics(args) {
    return App.page.setTopics(args.topics);
  }

  /**
   * Describe the write that builds the plan.
   *
   * :return: The action definition.
   */
  static makePlanAction() {
    return {
      name: "make_plan",
      description: "Build the day-by-day plan from the exam date, minutes per day, study days per week and topics now in the form. Call it after the date and topics are set, or when the visitor changes them. Ticks of sessions that stay in the plan are kept. Returns the state with the plan, or ok false with a reason.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: SiteActions.makePlan,
    };
  }

  /**
   * Build the plan through the page's own function.
   *
   * :return: The new state or a refusal.
   */
  static makePlan() {
    return App.page.makePlan();
  }

  /**
   * Describe the write that ticks or unticks a session.
   *
   * :return: The action definition.
   */
  static markSessionAction() {
    return {
      name: "mark_session",
      description: "Tick or untick one session of the plan. Use the date, topic and kind exactly as website_get_planner_state shows them. Call it only when the visitor says they finished or did not finish a session. Returns the updated state, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "topic", "kind", "done"],
        properties: {
          date: { type: "string", format: "date", description: "Session date as YYYY-MM-DD, from the plan." },
          topic: { type: "string", minLength: 1, maxLength: 80, description: "Topic name, from the plan." },
          kind: { type: "string", minLength: 1, maxLength: 20, description: "Session kind from the plan: learn, review 1, review 2, review 3 or final check." },
          done: { type: "boolean", description: "True to tick, false to untick." },
        },
      },
      execute: SiteActions.markSession,
    };
  }

  /**
   * Tick a session through the page's own function.
   *
   * :param args: The validated arguments.
   * :return: The new state or a refusal.
   */
  static markSession(args) {
    return App.page.markSession(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
