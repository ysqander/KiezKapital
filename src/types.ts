export type Role = "citizen" | "angel" | "family" | "founder";
export type Risk = "steady" | "balanced" | "bold";
export type SourceKind = "profile" | "circle_chat" | "past_ask";
export type Predicate =
  | "knows_person"
  | "knows_place"
  | "has_skill"
  | "has_experience"
  | "offers_help";
export type AskKind = "intro" | "knowhow" | "pilot" | "call";
export type ContributionStatus = "pending" | "verified";

export interface Person {
  id: string;
  name: string;
  role: Role;
  bezirk: string;
  languages: string[];
  bio: string;
}

export interface CapitalIntent {
  personId: string;
  causes: string[];
  ticketCents: number;
  risk: Risk;
  helpOffered: string[];
  locationPref: "berlin" | "germany" | "europe";
}

export interface Startup {
  id: string;
  name: string;
  oneLiner: string;
  mission: string;
  causes: string[];
  founderType?: "immigrant";
  bezirk: string;
  risk: Risk;
  traction: Record<string, string>;
  useOfFunds: Array<{ label: string; percent: number }>;
  needs: string[];
  minTicketCents: number;
}

export interface Round {
  id: string;
  startupId: string;
  targetCents: number;
  committedCents: number;
  status: "open" | "closed";
  tiers: {
    citizen: number;
    angel: number;
    family: number;
    lead: number;
  };
}

export interface Backing {
  id: string;
  personId: string;
  roundId: string;
  amountCents: number;
  status: "interested" | "committed";
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  roundId: string;
  personId: string;
  text: string;
  createdAt: string;
}

export interface KnowledgeNode {
  id: string;
  personId: string;
  predicate: Predicate;
  object: string;
  tags: string[];
  source: SourceKind;
  sourceRef: string;
  confidence: number;
  visibility: "private";
  createdAt: string;
}

export interface Ask {
  id: string;
  startupId: string;
  roundId: string;
  authorPersonId: string;
  kind: AskKind;
  text: string;
  tags: string[];
  bezirk: string;
  deadline: string;
  status: "open" | "matched" | "solved";
}

export interface MatchReason {
  text: string;
  source: SourceKind;
  sourceRef: string;
}

export interface AskMatch {
  askId: string;
  personId: string;
  score: number;
  reasons: MatchReason[];
  status: "fallback" | "llm_enriched";
}

export interface Contribution {
  id: string;
  personId: string;
  askId?: string;
  type: string;
  description: string;
  effort: string;
  valuationCents: number;
  rewardCreditCents: number;
  status: ContributionStatus;
  verifiedByPersonId?: string;
  createdAt: string;
}

export interface DataFile {
  currentUserId: string;
  config: {
    taxReliefRate: number;
    creditCapCents: number;
  };
  people: Person[];
  intents: CapitalIntent[];
  startups: Startup[];
  rounds: Round[];
  backings: Backing[];
  chatMessages: ChatMessage[];
  knowledgeNodes: KnowledgeNode[];
  asks: Ask[];
  contributions: Contribution[];
}

export interface StartupScore {
  startup: Startup;
  score: number;
  rawScore: number;
  reasons: string[];
}
