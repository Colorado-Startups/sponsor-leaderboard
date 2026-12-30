// Pure, dependency-free Sponsorus MCP definitions and read-only tool logic.
// Zero Node builtins or import.meta.url so Node stdio and Cloudflare Workers share one core.

export const DISCLOSURE = "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data." as const;

export const SERVER_ID = "io.github.Colorado-Startups/sponsorus" as const;

export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2026-07-28",
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

export const REGION_SLUGS = [
  "photon-mountain",
  "fluxon-ridge",
  "plasma-prairie",
  "neuron-basin",
  "graviton-upland",
  "therma-mesa",
  "zeolite-plateau",
  "elsewhere",
] as const;

export type RegionSlug = (typeof REGION_SLUGS)[number];

export const TOOL_NAMES = [
  "search_sponsors",
  "sponsor_profile",
  "top_community_sponsors",
  "sponsor_impact_karma",
  "sponsor_quadrant_summary",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

export interface SponsorRecord {
  readonly id: string;
  readonly name: string;
  readonly website: string;
  readonly hq_city: string;
  readonly region: RegionSlug;
  readonly sponsor_type: string;
  readonly support_types: readonly string[];
  readonly description: string;
  readonly sources: readonly string[];
}

export interface SponsorDirectoryBundle {
  readonly edition: string;
  readonly kind: string;
  readonly published?: string;
  readonly core_register_ui?: boolean;
  readonly disclosure?: string;
  readonly sponsors: readonly SponsorRecord[];
}

export interface ImpactKarmaSeed {
  readonly edition: string;
  readonly status: string;
  readonly min_ratings: number;
  readonly visibility_mode: string;
  readonly entries: readonly unknown[];
}

export interface ToolSchema {
  readonly type: "object";
  readonly additionalProperties: false;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly required?: readonly string[];
}

export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  readonly inputSchema: ToolSchema;
}

export interface JsonRpcRequest {
  readonly jsonrpc?: unknown;
  readonly id?: unknown;
  readonly method?: unknown;
  readonly params?: unknown;
}

export interface JsonRpcResponse {
  readonly jsonrpc: "2.0";
  readonly id: unknown;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string };
}

export const SERVER_INFO = {
  id: SERVER_ID,
  name: "sponsorus",
  title: "Sponsorus by Colorado Startups",
  version: "1.0.1",
  description: DISCLOSURE,
} as const;

const regionSchema = {
  type: "string",
  enum: [...REGION_SLUGS],
  description: `Colorado Startups region slug: ${REGION_SLUGS.join(", ")}`,
};

const TOOL_SCHEMAS: Record<
  ToolName,
  { readonly properties: Readonly<Record<string, unknown>>; readonly required?: readonly string[] }
> = {
  search_sponsors: {
    properties: {
      query: { type: "string" },
      city: { type: "string" },
      region: regionSchema,
      sponsor_type: { type: "string" },
      support_type: { type: "string" },
    },
  },
  sponsor_profile: {
    properties: { id: { type: "string" } },
    required: ["id"],
  },
  top_community_sponsors: { properties: {} },
  sponsor_impact_karma: { properties: {} },
  sponsor_quadrant_summary: { properties: {} },
};

export const TOOLS: readonly ToolDefinition[] = TOOL_NAMES.map((name) => ({
  name,
  description: `${DISCLOSURE} Read-only ${name.replaceAll("_", " ")}.`,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    ...TOOL_SCHEMAS[name],
  },
}));

function norm(value: unknown): string {
  return String(value ?? "").toLowerCase().trim();
}

