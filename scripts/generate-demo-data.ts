import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Ask,
  Backing,
  CapitalIntent,
  ChatMessage,
  Contribution,
  DataFile,
  KnowledgeNode,
  Person,
  Round,
  Startup,
} from "../src/types.js";

type NeedTopic = {
  key: string;
  label: string;
  tags: string[];
  objects: string[];
  predicate: KnowledgeNode["predicate"];
};

const createdAtBase = "2026-05";

const people: Person[] = [
  {
    id: "person_lena",
    name: "Lena Brandt",
    role: "citizen",
    bezirk: "Kreuzberg",
    languages: ["de", "en"],
    bio: "B2B SaaS marketer in Kreuzberg. Wants to back climate and immigrant founders.",
  },
  {
    id: "person_amira",
    name: "Amira Haddad",
    role: "founder",
    bezirk: "Kreuzberg",
    languages: ["de", "en", "ar"],
    bio: "Founder of Kühl, building rooftop climate resilience for Berlin.",
  },
  {
    id: "person_markus",
    name: "Markus Vogel",
    role: "angel",
    bezirk: "Prenzlauer Berg",
    languages: ["de", "en"],
    bio: "Angel investor and former Berlin proptech operator.",
  },
  {
    id: "person_sofia",
    name: "Sofia Yilmaz",
    role: "citizen",
    bezirk: "Neukölln",
    languages: ["de", "en", "tr"],
    bio: "Community builder who offers intros and network support.",
  },
  {
    id: "person_petra",
    name: "Petra König",
    role: "family",
    bezirk: "Neukölln",
    languages: ["de", "en"],
    bio: "Runs a family-owned roofing and building-services company.",
  },
  {
    id: "person_yusuf",
    name: "Yusuf Demir",
    role: "founder",
    bezirk: "Wedding",
    languages: ["de", "en", "tr"],
    bio: "Founder of Nessa, matching newcomers to multilingual therapists.",
  },
  {
    id: "person_jonas",
    name: "Jonas Weber",
    role: "citizen",
    bezirk: "Friedrichshain",
    languages: ["de", "en"],
    bio: "Fintech operations lead, comfortable with SaaS finance workflows.",
  },
  {
    id: "person_samira",
    name: "Samira Al-Khatib",
    role: "citizen",
    bezirk: "Neukölln",
    languages: ["de", "en", "ar"],
    bio: "Arabic-speaking community organizer with deep Neukölln newcomer-network access.",
  },
];

const intents: CapitalIntent[] = [
  {
    personId: "person_lena",
    causes: ["Climate resilience", "Immigrant founders", "European AI in Europe"],
    ticketCents: 30000,
    risk: "balanced",
    helpOffered: ["Marketing"],
    locationPref: "berlin",
  },
  {
    personId: "person_sofia",
    causes: ["Climate resilience", "Immigrant founders"],
    ticketCents: 20000,
    risk: "balanced",
    helpOffered: ["Intros & network"],
    locationPref: "berlin",
  },
  {
    personId: "person_jonas",
    causes: ["European AI in Europe"],
    ticketCents: 50000,
    risk: "bold",
    helpOffered: ["Product feedback", "Finance ops", "Steuerberater"],
    locationPref: "germany",
  },
  {
    personId: "person_samira",
    causes: ["Mental health", "Immigrant founders"],
    ticketCents: 15000,
    risk: "steady",
    helpOffered: ["Community access", "Arabic community"],
    locationPref: "berlin",
  },
];

