/**
 * Single source for every label, legend and help text shown in the app.
 * Tooltips behind the (i) icons read from here, so wording stays consistent.
 */

export type Tone = "sand" | "sky" | "mint" | "peach" | "lilac" | "butter" | "rose";
export type LegendItem = { label: string; tone: Tone; help: string };
export type Legend = Record<string, LegendItem>;

export const STATUS: Legend = {
  TODO: { label: "To do", tone: "sand", help: "Not started yet." },
  IN_PROGRESS: { label: "In progress", tone: "sky", help: "Someone is working on it (includes review columns)." },
  DONE: { label: "Done", tone: "mint", help: "Finished. Done tasks are never shown as overdue." },
};

export const PRIORITY: Legend = {
  LOW: { label: "Low", tone: "sand", help: "Do when there is time." },
  MEDIUM: { label: "Medium", tone: "sky", help: "Normal priority." },
  HIGH: { label: "High", tone: "peach", help: "Important - do before medium and low work." },
  URGENT: { label: "Urgent", tone: "rose", help: "Drop other work; needs attention now." },
};

export const APPROVAL: Legend = {
  NOT_SUBMITTED: { label: "Not submitted", tone: "sand", help: "The work has not been sent for review yet." },
  PENDING_REVIEW: { label: "Pending review", tone: "butter", help: "Submitted and waiting for a reviewer to approve it." },
  CHANGES_REQUESTED: { label: "Changes requested", tone: "peach", help: "The reviewer asked for changes. Rework and submit again." },
  APPROVED: { label: "Approved", tone: "mint", help: "The reviewer signed it off." },
};

export const TASK_TYPE: Legend = {
  EPIC: { label: "Campaign / Epic", tone: "lilac", help: "A large body of work that groups tasks. A client campaign is an epic with dates, budget and promo type." },
  STORY: { label: "Story", tone: "mint", help: "A deliverable described from the client's point of view." },
  TASK: { label: "Task", tone: "sky", help: "A normal piece of work or assignment." },
  BUG: { label: "Bug", tone: "rose", help: "Something that is wrong and needs fixing." },
  SUBTASK: { label: "Subtask", tone: "sand", help: "A smaller step inside a task." },
};

export const SPRINT_STATE: Legend = {
  PLANNED: { label: "Planned", tone: "sand", help: "Created but not started. Add tasks to it from the backlog." },
  ACTIVE: { label: "Active", tone: "sky", help: "The sprint the team is working on now. Only one per project." },
  COMPLETED: { label: "Completed", tone: "mint", help: "Finished. Unfinished tasks went back to the backlog." },
};

export const CAMPAIGN_STATUS: Legend = {
  PLANNED: { label: "Planned", tone: "sand", help: "Agreed but not running yet." },
  ACTIVE: { label: "Active", tone: "sky", help: "Running now." },
  ON_HOLD: { label: "On hold", tone: "butter", help: "Paused." },
  COMPLETED: { label: "Completed", tone: "mint", help: "Finished and delivered." },
};

export const PROMO_TYPE: Legend = {
  DIGITAL: { label: "Digital", tone: "sky", help: "Online promotion: social, paid ads, web, email." },
  OFFLINE: { label: "Offline", tone: "peach", help: "Physical promotion: print, hoardings, events, radio or TV." },
  BOTH: { label: "Digital + Offline", tone: "lilac", help: "A mix of online and physical promotion." },
};

export const CHANNEL_KIND: Legend = {
  DIGITAL: { label: "Digital", tone: "sky", help: "An online channel." },
  OFFLINE: { label: "Offline", tone: "peach", help: "A physical channel." },
};

export const SCOPE: Legend = {
  own: { label: "Own", tone: "sand", help: "Only records assigned to or created by the person (for projects: ones they lead)." },
  member: { label: "Member", tone: "sky", help: "Their own records plus everything in projects they are a member of." },
  all: { label: "All", tone: "mint", help: "Every record in the agency." },
};

export const RESOLUTION: Legend = {
  DONE: { label: "Done", tone: "mint", help: "The work was completed." },
  WONT_DO: { label: "Won't do", tone: "sand", help: "Closed without doing the work." },
  DUPLICATE: { label: "Duplicate", tone: "lilac", help: "The same work is tracked in another task." },
  CANNOT_REPRODUCE: { label: "Cannot reproduce", tone: "butter", help: "The reported problem could not be seen again." },
};

/** How one task can be linked to another. Each entry reads as "this task <label> the other". */
export const RELATION: Legend = {
  blocks: { label: "blocks", tone: "rose", help: "The other task cannot start or finish until this one is done." },
  blockedBy: { label: "is blocked by", tone: "peach", help: "This task is waiting on the other one." },
  relates: { label: "relates to", tone: "sky", help: "The two tasks are connected, with no order between them." },
  duplicates: { label: "duplicates", tone: "lilac", help: "This task repeats the other one." },
  duplicatedBy: { label: "is duplicated by", tone: "lilac", help: "The other task repeats this one." },
};

