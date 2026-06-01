export type KnownPerson = {
  canonicalName: string;
  role: string;
  aliases: string[];
  /** First names that are ambiguous alone (e.g. two Mikes on roster). */
  ambiguousFirstName?: boolean;
};

export const KNOWN_COMMITTEE_PEOPLE: KnownPerson[] = [
  {
    canonicalName: "Ryan Caton",
    role: "Chair",
    aliases: ["ryan caton", "ryan", "chair ryan", "greens chair"],
  },
  {
    canonicalName: "Chris Hayes",
    role: "Committee Member",
    aliases: ["chris hayes", "chris"],
  },
  {
    canonicalName: "Kelly Denessen",
    role: "Committee Member",
    aliases: ["kelly denessen", "kelly"],
  },
  {
    canonicalName: "Lindsay Stave",
    role: "Committee Member",
    aliases: ["lindsay stave", "lindsay"],
  },
  {
    canonicalName: "Ally",
    role: "Committee Member",
    aliases: ["ally"],
    ambiguousFirstName: true,
  },
  {
    canonicalName: "Stacey Van de Mark",
    role: "Board Liaison",
    aliases: [
      "stacey van de mark",
      "stacey vandermark",
      "van de mark",
      "board liaison stacey",
    ],
  },
  {
    canonicalName: "Dwayne Scott",
    role: "Superintendent",
    aliases: ["dwayne scott", "superintendent dwayne"],
    ambiguousFirstName: true,
  },
  {
    canonicalName: "Mike Zehr",
    role: "Secretary / Minutes",
    aliases: ["mike zehr", "zehr", "minutes", "secretary mike zehr"],
    ambiguousFirstName: true,
  },
  {
    canonicalName: "Mike Slobojan",
    role: "General Manager",
    aliases: ["mike slobojan", "general manager mike slobojan"],
    ambiguousFirstName: true,
  },
  {
    canonicalName: "Lucinda Hiner",
    role: "Former Committee Member",
    aliases: ["lucinda hiner", "lucinda"],
  },
  {
    canonicalName: "Marc Medley",
    role: "Former Chair",
    aliases: ["marc medley", "marc"],
  },
  {
    canonicalName: "Alex Mroz",
    role: "Former Committee Member",
    aliases: ["alex mroz", "alex"],
  },
  {
    canonicalName: "Paul Bonorden",
    role: "Former Committee Member",
    aliases: ["paul bonorden", "paul"],
  },
];

export type NormalizedPerson = {
  input: string;
  displayName: string;
  role: string | null;
  confidence: "high" | "low";
  needsReview?: boolean;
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
      if (key === alias || (alias.length > 4 && key.includes(alias))) {
        return {
          input,
          displayName: person.canonicalName,
          role: person.role,
          confidence: "high",
        };
      }
    }
  }

  const first = key.split(" ")[0];
  const firstOnly = !input.includes(" ");
  const matches = KNOWN_COMMITTEE_PEOPLE.filter(
    (p) => norm(p.canonicalName).split(" ")[0] === first
  );

  if (firstOnly && matches.length === 1 && !matches[0].ambiguousFirstName) {
    return {
      input,
      displayName: matches[0].canonicalName,
      role: matches[0].role,
      confidence: "low",
      needsReview: true,
    };
  }

  if (firstOnly && matches.length > 0) {
    return {
      input,
      displayName: input,
      role: matches.length === 1 ? matches[0].role : null,
      confidence: "low",
      needsReview: true,
    };
  }

  return {
    input,
    displayName: input,
    role: null,
    confidence: "low",
    needsReview: firstOnly,
  };
}