const startups: Startup[] = [
  {
    id: "startup_kuhl",
    name: "Kühl",
    oneLiner: "Turns Berlin rooftops into cooling green roofs",
    mission:
      "Berlin loses weeks to heatwaves every summer. Kühl retrofits flat rooftops into living green roofs that cool the building below.",
    causes: ["Climate resilience", "Clean energy"],
    founderType: "immigrant",
    bezirk: "Kreuzberg",
    risk: "balanced",
    traction: { pilotRoofs: "38", monthlyRevenue: "€11k", tenantRating: "4.8" },
    useOfFunds: [
      { label: "Pilot rollouts", percent: 45 },
      { label: "Hiring", percent: 30 },
      { label: "Materials R&D", percent: 25 },
    ],
    needs: ["Marketing", "Be a pilot user"],
    minTicketCents: 10000,
  },
  {
    id: "startup_nessa",
    name: "Nessa",
    oneLiner: "Multilingual therapy matching for newcomers",
    mission: "Nessa matches newcomers to vetted multilingual therapists in days.",
    causes: ["Mental health", "Immigrant founders"],
    founderType: "immigrant",
    bezirk: "Wedding",
    risk: "balanced",
    traction: { peopleMatched: "1,900", languages: "7", waitCut: "12 wk to 5d" },
    useOfFunds: [
      { label: "Therapist network", percent: 40 },
      { label: "Product", percent: 35 },
      { label: "Compliance", percent: 25 },
    ],
    needs: ["Product feedback", "Intros & network"],
    minTicketCents: 10000,
  },
  {
    id: "startup_veo",
    name: "Veo",
    oneLiner: "On-device AI for energy grids, built in Berlin",
    mission: "Veo builds on-device models that balance local energy grids in real time.",
    causes: ["European AI in Europe", "Clean energy"],
    bezirk: "Mitte",
    risk: "bold",
    traction: { utilityPilots: "3", gridLossCut: "18%", data: "EU" },
    useOfFunds: [
      { label: "Engineering", percent: 50 },
      { label: "Pilots", percent: 30 },
      { label: "Go-to-market", percent: 20 },
    ],
    needs: ["Marketing", "Mentoring"],
    minTicketCents: 25000,
  },
];

const rounds: Round[] = [
  {
    id: "round_kuhl_seed",
    startupId: "startup_kuhl",
    targetCents: 150000000,
    committedCents: 110000000,
    status: "open",
    tiers: { citizen: 15000000, angel: 34500000, family: 40500000, lead: 60000000 },
  },
];

const chatMessages: ChatMessage[] = [
  {
    id: "msg_amira_1",
    roundId: "round_kuhl_seed",
    personId: "person_amira",
    text: "We just got cleared for 6 more pilot roofs. Next blocker is finding building managers in Kreuzberg who'll say yes.",
    createdAt: "2026-05-26T10:00:00.000Z",
  },
  {
    id: "msg_lena_1",
    roundId: "round_kuhl_seed",
    personId: "person_lena",
    text: "oh my cousin Tobias actually manages a few buildings around Görlitzer Park — happy to ask him",
    createdAt: "2026-05-26T10:04:00.000Z",
  },
  {
    id: "msg_markus_1",
    roundId: "round_kuhl_seed",
    personId: "person_markus",
    text: "I can intro you to two facilities firms too if useful.",
    createdAt: "2026-05-26T10:08:00.000Z",
  },
  {
    id: "msg_petra_roofs",
    roundId: "round_kuhl_seed",
    personId: "person_petra",
    text: "Our family firm owns two commercial roofs in Neukölln that could host a summer retrofit pilot.",
    createdAt: "2026-05-18T10:00:00.000Z",
  },
  {
    id: "msg_samira_arabic",
    roundId: "round_kuhl_seed",
    personId: "person_samira",
    text: "I can reach Arabic-speaking newcomer groups and family associations around Sonnenallee and Hermannplatz.",
    createdAt: "2026-05-23T11:20:00.000Z",
  },
];

const knowledgeNodes: KnowledgeNode[] = [
  node("kn_profile_lena_marketing", "person_lena", "has_skill", "B2B SaaS marketing", [
    "marketing",
    "b2b saas",
    "go-to-market",
  ], "profile", "person_lena", 1, "2026-05-20T09:00:00.000Z"),
  node(
    "kn_lena_tobias",
    "person_lena",
    "knows_person",
    "building manager in Kreuzberg, cousin Tobias near Görlitzer Park",
    ["building management", "kreuzberg", "real estate", "rooftops"],
    "circle_chat",
    "msg_lena_1",
    0.95,
    "2026-05-26T10:04:00.000Z",
  ),
  node(
    "kn_markus_proptech",
    "person_markus",
    "has_experience",
    "8 years in Berlin proptech and facilities-firm intros",
    ["proptech", "facilities", "building management", "berlin"],
    "profile",
    "person_markus",
    0.9,
    "2026-05-20T09:00:00.000Z",
  ),
  node(
    "kn_petra_roofs",
    "person_petra",
    "knows_place",
    "family firm owns two commercial roofs in Neukölln",
    ["rooftops", "neukölln", "commercial real estate", "pilot"],
    "circle_chat",
    "msg_petra_roofs",
    0.9,
    "2026-05-18T10:00:00.000Z",
  ),
  node(
    "kn_jonas_steuerberater",
    "person_jonas",
    "knows_person",
    "Steuerberater for Berlin SaaS startups, DATEV setup, payroll, and investment tax questions",
    ["steuerberater", "tax", "finance ops", "saas"],
    "profile",
    "person_jonas",
    0.99,
    "2026-05-27T09:00:00.000Z",
  ),
  node(
    "kn_markus_ibb_grants",
    "person_markus",
    "has_experience",
    "helped three Berlin energy startups win IBB grants and Pro FIT applications",
    ["ibb grants", "pro fit", "grants", "energy"],
    "profile",
    "person_markus",
    0.99,
    "2026-05-27T09:10:00.000Z",
  ),
  node(
    "kn_petra_neukoelln_rooftops",
    "person_petra",
    "knows_place",
    "Neukölln roof owners ready for green-roof pilots on light industrial buildings",
    ["neukölln", "rooftops", "pilot", "building management"],
    "circle_chat",
    "msg_petra_roofs",
    0.99,
    "2026-05-27T09:20:00.000Z",
  ),
  node(
    "kn_samira_arabic_community",
    "person_samira",
    "knows_person",
    "Arabic community connectors for newcomer mental-health workshops in Neukölln and Wedding",
    ["arabic community", "community access", "newcomers", "mental health"],
    "circle_chat",
    "msg_samira_arabic",
    0.99,
    "2026-05-27T09:30:00.000Z",
  ),
];

