import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Ask,
  Backing,
  ChatMessage,
  Contribution,
  DataFile,
  KnowledgeNode,
} from "./types.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const seedPath = join(rootDir, "data.json");

function loadSeed(): DataFile {
  return JSON.parse(readFileSync(seedPath, "utf8")) as DataFile;
}

function cloneData(data: DataFile): DataFile {
  return structuredClone(data);
}

let seed = loadSeed();
let state = cloneData(seed);

export function resetStore(): DataFile {
  seed = loadSeed();
  state = cloneData(seed);
  return getState();
}

export function getState(): DataFile {
  return state;
}

export function getCurrentUser() {
  const user = state.people.find((person) => person.id === state.currentUserId);
  if (!user) {
    throw new Error(`Current user ${state.currentUserId} not found`);
  }
  return user;
}

export function getCircle(roundId: string) {
  const round = state.rounds.find((item) => item.id === roundId);
  if (!round) {
    return undefined;
  }

  const startup = state.startups.find((item) => item.id === round.startupId);
  const chatMessages = state.chatMessages.filter((message) => message.roundId === roundId);
  const asks = state.asks.filter((ask) => ask.roundId === roundId && ask.status === "open");
  const memberIds = new Set<string>([
    ...chatMessages.map((message) => message.personId),
    ...asks.map((ask) => ask.authorPersonId),
    ...state.backings.filter((backing) => backing.roundId === roundId).map((backing) => backing.personId),
    state.currentUserId,
  ]);
  const members = state.people.filter((person) => memberIds.has(person.id));

  return {
    round,
    startup,
    members,
    chatMessages,
    asks,
    knowledgeNodes: state.knowledgeNodes.filter((node) => memberIds.has(node.personId)),
  };
}

export function createBacking(input: {
  personId: string;
  roundId: string;
  amountCents: number;
}): Backing {
  const backing: Backing = {
    id: `backing_${Date.now()}`,
    personId: input.personId,
    roundId: input.roundId,
    amountCents: input.amountCents,
    status: "interested",
    createdAt: new Date().toISOString(),
  };
  state.backings.push(backing);

  const round = state.rounds.find((item) => item.id === input.roundId);
  if (round) {
    round.committedCents += input.amountCents;
  }

  return backing;
}

export function createAsk(input: {
  startupId: string;
  roundId: string;
  authorPersonId?: string;
  kind: Ask["kind"];
  text: string;
  tags: string[];
  bezirk: string;
  deadline?: string;
}): Ask {
  const ask: Ask = {
    id: `ask_${Date.now()}`,
    startupId: input.startupId,
    roundId: input.roundId,
    authorPersonId: input.authorPersonId ?? "person_amira",
    kind: input.kind,
    text: input.text,
    tags: input.tags.map((tag) => tag.toLowerCase()),
    bezirk: input.bezirk,
    deadline: input.deadline ?? "2026-06-05",
    status: "open",
  };
  state.asks.push(ask);
  return ask;
}

export function createChatMessage(input: {
  roundId: string;
  personId: string;
  text: string;
}): ChatMessage {
  const message: ChatMessage = {
    id: `msg_${Date.now()}`,
    roundId: input.roundId,
    personId: input.personId,
    text: input.text,
    createdAt: new Date().toISOString(),
  };
  state.chatMessages.push(message);
  return message;
}

export function addKnowledgeNodes(nodes: KnowledgeNode[]): KnowledgeNode[] {
  state.knowledgeNodes.push(...nodes);
  return nodes;
}

export function createContribution(input: {
  personId: string;
  askId: string;
  type: string;
  description: string;
  effort: string;
  valuationCents: number;
  rewardCreditCents: number;
}): Contribution {
  const contribution: Contribution = {
    id: `contrib_${Date.now()}`,
    personId: input.personId,
    askId: input.askId,
    type: input.type,
    description: input.description,
    effort: input.effort,
    valuationCents: input.valuationCents,
    rewardCreditCents: input.rewardCreditCents,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  state.contributions.push(contribution);
  return contribution;
}

export function verifyContribution(contributionId: string, founderId: string): Contribution | undefined {
  const contribution = state.contributions.find((item) => item.id === contributionId);
  if (!contribution) {
    return undefined;
  }

  contribution.status = "verified";
  contribution.verifiedByPersonId = founderId;
  return contribution;
}

export function getMeLedger() {
  const user = getCurrentUser();
  const backings = state.backings.filter((backing) => backing.personId === user.id);
  const contributions = state.contributions.filter((contribution) => contribution.personId === user.id);
  const investedCents = backings.reduce((sum, backing) => sum + backing.amountCents, 0);
  const verifiedCreditCents = contributions
    .filter((contribution) => contribution.status === "verified")
    .reduce((sum, contribution) => sum + contribution.rewardCreditCents, 0);

  return {
    profile: user,
    knowledgeNodes: state.knowledgeNodes.filter((node) => node.personId === user.id),
    investments: {
      backings,
      totalCents: investedCents,
    },
    contributions: {
      items: contributions,
      totalValuationCents: contributions.reduce((sum, contribution) => sum + contribution.valuationCents, 0),
      totalCreditEarnedCents: verifiedCreditCents,
    },
    incentives: {
      kiezCreditBalanceCents: verifiedCreditCents,
      taxReliefCents: Math.round(investedCents * state.config.taxReliefRate),
      taxReliefRate: state.config.taxReliefRate,
    },
  };
}
