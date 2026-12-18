// The first read (/first-read): the questions as the server knows them, so an emailed result is built here from the
// visitor's picks (option numbers), never from text on the page. The words must match site/v14/pages/first-read.html,
// where the visitor reads them; the order of areas and options is the same. Each question keeps the id it had in the
// earlier discovery questionnaire (public/site/v12/discovery-data.js: journey + step + "-" + question), so a first read
// is saved in discovery_submissions in the same shape as before.

/** Solid, partly, open; "n" is a skipped area: not answered, so it is left out of the read and never counted as open. */
export type Grade = "s" | "p" | "o" | "n";
export type Journey = "A" | "B";
type Question = { id: string; q: string; o: [string, Exclude<Grade, "n">][] };

/** The ten areas, as on /method. */
export const AREAS = ["Business management and strategy", "Financial", "Operations", "Data", "Compliance and governance", "Product development", "Marketing and brand", "Sales", "Customer support", "Technical development"];
export const JOURNEY_NAME: Record<Journey, string> = { A: "Something new", B: "A running business" };
/** The last step, in the visitor's own words, and its id in the earlier questionnaire. */
export const LAST: Record<Journey, { id: string; q: string }> = {
  A: { id: "A11-1", q: "Anything else I should know?" },
  B: { id: "B11-0", q: "If one thing changed in the next ninety days, what should it be?" },
};
const WORD: Record<Grade, string> = { s: "Solid", p: "Partly", o: "Open", n: "Not answered" };
const OLD: Record<Grade, string> = { s: "solid", p: "partly", o: "open", n: "skipped" };

export const QUESTIONS: Record<Journey, Question[]> = {
  A: [
    { id: "A01-1", q: "What does success look like in twelve months?", o: [["Paying for itself", "s"], ["Proven with its first customers", "s"], ["Ready to raise investment", "s"], ["A new arm of a business I already run", "s"], ["I haven't pictured it yet", "o"]] },
    { id: "A02-0", q: "Do you know what it needs to earn to pay for itself?", o: [["Yes, to the number", "s"], ["Roughly", "p"], ["Not yet", "o"]] },
    { id: "A03-0", q: "Who runs it day to day once it's live?", o: [["Me", "s"], ["A team that already exists", "s"], ["A team I still need to find", "p"], ["Not decided", "o"]] },
    { id: "A04-0", q: "What does it need to know to do its job?", o: [["It will collect its own data as it goes", "s"], ["Data I already hold, in good shape", "s"], ["Data I already hold, but it needs work", "p"], ["Data from somewhere else", "p"], ["Not sure", "o"]] },
    { id: "A05-0", q: "Are there rules it has to follow from day one?", o: [["No, nothing beyond the basics", "s"], ["Yes, and I know what they are", "s"], ["It handles personal data", "p"], ["It's in a regulated industry", "p"], ["Not sure", "o"]] },
    { id: "A06-0", q: "How do you know people want it?", o: [["They already pay for something like it", "s"], ["They've told me they'd pay", "s"], ["I've seen the problem first-hand", "p"], ["It's a hunch", "o"]] },
    { id: "A07-0", q: "How will the first customers hear about it?", o: [["I already have the audience", "s"], ["Through a business I already run", "s"], ["I'll go out and find them", "p"], ["Ads and content", "p"], ["I don't know yet", "o"]] },
    { id: "A08-0", q: "How will it make money?", o: [["A subscription", "s"], ["A one-off purchase", "s"], ["A fee per use, or a commission", "s"], ["Sold as a service", "s"], ["Not decided", "o"]] },
    { id: "A09-0", q: "When a customer gets stuck, who helps them?", o: [["Me", "s"], ["A team", "s"], ["AI first, with a person behind it", "p"], ["It needs to explain itself", "p"], ["I haven't thought about it", "o"]] },
    { id: "A10-0", q: "What exists today?", o: [["Something built that needs finishing or rebuilding", "s"], ["Designs or a prototype", "p"], ["Notes and sketches", "p"], ["An idea", "o"]] },
  ],
  B: [
    { id: "B01-0", q: "Where do you want the business to be in twelve months?", o: [["More revenue", "s"], ["Better margins", "s"], ["The same output in fewer hours", "s"], ["Ready to sell, or to raise investment", "s"], ["I'm not sure", "o"]] },
    { id: "B02-0", q: "How quickly can you see how the business is doing?", o: [["Live, whenever I want", "s"], ["Every week", "p"], ["At month end", "p"], ["When the accountant tells me", "o"], ["I'm not sure the numbers are right", "o"]] },
    { id: "B03-0", q: "If a key person left tomorrow, how much would leave with them?", o: [["Very little. It's written down.", "s"], ["Some of it", "p"], ["Most of it", "o"], ["Everything", "o"]] },
    { id: "B04-0", q: "Do you trust your data?", o: [["Yes. One clean source.", "s"], ["Mostly. It needs a tidy.", "p"], ["It's spread across systems and spreadsheets", "o"], ["No", "o"]] },
    { id: "B05-0", q: "Is there a standard you need to meet?", o: [["None applies to us", "s"], ["We already hold what we need", "s"], ["We're working towards one", "p"], ["A customer or regulator is asking for one", "o"], ["Not sure what applies", "o"]] },
    { id: "B06-0", q: "Is what you sell still what customers want?", o: [["Yes. Demand is strong.", "s"], ["Mostly, but it needs refreshing", "p"], ["Customers ask for things we don't offer", "o"], ["We're not sure", "o"]] },
    { id: "B07-0", q: "Do the right people know you exist?", o: [["Yes. More enquiries than we can handle.", "s"], ["Some, mostly by word of mouth", "p"], ["Not enough of them", "o"], ["We don't know where customers come from", "o"]] },
    { id: "B08-0", q: "Could you forecast next quarter's revenue with confidence?", o: [["Yes, closely", "s"], ["Roughly", "p"], ["It's a guess", "o"], ["No", "o"]] },
    { id: "B09-0", q: "If your customers doubled next month, what would happen to support?", o: [["We'd cope", "s"], ["We'd stretch", "p"], ["We'd need to hire first", "o"], ["We'd break", "o"]] },
    { id: "B10-0", q: "What does the business run on?", o: [["Systems built for us, that fit", "s"], ["Off-the-shelf tools that work", "s"], ["Off-the-shelf tools we've outgrown", "p"], ["Spreadsheets and email", "o"]] },
  ],
};