const asks: Ask[] = [
  {
    id: "ask_kuhl_kreuzberg_intro",
    startupId: "startup_kuhl",
    roundId: "round_kuhl_seed",
    authorPersonId: "person_amira",
    kind: "intro",
    text: "A warm intro to a building-management firm in Kreuzberg, so we can pitch them 6 pilot rooftops this summer.",
    tags: ["building management", "kreuzberg", "rooftops", "intro"],
    bezirk: "Kreuzberg",
    deadline: "2026-06-05",
    status: "open",
  },
  ask(
    "ask_nessa_steuerberater",
    "startup_nessa",
    "person_yusuf",
    "knowhow",
    "Need a Berlin Steuerberater who understands SaaS subscriptions, payroll, and small angel rounds.",
    ["steuerberater", "tax", "finance ops", "saas"],
    "Friedrichshain",
  ),
  ask(
    "ask_veo_ibb_grants",
    "startup_veo",
    "person_amira",
    "knowhow",
    "Looking for help with IBB grants and Pro FIT paperwork for a Berlin energy hardware pilot.",
    ["ibb grants", "pro fit", "grants", "energy"],
    "Prenzlauer Berg",
  ),
  ask(
    "ask_kuhl_neukoelln_rooftops",
    "startup_kuhl",
    "person_amira",
    "pilot",
    "Find Neukölln rooftops for a green-roof pilot with building management approval.",
    ["neukölln", "rooftops", "pilot", "building management"],
    "Neukölln",
  ),
  ask(
    "ask_nessa_arabic_community",
    "startup_nessa",
    "person_yusuf",
    "intro",
    "Warm access to Arabic community groups for newcomer mental-health onboarding sessions.",
    ["arabic community", "community access", "newcomers", "mental health"],
    "Neukölln",
  ),
];

const contributions: Contribution[] = [
  {
    id: "contrib_nessa_marketing",
    personId: "person_lena",
    askId: "ask_nessa_marketing_review",
    type: "go-to-market review",
    description: "2-hour marketing review for Nessa",
    effort: "2h",
    valuationCents: 20000,
    rewardCreditCents: 20000,
    status: "verified",
    verifiedByPersonId: "person_yusuf",
    createdAt: "2026-05-22T14:00:00.000Z",
  },
];

const backings: Backing[] = [];

const topics: NeedTopic[] = [
  topic("pilots", "pilot partners", ["pilot", "customer pilot", "berlin"], "has_experience"),
  topic("grants", "grant programs", ["grants", "ibb grants", "pro fit"], "has_experience"),
  topic("steuerberater", "Steuerberater access", ["steuerberater", "tax", "finance ops"], "knows_person"),
  topic("gdpr", "GDPR review", ["gdpr", "data protection", "privacy"], "has_skill"),
  topic("hospital", "hospital procurement", ["hospital procurement", "charite", "healthcare"], "knows_person"),
  topic("school", "school procurement", ["school procurement", "senate education", "edtech"], "knows_person"),
  topic("bvg", "BVG and DB intros", ["bvg", "db", "mobility"], "knows_person"),
  topic("turkish", "Turkish community access", ["turkish community", "community access", "neukölln"], "knows_person"),
  topic("arabic", "Arabic community access", ["arabic community", "community access", "wedding"], "knows_person"),
  topic("ukrainian", "Ukrainian community access", ["ukrainian community", "community access", "newcomers"], "knows_person"),
  topic("proptech", "proptech operators", ["proptech", "facilities", "real estate"], "has_experience"),
  topic("energy", "energy pilots", ["energy", "utility pilots", "grid"], "has_experience"),
  topic("hardware", "hardware labs", ["hardware labs", "prototype", "manufacturing"], "knows_place"),
  topic("retail", "retail pilots", ["retail pilots", "späti", "point of sale"], "knows_place"),
  topic("hiring", "startup hiring", ["hiring", "talent", "engineering"], "offers_help"),
  topic("creator", "creator intros", ["creator intros", "tiktok", "instagram"], "knows_person"),
  topic("clinical", "clinical validation", ["clinical validation", "ethics", "healthcare"], "has_experience"),
];

