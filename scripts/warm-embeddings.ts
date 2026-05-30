import data from "../data.json" with { type: "json" };
import { warmEmbeddingCache } from "../src/search/embeddingIndex.js";
import type { DataFile } from "../src/types.js";

const result = await warmEmbeddingCache((data as DataFile).knowledgeNodes);
console.log(JSON.stringify(result, null, 2));
