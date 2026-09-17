import type { Rule } from "../../shared/types/database";
import type { LeadClassification } from "../ai/provider";

interface RuleCondition {
  opportunity_type?: string | string[];
  category?: string | string[];
  source?: string | string[];
}

export function matchRule(
  rules: Rule[],
  classification: LeadClassification
): { template_id: string | null; asset_id: string | null } | null {
  for (const rule of rules) {
    const condition = rule.condition_json as RuleCondition;
    let matches = true;

    if (condition.opportunity_type) {
      const types = Array.isArray(condition.opportunity_type)
        ? condition.opportunity_type
        : [condition.opportunity_type];
      if (!types.includes(classification.opportunity_type)) matches = false;
    }

    if (condition.category) {
      const cats = Array.isArray(condition.category)
        ? condition.category
        : [condition.category];
      if (!cats.includes(classification.category)) matches = false;
    }

    if (matches) {
      return {
        template_id: rule.template_id,
        asset_id: rule.asset_id,
      };
    }
  }

  return null;
}