export type FirstRead = {
  journey: Journey;
  /** One per area: the option picked, or null when skipped. */
  picks: (number | null)[];
  note: string | null;
  grades: Grade[];
};

/** Checks the visitor's journey and picks against the questions. Null when anything is out of range. */
export function readFirstRead(b: Record<string, unknown>, note: string | null): FirstRead | null {
  const journey = b.journey === "A" || b.journey === "B" ? b.journey : null;
  if (!journey || !Array.isArray(b.picks) || b.picks.length !== 10) return null;
  const qs = QUESTIONS[journey];
  const picks: (number | null)[] = [];
  for (let i = 0; i < 10; i++) {
    const v = b.picks[i];
    if (v === null) picks.push(null);
    else if (Number.isInteger(v) && (v as number) >= 0 && (v as number) < qs[i].o.length) picks.push(v as number);
    else return null;
  }
  // A skipped area is not answered (as on the page): left out of the read, not counted as open.
  const grades: Grade[] = picks.map((k, i) => (k === null ? "n" : qs[i].o[k][1]));
  return { journey, picks, note, grades };
}

/** The lead line, as on the page. Only the answered areas count. */
export function lead(r: FirstRead): string {
  if (r.grades.every((g) => g === "n")) return "No areas were answered, so there is nothing to read yet.";
  const open = r.grades.filter((g) => g === "o").length;
  if (open === 1) return "One area is open. That is where I would start.";
  if (open > 1) return `${open} areas are open. That is where I would start.`;
  return r.grades.includes("p") ? "Nothing is broken. Here's where the gains are." : "Every answer came back solid. A conversation finds the next gain.";
}

/** One line per area, for the email: "01 Business management and strategy: Open (I haven't pictured it yet)", or
 *  "02 Financial: Not answered" for a skipped area. */
export function areaLines(r: FirstRead): string[] {
  const qs = QUESTIONS[r.journey];
  return AREAS.map((a, i) => {
    const k = r.picks[i];
    return `${String(i + 1).padStart(2, "0")} ${a}: ${WORD[r.grades[i]]}${k === null ? "" : ` (${qs[i].o[k][0]})`}`;
  });
}

/** The same read in the shape the earlier questionnaire saved: answers by question id (the option's words), and a
 *  signal per step. */
export function oldShape(r: FirstRead): { answers: Record<string, string>; signals: Record<string, string> } {
  const qs = QUESTIONS[r.journey];
  const answers: Record<string, string> = {};
  const signals: Record<string, string> = {};
  qs.forEach((q, i) => {
    const k = r.picks[i];
    if (k !== null) answers[q.id] = q.o[k][0];
    signals[String(i + 1).padStart(2, "0")] = OLD[r.grades[i]];
  });
  if (r.note) answers[LAST[r.journey].id] = r.note;
  return { answers, signals };
}

/** Plain text for Ben (the admin feed's summary and the notice). */
export function summaryText(r: FirstRead, email: string, ref: string): string {
  const qs = QUESTIONS[r.journey];
  const L = [`First read · ${JOURNEY_NAME[r.journey]}`, `Reference: ${ref}`, `Email: ${email}`, "", lead(r), ""];
  qs.forEach((q, i) => {
    const k = r.picks[i];
    L.push(`${String(i + 1).padStart(2, "0")} · ${AREAS[i]} [${OLD[r.grades[i]]}]`, `  ${q.q}`, `  → ${k === null ? "not answered" : q.o[k][0]}`, "");
  });
  L.push(`11 · Where to start`, `  ${LAST[r.journey].q}`, `  → ${r.note ?? "(left empty)"}`);
  return L.join("\n");
}
