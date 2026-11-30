/** Fills {{tokens}} in static FAQ copy from live experience data. */
import { FAQ, type FaqEntry } from "@/content/site";
import type { PublicExperience } from "@/lib/queries/public";
import { fmtDuration } from "@/lib/time";
import { shortestMinutes } from "./format";

const listJoin = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

function groupBy<T>(items: T[], key: (t: T) => string | number): Map<string | number, T[]> {
  const m = new Map<string | number, T[]>();
  for (const i of items) m.set(key(i), [...(m.get(key(i)) ?? []), i]);
  return m;
}

const ensurePeriod = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

const bySlug = (experiences: PublicExperience[], slug: string) => experiences.find((e) => e.slug === slug);

export function cancellationPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) return "24 hours before your session";
  const groups = [...groupBy(experiences, (e) => e.cancellationHours).entries()].sort(([a], [b]) => Number(a) - Number(b));
  if (groups.length === 1) return `${groups[0][0]} hours before your session`;
  const clauses = groups.map(([h, es]) => `${h} hours before for ${listJoin(es.map((e) => e.name))}`);
  if (clauses.length === 2) return `${clauses[0]}, and ${clauses[1]}`;
  return listJoin(clauses);
}

/** "Beatmaking Studio holds up to 15 guests, Learn to DJ Experience holds up to 5 guests and …" */
export function capacityPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) return "Capacity depends on the experience";
  return listJoin(
    experiences.map((e) => `${e.name} holds up to ${e.maxGuests} guests${e.minGuests > 1 ? ` (minimum booking of ${e.minGuests})` : ""}`),
  );
}

/** "Beatmaking Studio: East Village, Manhattan. Learn to DJ Experience: …" */
export function locationsPhrase(experiences: PublicExperience[]): string {
  const list = experiences.map((e) => `${e.name}: ${e.locationArea}`).join(". ");
  return list
    ? `${list}. Exact studio address and arrival instructions are in your confirmation email.`
    : "Exact studio address and arrival instructions are in your confirmation email.";
}

export function experienceSummariesPhrase(experiences: PublicExperience[]): string {
  const parts = experiences
    .map((e) => {
      const desc = (e.summary || e.tagline || "").trim();
      return desc ? `${e.name}: ${ensurePeriod(desc)}` : e.name;
    })
    .filter(Boolean);
  if (parts.length) return parts.join(" ");
  return "Explore each experience on our Experiences page to see what to expect in the studio.";
}

export function durationsPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) return "Each session slot is 2 hours.";
  const baseGroups = [...groupBy(experiences, (e) => shortestMinutes(e)).entries()].sort(([a], [b]) => Number(a) - Number(b));
  const base =
    baseGroups.length === 1
      ? `Each session slot is ${fmtDuration(Number(baseGroups[0][0]))}.`
      : `Each session slot is ${listJoin(baseGroups.map(([m, es]) => `${fmtDuration(Number(m))} for ${listJoin(es.map((e) => e.name))}`))}.`;

  const withExtra = experiences.filter((e) => e.durationOptions.some((o) => o.minutes > shortestMinutes(e)));
  const withoutExtra = experiences.filter((e) => !e.durationOptions.some((o) => o.minutes > shortestMinutes(e)));
  if (!withExtra.length) return base;
  if (!withoutExtra.length) return `${base} You can add extra hours when you pick your time on the booking calendar.`;
  return `${base} For ${listJoin(withExtra.map((e) => e.name))}, you can add extra hours when you pick your time on the booking calendar. Extra hours aren't offered for ${listJoin(withoutExtra.map((e) => e.name))}.`;
}

export function cohostsPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) {
    return " Two co-hosts (Sidney Mills and Daniel Fox) assist with Music Production Experience and one co-host assists with Meditation Experience.";
  }
  const prod = bySlug(experiences, "music-production");
  const well = bySlug(experiences, "sound-meditation");
  if (prod && well) {
    return ` Two co-hosts (Sidney Mills and Daniel Fox) assist with ${prod.name} and one co-host assists with ${well.name}.`;
  }
  if (prod) return ` Two co-hosts (Sidney Mills and Daniel Fox) assist with ${prod.name}.`;
  if (well) return ` One co-host assists with ${well.name}.`;
  return "";
}

