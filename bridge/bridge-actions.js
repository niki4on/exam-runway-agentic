// The action this site shares with other agent sites, through its action bridge.
// The bridge loads this file in a hidden frame on this site's origin, which has no page.
// Only names in the manifest's "actions.agentTools" reach a partner's agents. Exam Runway
// shares one read, preview_plan: it computes a plan from the caller's arguments, reads no
// page state and no visitor data, and changes nothing.
import { previewPlan } from "../preview.js";

/**
 * Shares the what-if plan with the sites that call this site's network.
 */
class BridgeActions {
  /**
   * Every site on the web may call the read: it returns only a computation on the
   * arguments the caller sends.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared read.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.previewAction());
  }

  /**
   * Describe the shared what-if plan.
   *
   * :return: The action definition.
   */
  static previewAction() {
    return {
      name: "preview_plan",
      description: "Build a what-if study plan from an exam date, minutes per day, study days per week and topics with hours. Changes nothing and keeps nothing. Returns the plan days with sessions, or ok false with a reason.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["examDate", "topics"],
        properties: {
          examDate: { type: "string", format: "date", description: "Exam date as YYYY-MM-DD, after today." },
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
      execute: BridgeActions.preview,
    };
  }

  /**
   * Build the plan with the frame's clock.
   *
   * :param args: The validated arguments.
   * :return: The plan or a refusal.
   */
  static preview(args) {
    return previewPlan(args, new Date().toISOString().slice(0, 10));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