const firstNames = [
  "Maja",
  "Eren",
  "Noah",
  "Leonie",
  "Tarek",
  "Greta",
  "Anja",
  "Oskar",
  "Mina",
  "Bilal",
  "Kateryna",
  "Oleksii",
  "Robert",
  "Derya",
  "Clara",
  "Hamza",
  "Nadia",
  "Finn",
  "Elif",
  "Jana",
];
const lastNames = [
  "Schmidt",
  "Yildiz",
  "Kowalski",
  "Meyer",
  "Öztürk",
  "Klein",
  "Nowak",
  "Becker",
  "Hussein",
  "Kravchenko",
  "Lehmann",
  "Aydin",
  "Wolf",
  "Kaya",
  "Krüger",
  "Saleh",
  "Fischer",
  "Demirci",
  "Wagner",
  "Brand",
];
const Bezirke = [
  "Kreuzberg",
  "Neukölln",
  "Wedding",
  "Mitte",
  "Prenzlauer Berg",
  "Friedrichshain",
  "Charlottenburg",
  "Moabit",
  "Schöneberg",
  "Lichtenberg",
];
const roles: Person["role"][] = ["citizen", "angel", "family", "citizen", "citizen"];
const languageSets = [["de", "en"], ["de", "en", "tr"], ["de", "en", "ar"], ["de", "en", "uk"], ["de"]];

for (let i = people.length; i < 220; i += 1) {
  const topicForPerson = topics[i % topics.length];
  const bezirk = Bezirke[i % Bezirke.length];
  const first = firstNames[i % firstNames.length];
  const last = lastNames[Math.floor(i / firstNames.length) % lastNames.length];
  people.push({
    id: `person_demo_${String(i + 1).padStart(3, "0")}`,
    name: `${first} ${last}`,
    role: roles[i % roles.length],
    bezirk,
    languages: languageSets[i % languageSets.length],
    bio: `Synthetic Berlin circle member with ${topicForPerson.label.toLowerCase()} experience in ${bezirk}.`,
  });
}

for (const person of people.slice(8)) {
  const numeric = Number(person.id.replace(/\D/g, "")) || people.indexOf(person);
  const primary = topics[numeric % topics.length];
  const secondary = topics[(numeric + 5) % topics.length];
  intents.push({
    personId: person.id,
    causes: numeric % 3 === 0 ? ["Climate resilience", "Clean energy"] : ["Immigrant founders", "Mental health"],
    ticketCents: 10000 + (numeric % 8) * 5000,
    risk: numeric % 4 === 0 ? "bold" : numeric % 2 === 0 ? "balanced" : "steady",
    helpOffered: [primary.label, secondary.label],
    locationPref: "berlin",
  });
}

for (const person of people.slice(8)) {
  const numeric = Number(person.id.replace(/\D/g, "")) || people.indexOf(person);
  const assignedTopics = [topics[numeric % topics.length], topics[(numeric + 7) % topics.length], topics[(numeric + 13) % topics.length]];
  assignedTopics.forEach((assignedTopic, nodeIndex) => {
    const messageId = `msg_${person.id}_${assignedTopic.key}_${nodeIndex + 1}`;
    chatMessages.push({
      id: messageId,
      roundId: "round_kuhl_seed",
      personId: person.id,
      text: `${person.name} can help with ${assignedTopic.label.toLowerCase()} via Berlin contacts in ${person.bezirk}.`,
      createdAt: dateFor(numeric, nodeIndex),
    });
    knowledgeNodes.push(
      node(
        `kn_${person.id}_${assignedTopic.key}_${nodeIndex + 1}`,
        person.id,
        assignedTopic.predicate,
        assignedTopic.objects[(numeric + nodeIndex) % assignedTopic.objects.length].replace("{bezirk}", person.bezirk),
        rotateTags(assignedTopic.tags, numeric + nodeIndex),
        nodeIndex === 0 ? "profile" : "circle_chat",
        nodeIndex === 0 ? person.id : messageId,
        0.62 + ((numeric + nodeIndex) % 25) / 100,
        dateFor(numeric, nodeIndex),
      ),
    );
  });
}