export function agesPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) {
    return "Music Production Experience is open to ages 10 and up. For Learn to DJ Experience and Meditation Experience, get in touch before booking if anyone in your group is under 18.";
  }
  const withMinAge = experiences.filter((e) => typeof e.minAge === "number" && e.minAge > 0);
  const withoutMinAge = experiences.filter((e) => !(typeof e.minAge === "number" && e.minAge > 0));
  const parts: string[] = [];
  const ageGroups = [...groupBy(withMinAge, (e) => e.minAge as number).entries()].sort(([a], [b]) => Number(a) - Number(b));
  for (const [age, es] of ageGroups) {
    const verb = es.length === 1 ? "is" : "are";
    parts.push(`${listJoin(es.map((e) => e.name))} ${verb} open to ages ${age} and up.`);
  }
  if (withoutMinAge.length) {
    parts.push(`For ${listJoin(withoutMinAge.map((e) => e.name))}, get in touch before booking if anyone in your group is under 18.`);
  }
  return parts.join(" ");
}

export function bringPhrase(experiences: PublicExperience[]): string {
  const parts = ["All gear is included."];
  if (!experiences.length) {
    parts.push(
      "For Learn to DJ Experience, each participant brings 5 songs for their mix.",
      "For Music Production Experience, you're welcome to bring a song you love, a voice memo of an idea or some lyrics.",
      "For Meditation Experience, wear comfortable clothes.",
    );
    return parts.join(" ");
  }
  const dj = bySlug(experiences, "dj-session");
  const prod = bySlug(experiences, "music-production");
  const well = bySlug(experiences, "sound-meditation");
  if (dj) parts.push(`For ${dj.name}, each participant brings 5 songs for their mix.`);
  if (prod) parts.push(`For ${prod.name}, you're welcome to bring a song you love, a voice memo of an idea or some lyrics.`);
  if (well) parts.push(`For ${well.name}, wear comfortable clothes.`);
  return parts.join(" ");
}

export function wellnessGroupsPhrase(experiences: PublicExperience[]): string {
  const well = bySlug(experiences, "sound-meditation");
  const name = well?.name ?? "Meditation Experience";
  const min = well?.minGuests ?? 6;
  const max = well?.maxGuests ?? 15;
  const shared =
    min > 1
      ? `Shared ${name} sessions have a minimum booking of ${min} guests and hold up to ${max}.`
      : `Shared ${name} sessions hold up to ${max} guests.`;
  return `${shared} You can also book a private ${name} session directly on the calendar for any group size up to ${max} — select your 2-hour slot and toggle Private to see pricing — or send a custom inquiry for larger groups or off-site events.`;
}

export function corporateExperiencesPhrase(experiences: PublicExperience[]): string {
  if (!experiences.length) return "All of our experiences work for teams.";
  if (experiences.length === 1) return `${experiences[0].name} works great for teams.`;
  return `${listJoin(experiences.map((e) => e.name))} all work for teams.`;
}

export function resolveFaq(experiences: PublicExperience[], entries: FaqEntry[] = FAQ): FaqEntry[] {
  const prod = bySlug(experiences, "music-production");
  const dj = bySlug(experiences, "dj-session");
  const well = bySlug(experiences, "sound-meditation");
  const tokens: Record<string, string> = {
    productionName: prod?.name ?? "Music Production Experience",
    djName: dj?.name ?? "Learn to DJ Experience",
    wellnessName: well?.name ?? "Meditation Experience",
    experienceSummaries: experienceSummariesPhrase(experiences),
    durations: durationsPhrase(experiences),
    cohosts: cohostsPhrase(experiences),
    locations: locationsPhrase(experiences),
    ages: agesPhrase(experiences),
    bring: bringPhrase(experiences),
    capacity: capacityPhrase(experiences),
    cancellation: cancellationPhrase(experiences),
    wellnessGroups: wellnessGroupsPhrase(experiences),
    corporateExperiences: corporateExperiencesPhrase(experiences),
  };
  const filtered = experiences.length
    ? entries.filter((f) => !f.requiresSlug || experiences.some((e) => e.slug === f.requiresSlug))
    : entries;
  const replace = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => tokens[k] ?? "");
  return filtered.map((f) => ({ ...f, q: replace(f.q), a: replace(f.a) }));
}
