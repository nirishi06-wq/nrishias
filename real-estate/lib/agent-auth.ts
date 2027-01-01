import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Logins for the employee dashboard (/agent), kept in Vercel as AGENT_ACCOUNTS, a JSON list:
 *   [{"username":"jansi","password":"…","name":"Jansi"}]
 * "name" is how the agent appears in the sheet's "Handled by" column.
 * Changing a password signs that agent out everywhere.
 */
export const AGENT_COOKIE = "5star_agent";
export const AGENT_PATH = "/agent";

export type Agent = { username: string; name: string };
type Account = Agent & { password: string };

export function agentAccounts(): Account[] {
  try {
    const list = JSON.parse(process.env.AGENT_ACCOUNTS ?? "[]") as Partial<Account>[];
    return list
      .filter((a) => a.username && a.password && a.name)
      .map((a) => ({ username: a.username!.trim().toLowerCase(), password: a.password!, name: a.name!.trim() }));
  } catch {
    return [];
  }
}

const sign = (a: Account) => createHmac("sha256", a.password).update(`5-star-agent:${a.username}`).digest("hex");
const same = (x: string, y: string) => {
  const a = Buffer.from(x);
  const b = Buffer.from(y);
  return a.length === b.length && timingSafeEqual(a, b);
};

/** The account for these details, or null. Compares in constant time. */
export function checkLogin(username: string, password: string): Account | null {
  const u = username.trim().toLowerCase();
  const account = agentAccounts().find((a) => a.username === u);
  if (!account) return null;
  return same(sign({ ...account, password }), sign(account)) ? account : null;
}

export function sessionValue(a: Account) {
  return `${a.username}.${sign(a)}`;
}

/** The signed-in agent, or null. */
export async function currentAgent(): Promise<Agent | null> {
  const value = (await cookies()).get(AGENT_COOKIE)?.value ?? "";
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const account = agentAccounts().find((a) => a.username === value.slice(0, dot));
  return account && same(value, sessionValue(account)) ? { username: account.username, name: account.name } : null;
}

/** "Jansi", "jansi " and "JANSI" in the sheet all mean the same agent. */
export const isAgent = (handledBy: string, agent: Agent) => handledBy.trim().toLowerCase() === agent.name.toLowerCase();