while (knowledgeNodes.length < 720) {
  const i = knowledgeNodes.length;
  const person = people[8 + (i % (people.length - 8))];
  const assignedTopic = topics[(i * 3) % topics.length];
  const messageId = `msg_${person.id}_${assignedTopic.key}_extra_${i}`;
  chatMessages.push({
    id: messageId,
    roundId: "round_kuhl_seed",
    personId: person.id,
    text: `${person.name} mentioned spare capacity for ${assignedTopic.label.toLowerCase()} next month.`,
    createdAt: dateFor(i, 4),
  });
  knowledgeNodes.push(
    node(
      `kn_${person.id}_${assignedTopic.key}_extra_${i}`,
      person.id,
      assignedTopic.predicate,
      assignedTopic.objects[i % assignedTopic.objects.length].replace("{bezirk}", person.bezirk),
      rotateTags(assignedTopic.tags, i),
      "circle_chat",
      messageId,
      0.58 + (i % 20) / 100,
      dateFor(i, 4),
    ),
  );
}

const askTopics = topics.filter((item) => !["steuerberater", "grants", "arabic"].includes(item.key));
while (asks.length < 32) {
  const i = asks.length;
  const assignedTopic = askTopics[i % askTopics.length];
  const startup = startups[i % startups.length];
  asks.push(
    ask(
      `ask_demo_${String(i).padStart(2, "0")}_${assignedTopic.key}`,
      startup.id,
      startup.id === "startup_nessa" ? "person_yusuf" : "person_amira",
      i % 3 === 0 ? "intro" : i % 3 === 1 ? "pilot" : "knowhow",
      `Synthetic demo ask for ${assignedTopic.label.toLowerCase()} around ${Bezirke[i % Bezirke.length]}.`,
      assignedTopic.tags,
      Bezirke[i % Bezirke.length],
    ),
  );
}

const data: DataFile = {
  currentUserId: "person_lena",
  config: { taxReliefRate: 0.3, creditCapCents: 100000 },
  people,
  intents,
  startups,
  rounds,
  backings,
  chatMessages,
  knowledgeNodes,
  asks,
  contributions,
};

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
writeFileSync(join(rootDir, "data.json"), `${JSON.stringify(data, null, 2)}\n`);
console.log(
  `Generated ${data.people.length} people, ${data.knowledgeNodes.length} knowledge nodes, ${data.asks.length} asks.`,
);

function node(
  id: string,
  personId: string,
  predicate: KnowledgeNode["predicate"],
  object: string,
  tags: string[],
  source: KnowledgeNode["source"],
  sourceRef: string,
  confidence: number,
  createdAt: string,
): KnowledgeNode {
  return {
    id,
    personId,
    predicate,
    object,
    tags,
    source,
    sourceRef,
    confidence: Number(confidence.toFixed(2)),
    visibility: "private",
    createdAt,
  };
}

function ask(
  id: string,
  startupId: string,
  authorPersonId: string,
  kind: Ask["kind"],
  text: string,
  tags: string[],
  bezirk: string,
): Ask {
  return {
    id,
    startupId,
    roundId: "round_kuhl_seed",
    authorPersonId,
    kind,
    text,
    tags,
    bezirk,
    deadline: "2026-06-05",
    status: "open",
  };
}

function topic(
  key: string,
  label: string,
  tags: string[],
  predicate: KnowledgeNode["predicate"],
): NeedTopic {
  return {
    key,
    label,
    tags,
    predicate,
    objects: [
      `${label} contact in {bezirk} for Berlin startup pilots`,
      `trusted ${label.toLowerCase()} route through local Berlin operator network`,
      `hands-on experience with ${label.toLowerCase()} for seed-stage teams`,
    ],
  };
}

function rotateTags(tags: string[], offset: number): string[] {
  return tags.map((_, index) => tags[(index + offset) % tags.length]);
}

function dateFor(seed: number, slot: number): string {
  const day = 10 + ((seed + slot) % 18);
  const hour = 8 + ((seed + slot) % 10);
  return `${createdAtBase}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`;
}
