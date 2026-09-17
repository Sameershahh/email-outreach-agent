const SAFE_VARIABLES: Record<string, string> = {};

export function renderTemplate(
  template: string,
  variables: Record<string, string | undefined | null>
): string {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    if (value !== undefined && value !== null) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, "gi");
      result = result.replace(regex, value);
    }
  }
  result = result.replace(/\{\{[a-z_]+\}\}/gi, "");
  return result;
}

export function getLeadVariables(lead: {
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  role?: string | null;
}): Record<string, string> {
  const firstName = lead.first_name || lead.name?.split(" ")[0] || "";
  return {
    first_name: firstName,
    last_name: lead.last_name || lead.name?.split(" ").slice(1).join(" ") || "",
    name: lead.name || "",
    company: lead.company || "",
    role: lead.role || "",
    sender_name: "Alex",
  };
}
