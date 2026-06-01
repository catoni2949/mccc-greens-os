export type KnownPerson = {
  canonicalName: string;
  role: string;
  aliases: string[];
};

export const KNOWN_COMMITTEE_PEOPLE: KnownPerson[] = [
  {
    canonicalName: "Ryan Caton",
    role: "Chair",
    aliases: ["ryan", "ryan caton", "chair ryan", "greens chair"],
  },
  {
    canonicalName: "Dwayne",
    role: "Superintendent",
    aliases: ["dwayne", "superintendent dwayne", "super"],
  },
  {
    canonicalName: "Stacey",
    role: "Board Liaison",
    aliases: ["stacey", "board liaison stacey"],
  },
  {
    canonicalName: "Mike Zehr",
    role: "Secretary / Minutes",
    aliases: ["mike", "mike zehr", "zehr", "minutes", "secretary"],
  },
];

export type NormalizedPerson = {
  input: string;
  displayName: string;
  role: string | null;
  confidence: "high" | "low";
};

function norm(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeOwnerName(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const n = normalizePerson(raw);
  return n.displayName;
}

export function normalizePerson(raw: string): NormalizedPerson {
  const input = raw.trim();
  const key = norm(input);

  for (const person of KNOWN_COMMITTEE_PEOPLE) {
    if (norm(person.canonicalName) === key) {
      return {
        input,
        displayName: person.canonicalName,
        role: person.role,
        confidence: "high",
      };
    }
    for (const alias of person.aliases) {
      if (key === alias || (alias.length > 3 && key.includes(alias))) {
        return {
          input,
          displayName: person.canonicalName,
          role: person.role,
          confidence: "high",
        };
      }
    }
  }

  // Partial first-name only — low confidence, do not invent surnames
  const first = key.split(" ")[0];
  for (const person of KNOWN_COMMITTEE_PEOPLE) {
    const canonFirst = norm(person.canonicalName).split(" ")[0];
    if (first === canonFirst && !input.includes(" ")) {
      return {
        input,
        displayName: input,
        role: person.role,
        confidence: "low",
      };
    }
  }

  return {
    input,
    displayName: input,
    role: null,
    confidence: "low",
  };
}
