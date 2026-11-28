// Which repository each section of a plan changes, in a workspace. The `Repository:` line is part of the approved text
// (the body hash covers it), so changing it makes the plan stale. Pure: text in, data out.

export interface SectionRepository {
  n: number;
  title: string;
  values: string[]; // one per `Repository:` line
  first: boolean; // the first of them is the first line under the heading
  text: string; // the section's other lines
}

export function sectionRepositories(body: string): SectionRepository[] {
  const out: SectionRepository[] = [];
  let fenced = false;
  let started = false; // the section already has a line of content
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const heading = /^##\s+(\d+)\.\s+(.+?)\s*$/.exec(line);
    if (heading) {
      out.push({ n: Number(heading[1]), title: heading[2]!, values: [], first: false, text: "" });
      fenced = false;
      started = false;
      continue;
    }
    const section = out[out.length - 1];
    if (!section || line.trim() === "" || /^\s*Note:/.test(line)) continue;
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const named = fenced ? null : /^Repository:(.*)$/.exec(line);
    if (named) {
      if (section.values.length === 0) section.first = !started;
      section.values.push(named[1]!.trim());
    } else section.text += `${line}\n`;
    started = true;
  }
  return out;
}

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A module's path as a path (`api/...` or `api` in backticks), so that the same word in a sentence names nothing.
export const namesPath = (text: string, path: string): boolean => new RegExp(`(?:^|[^\\w./-]|\\./)${escaped(path)}/|\`${escaped(path)}\``, "m").test(text);