function matches(value: unknown, term: string | undefined): boolean {
  return !term || norm(value).includes(norm(term));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isToolName(value: unknown): value is ToolName {
  return typeof value === "string" && (TOOL_NAMES as readonly string[]).includes(value);
}

function isRegionSlug(value: string): value is RegionSlug {
  return (REGION_SLUGS as readonly string[]).includes(value);
}

export function negotiateProtocolVersion(requested: unknown): string {
  return typeof requested === "string" &&
    (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : "2025-06-18";
}

export function createSponsorusCore(
  directory: SponsorDirectoryBundle,
  impactKarma: ImpactKarmaSeed,
): {
  runTool: (name: unknown, rawArgs: unknown) => Record<string, unknown>;
  handleMessage: (message: unknown) => JsonRpcResponse | null;
  handlePayload: (payload: unknown) => JsonRpcResponse | JsonRpcResponse[] | null;
} {
  if (directory.kind !== "honorees" || !Array.isArray(directory.sponsors)) {
    throw new Error("Invalid sponsor directory bundle");
  }
  const all = directory.sponsors;

  function runTool(name: unknown, rawArgs: unknown): Record<string, unknown> {
    if (!isToolName(name)) throw new Error("Unknown tool");
    if (!isRecord(rawArgs)) throw new Error("Arguments must be an object");

    const allowedProps = TOOL_SCHEMAS[name].properties;
    const args: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawArgs)) {
      if (!Object.hasOwn(allowedProps, key)) throw new Error("Unknown argument");
      if (typeof val !== "string") throw new Error("Arguments must be strings");
      args[key] = val;
    }

    if (args.region !== undefined && !isRegionSlug(args.region)) {
      throw new Error(`region must be one of: ${REGION_SLUGS.join(", ")}`);
    }

    if (name === "top_community_sponsors") {
      return {
        disclosure: DISCLOSURE,
        status: "unavailable",
        kind: "honorees",
        collection_window: "March",
        reveal_window: "Early April",
        raw_contracts_purge_days: 90,
        entries: [],
        note: "No verified past-year Amount Sponsored ($) ranking has been published yet.",
      };
    }

    if (name === "sponsor_impact_karma") {
      return {
        disclosure: DISCLOSURE,
        status: impactKarma.status,
        min_ratings: impactKarma.min_ratings,
        visibility_mode: impactKarma.visibility_mode,
        bayesian: { m: 10, prior_mean: 3.0 },
        recency_decay_half_life_months: 24,
        entries: impactKarma.entries,
        note: "No eligible verified Impact Karma aggregates have reached the public quorum.",
      };
    }

    if (name === "sponsor_quadrant_summary") {
      return {
        disclosure: DISCLOSURE,
        edition: directory.edition,
        core_register_ui: true,
        quadrants: {
          "community-champions": 0,
          "beloved-emerging": 0,
          "high-proof-building-karma": 0,
          "directory-only": all.length,
        },
        note: "All listed sponsors currently sit in the unranked directory-only quadrant pending March intake and Impact Karma quorum.",
      };
    }

    if (name === "sponsor_profile") {
      if (!args.id) throw new Error("id is required");
      return {
        disclosure: DISCLOSURE,
        kind: "honorees",
        core_register_ui: true,
        sponsor: all.find((x) => x.id === args.id) ?? null,
      };
    }

    const result = all.filter(
      (x: SponsorRecord) =>
        (!args.query || [x.name, x.description, ...x.support_types].some((v: string) => matches(v, args.query))) &&
        matches(x.hq_city, args.city) &&
        (!args.region || x.region === args.region) &&
        (!args.sponsor_type || norm(x.sponsor_type) === norm(args.sponsor_type)) &&
        (!args.support_type || x.support_types.some((v: string) => norm(v) === norm(args.support_type))),
    );

    return {
      disclosure: DISCLOSURE,
      kind: "honorees",
      core_register_ui: true,
      count: result.length,
      sponsors: result.slice(0, 100),
      note: "A directory match is not a sponsorship ranking or verified dollar endorsement.",
    };
  }

  function handleMessage(raw: unknown): JsonRpcResponse | null {
    if (!isRecord(raw) || raw.jsonrpc !== "2.0" || typeof raw.method !== "string") {
      const id = isRecord(raw) && raw.id !== undefined ? raw.id : null;
      return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request" } };
    }
    if (raw.id === undefined) return null;

    const id = raw.id;
    const params = isRecord(raw.params) ? raw.params : undefined;

    try {
      let result: unknown;
      if (raw.method === "server/discover") {
        // MCP 2026-07-28 discovery handshake.
        result = {
          supportedVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
          capabilities: { tools: {} },
          instructions: DISCLOSURE,
          serverInfo: SERVER_INFO,
          _meta: {
            "io.modelcontextprotocol/serverInfo": {
              name: SERVER_INFO.name,
              title: SERVER_INFO.title,
              version: SERVER_INFO.version,
              description: DISCLOSURE,
            },
          },
        };
      } else if (raw.method === "initialize") {
        // MCP 2025-06-18 (and backward-compatible) handshake.
        result = {
          protocolVersion: negotiateProtocolVersion(params?.protocolVersion),
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
          instructions: DISCLOSURE,
        };
      } else if (raw.method === "ping") {
        result = {};
      } else if (raw.method === "tools/list") {
        result = { tools: TOOLS };
      } else if (raw.method === "tools/call") {
        const output = runTool(params?.name, params?.arguments ?? {});
        result = { content: [{ type: "text", text: JSON.stringify(output) }] };
      } else {
        return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
      }
      return { jsonrpc: "2.0", id, result };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        jsonrpc: "2.0",
        id,
        result: { isError: true, content: [{ type: "text", text: `${DISCLOSURE} ${msg}` }] },
      };
    }
  }

  function handlePayload(payload: unknown): JsonRpcResponse | JsonRpcResponse[] | null {
    if (!Array.isArray(payload)) return handleMessage(payload);
    if (payload.length === 0) return handleMessage(null);
    const replies = payload.map(handleMessage).filter((item): item is JsonRpcResponse => item !== null);
    return replies.length > 0 ? replies : null;
  }

  return { runTool, handleMessage, handlePayload };
}