export const OVERDUE: LegendItem = { label: "Overdue", tone: "rose", help: "The deadline has passed and the task is not done." };

/** Plain-language explanations, keyed by where they appear. */
export const HELP = {
  // navigation and pages
  dashboard: "A snapshot of the work you are allowed to see: how much is open, what is late and who is loaded.",
  myWork: "Every task assigned to you, across all projects and standalone assignments, in one list.",
  tasks: "All tasks you can see. A task may be a quick standalone assignment or belong to a project - it is the same record either way.",
  allWorkBoard: "A board of every task in the agency, including quick tasks that are not in a project. Drag a card to another column to change its status.",
  campaigns: "Client promotions. Each campaign lives inside the brand's project and groups the tasks needed to deliver it.",
  clients: "The brands your agency works for. Each brand can have projects, campaigns and tasks.",
  approvals: "Work waiting for sign-off. The person doing the work submits it; a reviewer approves it or requests changes.",
  projects: "A project holds a backlog, sprints and boards. It can belong to a client brand or be internal agency work.",
  reports: "Counts and charts built from the tasks you are allowed to see.",
  notifications: "Alerts about work assigned to you, approaching deadlines, approvals and mentions.",
  employees: "Everyone who can sign in. Adding a person here is their invitation - they sign in with that Google account.",
  roles: "A role is a named set of permissions. A person can hold several roles and chooses one when signing in.",
  channels: "Where a piece of promotional work appears, for example Social Media or Outdoor / Print.",

  // project tool
  backlog: "The ordered list of work not yet finished. Drag tasks into a sprint to plan it; the order is the priority order.",
  board: "The active sprint as columns. Each column is a step in this project's workflow; drag a card to move it.",
  table: "Every task in the project as a sortable, filterable table.",
  projectReports: "Burndown shows work remaining in the current sprint. Velocity shows points completed in past sprints.",
  projectSettings: "Members, workflow columns and details of this project.",
  sprint: "A fixed period (usually 1-2 weeks) in which the team commits to finishing a set of tasks.",
  sprintGoal: "One sentence describing what the team wants to achieve in this sprint.",
  storyPoints: "A rough size estimate for a task (for example 1, 2, 3, 5, 8). Bigger number = more effort. Used for burndown and velocity.",
  burndown: "Points still to do, day by day. The dashed line is the ideal steady pace; the solid line is what actually remains.",
  velocity: "Points the team completed in each finished sprint. Use the average to decide how much to plan next time.",
  projectKey: "A short code (2-6 letters) that prefixes task numbers in this project, for example FM gives FM-12.",
  workflow: "The columns on this project's board, in order. Each column belongs to a group (To do, In progress, Done) used for reports.",
  columnCategory: "Which group a column counts as. Several columns can share a group, for example 'In progress' and 'In review'.",
  projectLead: "The person responsible for the project. They always have access to it.",
  projectMembers: "People who work on this project. Roles with 'Member' scope see only projects they are a member of.",

  // task fields
  taskType: "What kind of work this is. See the legend for each type.",
  taskProject: "Optional. Put the task in a project to plan it in a backlog, sprint and board. Leave empty for a quick standalone assignment.",
  taskCampaign: "The campaign (epic) this task belongs to. Choosing a campaign places the task in that campaign's project.",
  taskClient: "The client brand this work is for.",
  taskAssignee: "The person responsible for doing the work. They are notified when assigned.",
  taskChannel: "Where the promotional work will appear.",
  taskDue: "The deadline. Past this day an unfinished task is marked overdue.",
  taskPriority: "How urgent the task is compared with other work.",
  taskStatus: "Where the task is in its workflow. In a project the choices are that project's board columns.",
  taskApproval: "Review state of the work. Submit when ready; a reviewer approves or requests changes.",
  taskSprint: "The sprint the task is planned in. Empty means it is in the backlog.",
  taskParent: "Subtasks are smaller steps that belong to this task.",
  comments: "Discussion about this task. Type @ followed by a person's name to notify them.",
  attachments: "Files for this task, such as briefs and drafts. Stored in the storage bucket set up by the platform admin.",
  history: "A log of every change made to this task and who made it.",
  workTimer: "Arvo times the work automatically. The timer starts when the task is moved into an in-progress column, stops while it is paused, and ends when the task is done. It counts clock time, including nights and weekends, so pause a task when you stop working on it.",
  workLimits: "How many tasks one person may be working on, and how many they may keep on pause, at the same time. A move that would go over the limit is refused with an explanation. 0 switches a limit off.",
  timeAnalytics: "How long work takes, measured by the automatic timer: from when a task enters in progress until it is done, leaving out time on pause. Only tasks that passed through in progress are counted.",
  pushAdmin: "Phone notifications use ntfy, a free notification app for iPhone and Android. Arvo sends each alert to the person's private ntfy topic and their phone shows it. Alert titles and text pass through the ntfy server you choose.",
  pushServer: "The ntfy service that relays alerts to phones. https://ntfy.sh is the free public one. If your agency runs its own ntfy server, enter its https address and people choose that server in the app.",
  pushToken: "Only for a ntfy server that requires sign-in to publish. Create an access token on that server and paste it here. Stored encrypted.",
  pushMine: "Get Arvo's alerts on your phone through the free ntfy app. You subscribe the app to your private topic; Arvo sends your alerts there.",
  pairCode: "A 6-digit code that connects your phone without typing your long private topic. It works once and expires after 10 minutes. Never share it - whoever enters it receives your alerts.",
  pushTopic: "Your private address for alerts. Anyone who knows it can read your alerts, so treat it like a password and do not share it. If it leaks, create a new one.",
  designation: "Optional. The person's job title, for example Senior Designer or Account Manager. For information only - it does not affect permissions.",
  taskReporter: "The person who raised the task and should hear when it is done. Defaults to whoever created it.",
  taskLabels: "Free-form tags for grouping and finding tasks, for example 'diwali' or 'needs-copy'. Type one and press Enter.",
  taskStart: "The day work is planned to begin.",
  taskResolution: "How the task ended. Set when a task is moved to a Done column and cleared if it is reopened.",
  timeTracking: "Compare the time planned with the time spent. Write amounts like 2h 30m, 1d or 1w - a day is 8 hours and a week is 5 days.",
  taskEstimate: "How long the work is expected to take in total, for example 4h or 2d.",
  workLog: "Each entry records time someone spent on this task. The total is compared with the estimate.",
  linkedTasks: "Connections to other tasks, such as one task blocking another. See the legend for each link type.",
  watchers: "People who follow this task. Watchers are notified of new comments and when the task is done.",
  driveLinks: "Links to files in Google Drive, Docs, Sheets or Slides. If the file is shared as 'Anyone with the link', Arvo shows its title and preview image; otherwise it is kept as a plain link that opens for people with access.",

  // campaign fields
  promoType: "Whether the campaign runs online, offline or both.",
  budget: "The amount agreed with the client for this campaign.",
  campaignDates: "When the campaign starts and ends.",
  campaignProgress: "Share of the campaign's tasks that are done.",

  // dashboard metrics
  metricOpen: "Tasks that are not done yet.",
  metricInProgress: "Tasks someone is currently working on.",
  metricOverdue: "Unfinished tasks whose deadline has passed.",
  metricDone: "Finished tasks, and their share of all tasks you can see.",
  metricApprovals: "Tasks submitted and waiting for a reviewer.",
  workload: "Open (not done) tasks per person. A long bar means that person has a lot on their plate.",
  attention: "Tasks that are overdue or due within the next few days.",

  // admin
  permissionMatrix: "Tick what this role may do in each area. Where a scope is offered, it limits which records the permission reaches.",
  scope: "How far a permission reaches: Own, Member or All. See the legend.",
  inviteEmail: "Must be the Google account the person will sign in with. Sign-in is refused for any email not listed here.",
  multiRole: "Give more than one role if the person works in different capacities. They pick one when signing in and can switch from the top bar.",
  deactivate: "A deactivated person can no longer sign in. Their past work is kept.",
  persona: "A persona is the role you are acting as right now. Only that role's permissions apply. You can switch at any time.",

  // platform panel
  platform: "Settings for the whole installation. Secrets are stored encrypted in the database and are never shown again after saving.",
  google: "Lets people sign in with Google. Create an OAuth client in Google Cloud Console and paste its ID and secret here.",
  googleRedirect: "Add this exact address under 'Authorised redirect URIs' in your Google OAuth client.",
  storage: "Where uploaded files are kept. Works with Amazon S3 and Cloudflare R2 (any S3-compatible service).",
  storageEndpoint: "For Cloudflare R2: https://<account-id>.r2.cloudflarestorage.com. Leave empty for Amazon S3.",
  storageRegion: "For Amazon S3, the bucket's region, for example ap-south-1. For Cloudflare R2 use 'auto'.",
  email: "How Arvo sends email notifications. Choose SMTP or SendGrid, or leave off to use in-app notifications only.",
  emailFrom: "The address emails are sent from. It must be allowed by your SMTP server or verified in SendGrid.",
  smtpSecure: "Turn on for port 465 (implicit TLS). Leave off for port 587 (STARTTLS).",
  ai: "Stores an Anthropic API key and model for future AI features. Nothing in the app uses AI yet.",
  branding: "The name, logo and accent colour shown throughout the app.",
  locale: "Currency used for budgets and the time zone used for deadlines and reminders.",
  reminders: "When deadline reminders are sent. A scheduled task must run for reminders to go out - see the README.",
  organizations: "Agencies hosted on this installation. One exists today; the data model is ready for more.",
  audit: "A record of sign-in setup and configuration changes.",
  demoData: "Sample brands, people, projects and tasks loaded on first start so you can explore. Removing them cannot be undone.",
  secretField: "Stored encrypted. Leave empty to keep the saved value.",
} as const;

export type HelpKey = keyof typeof HELP;
