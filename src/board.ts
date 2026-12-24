import { z } from "zod";
export const stages = ["Backlog", "To Do", "In Progress", "Done"] as const;
export const priorities = ["Low", "Medium", "High"] as const;
export type Stage = (typeof stages)[number];
const fields = z.object({
  start: z.union([z.literal(""), z.iso.date()]).optional(),
  title: z.string().trim().min(1),
  description: z.string(),
  due: z.union([z.literal(""), z.iso.date()]),
  priority: z.enum(priorities),
  status: z.enum(stages),
});
export type Task = z.infer<typeof fields>;
const project = fields
  .extend({
    start: fields.shape.due.default(""),
    created: z.iso.date(),
    tasks: z.array(
      fields.refine((t) => EntryRules.ordered(t.start ?? "", t.due)),
    ),
  })
  .refine((p) => EntryRules.ordered(p.start, p.due));
export const colors = ["Forest", "Ocean", "Violet", "Amber", "Rose"] as const;
export const icons = ["Grid", "Briefcase", "Book", "Home", "Rocket"] as const;
const snapshot = z.object({
  color: z.enum(colors).default("Forest"),
  icon: z.enum(icons).default("Grid"),
  favorite: z.boolean().default(false),
  updated: z.string().datetime().optional(),
  version: z.literal(1),
  compact: z.boolean(),
  limits: z.partialRecord(z.enum(stages), z.int().positive()),
  projects: z.array(project),
});
export class EntryRules {
  static ordered(start: string, due: string) {
    return !start || !due || start <= due;
  }
  static today() {
    return new Date().toLocaleDateString("sv-SE");
  }
  static statuses(existing: boolean) {
    return existing ? stages : stages.slice(0, 2);
  }
  static valid(item: Task, previous?: Task) {
    return (
      this.statuses(!!previous).includes(item.status) &&
      (!item.due || item.due === previous?.due || item.due >= this.today())
    );
  }
}
export class Project implements Task {
  title = "";
  description = "";
  due = "";
  priority: Task["priority"] = "Medium";
  status: Stage = "To Do";
  start = "";
  created = EntryRules.today();
  tasks: Task[] = [];
  constructor(data: Partial<Task> & { start?: string } = {}) {
    Object.assign(this, data);
    this.syncDeadline();
  }
  get latestTaskDue() {
    return this.tasks.reduce(
      (latest, t) => (t.due > latest ? t.due : latest),
      "",
    );
  }
  syncDeadline() {
    const latest = this.latestTaskDue;
    if (latest > this.due) this.due = latest;
  }
  get completed() {
    return this.tasks.filter((t) => t.status === "Done").length;
  }
  addTask() {
    this.tasks.push({
      title: "",
      description: "",
      due: "",
      priority: "Medium",
      status: "To Do",
    });
  }
}
export class Board {
  readonly version = 1;
  color: (typeof colors)[number] = "Forest";
  icon: (typeof icons)[number] = "Grid";
  favorite = false;
  updated?: string;
  get progress() {
    let total = 0,
      done = 0;
    for (const p of this.projects) {
      total += p.tasks.length || 1;
      done += p.tasks.length ? p.completed : Number(p.status === "Done");
    }
    return total ? Math.round((done / total) * 100) : 0;
  }
  compact = false;
  limits: Partial<Record<Stage, number>> = {};
  projects: Project[] = [];
  static read(json: string) {
    const data = snapshot.parse(JSON.parse(json));
    const board = new Board();
    board.color = data.color;
    board.icon = data.icon;
    board.updated = data.updated;
    board.favorite = data.favorite;
    board.compact = data.compact;
    board.limits = data.limits;
    board.projects = data.projects.map((p) => new Project(p));
    return board;
  }
  get columns() {
    return this.compact ? stages.slice(1) : stages;
  }
  cards(stage: Stage) {
    return this.projects.filter(
      (p) =>
        p.status === stage ||
        (this.compact && stage === "To Do" && p.status === "Backlog"),
    );
  }
  // A compact reorder promotes the moved card only, keeping other statuses intact.
  move(card: Project, stage: Stage, before?: Project) {
    if (card === before) return;
    this.projects = this.projects.filter((p) => p !== card);
    card.status = stage;
    this.projects.splice(
      before ? this.projects.indexOf(before) : this.projects.length,
      0,
      card,
    );
  }
  remove(card: Project) {
    this.projects = this.projects.filter((p) => p !== card);
  }
  static examples() {
    const board = new Board();
    board.limits["In Progress"] = 3;
    const add = (
      status: Stage,
      title: string,
      priority: Task["priority"],
      description: string,
      done: number,
      ...titles: string[]
    ) => {
      const p = new Project({ status, title, priority, description });
      titles.forEach((title, i) => {
        p.addTask();
        Object.assign(p.tasks[i], {
          title,
          status: i < done ? "Done" : "To Do",
        });
      });
      board.projects.push(p);
    };
    add(
      "Backlog",
      "Home office refresh",
      "Low",
      "Find a better layout for the desk and shelves.",
      0,
      "Measure space",
      "Sketch layout",
      "Order shelves",
    );
    add(
      "Backlog",
      "Learn film photography",
      "Medium",
      "Explore black and white film with the old Pentax.",
      0,
    );
    add(
      "To Do",
      "Plan Japan trip",
      "High",
      "Map out two weeks in Kyoto and Tokyo.",
      1,
      "Choose dates",
      "Book flights",
      "Reserve hotels",
      "Plan routes",
    );
    add(
      "To Do",
      "Reading list",
      "Low",
      "Pick five books for the next season.",
      0,
      "Ask for recommendations",
      "Visit library",
    );
    add(
      "In Progress",
      "Portfolio redesign",
      "High",
      "Update case studies and simplify the homepage.",
      3,
      "Audit",
      "Sketch",
      "Write copy",
      "Build",
      "Publish",
    );
    add(
      "In Progress",
      "Half marathon training",
      "Medium",
      "",
      1,
      "Find a race",
      "Start training",
      "Race day",
    );
    add("Done", "Organize photos", "Low", "", 2, "Sort albums", "Back up");
    add(
      "Done",
      "Monthly budget",
      "Medium",
      "",
      2,
      "Review expenses",
      "Set savings goal",
    );
    return board;
  }
}
