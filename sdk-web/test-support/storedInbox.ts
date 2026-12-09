// The stored inbox of a project as the core writes it (src/core/inbox/erase.ts): the list of the people with a copy and the two entries of each.
import type { FakeStorage } from "./fakeStorage";

const NS = (project: string) => `espresso:inbox:v1:${project}:`;

export function seed(local: FakeStorage, users: string[], project = "pk_live_test"): void {
  for (const user of users) for (const name of ["cache", "queue"]) local.setItem(`${NS(project)}${user}:${name}`, "[]");
  local.setItem(`${NS(project)}users`, JSON.stringify(users));
}

/** The people who still have an entry; the list of the project must name exactly them. */
export function stored(local: FakeStorage, project = "pk_live_test"): string[] {
  const users = [...local.data.keys()].filter((k) => k.startsWith(NS(project)) && k !== `${NS(project)}users`).map((k) => k.slice(NS(project).length).split(":")[0]);
  const found = [...new Set(users)].sort();
  const listed = (JSON.parse(local.getItem(`${NS(project)}users`) || "[]") as string[]).sort();
  if (listed.join() !== found.join()) throw new Error(`the list names ${listed.join()} and the entries belong to ${found.join()}`);
  return found;
}
