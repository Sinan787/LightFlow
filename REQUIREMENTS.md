# LightFlow — Prototype 1 requirements

LightFlow is a fast, minimal personal Kanban app. The first release targets individual users. Professional use may follow.

## Accepted behavior

- R1. Support web and desktop deployment from a common codebase. Keep interaction local and responsive. Use React or Angular, object-oriented TypeScript and a small set of focused classes. Review and simplify code after implementation.
- R2. Start with Backlog, To Do, In Progress and Done. Offer a simplified three-column view without Backlog. Never discard work during a switch.
- R3. Represent each project as a card. Users can create, inspect, edit and delete projects. Include title, description, creation date, optional due date and progress. Priority and color are optional.
- R4. Projects may have zero or more independent tasks. Each task has a title, description, priority, optional deadline and status. Recalculate progress from completed tasks.
- R5. Allow manual ordering and movement between columns by drag and drop. Support optional per-column WIP limits. Visually flag excess projects while allowing the move.
- R6. Open details with a click, rename by double-clicking a title, add with a plus button, confirm with Enter, dismiss with Escape and save with Cmd/Ctrl+S.
- R7. Save and reopen local files. Preserve project details, order, tasks and board configuration. Reject invalid files without replacing current work.
- R8. Use a simple Apple and Notion inspired interface. Follow system appearance by default and allow manual light and dark overrides.
- R9. Maintain English requirements and code documentation. Run functional and regression tests.

## Prototype decisions open for review

Use React and a desktop-installable web app. Use English interface copy. Store one versioned JSON snapshot per board (.lightflow) so a backup captures all related data together. Keep an automatic browser recovery copy. Save downloads a new snapshot. Theme is a device preference.

In compact mode show Backlog projects in To Do in board order. Moving a project into that list assigns To Do. Use fixed workflow names. Start with editable examples and provide a blank board action. Defer collaboration, cloud sync, attachments, comments, time tracking and nested tasks.

## Board library and entry rules

- R10. Show a local board library at startup. Allow creating named boards, selecting and switching boards, and importing files without overwriting existing boards. Preserve the original Personal board.
- R11. New projects and tasks start only in Backlog or To Do. Existing entries can move to any stage. Preserve imported statuses.
- R12. Newly assigned project and task deadlines must be today or later in local time. Allow users to retain or clear an existing overdue date.

## Quick actions and deletion

- R13. Preview tasks after 300 ms over the progress control. Keep the preview open on click and dismiss it on Escape or an outside click. Support click access without hover.
- R14. Add, rename, complete, reopen and delete tasks from the preview. Open the full editor focused on a selected task. Refresh progress immediately.
- R15. Offer project editing and deletion from a card menu. Allow eight seconds to undo the most recent project or quick task deletion in the current board.
- R16. Confirm permanent removal of a board from the local library. Preserve other boards and exported files.

## Language

- R17. Provide English, German, French, Spanish and Turkish interface settings on the home screen and board. Apply changes immediately and remember the choice in this browser. Preserve board content and interoperable file values.

- R18. Default to DD/MM/YYYY in every language. Support explicit DD.MM.YYYY, MM/DD/YYYY and YYYY-MM-DD formats. Persist the display preference independently of language. Keep stored dates unchanged.
- R19. Localize the date picker for projects and tasks in all five app languages, including month and weekday names, navigation and actions. Use the chosen numeric format for manual input.

## Board chat

- R20. Allow multiple conversations per board in a collapsible sidebar. New chats start empty. Users can select chats and delete any conversation after confirmation. Cancel pending replies on deletion or switching.
- R21. Offer a local history preference. Turning it off removes browser copies after confirmation. Keep temporary threads out of persistent storage even after re-enabling it. Board deletion removes associated chats. Never export conversations in board files.

## Proposed features

[Model-assisted drafting with Ollama](./OLLAMA_REQUIREMENTS.md) covers the interview draft, security boundaries and planned acceptance tests. Decisions D1–D14 are recorded. Detailed safeguards remain under review.

## Chat formatting and board transfer

- R22. Render Markdown, task lists, code, tables and inline or display math in chat. Disable embedded HTML, remote images and trusted TeX commands.
- R23. Summarize the first completed exchange in a title of three or four words. Save the title with that conversation. Do not send history from other chats.
- R24. Start a board transfer from an assistant reply. Let the user edit the source, choose a new project or append to an existing one, optionally estimate dates and select tasks. Review the editable draft before saving. Keep existing project fields intact when appending.
- R25. Wide chat tables scroll independently and open in a larger dialog. Preserve whole headers and inline code across desktop and narrow displays.

## AI revisions

- R26. Offer Edit with AI in a project card menu and the existing project editor. Show the outgoing project context before a user requests changes. Do not send unrelated projects or chat history.
- R27. Accept field edits on existing projects and tasks and additions of new tasks. Show old and proposed values with individual checkboxes. Keep existing tasks in place and leave duplicate additions unchecked. Require explicit Apply to update the draft and Save changes to commit it.
- R28. Block unsupported operations, invalid dates, unknown targets and duplicate edits. Cancellation or an invalid response must preserve the draft and saved board.

## Board scheduling

- R29. Offer Kanban, Gantt and calendar views of the same board. Preserve projects, task order, workflow state and unscheduled items across views.
- R30. Allow an optional project start date, including past dates for work already underway. Reject a start after the deadline. Continue enforcing R12 on deadlines. Old files default to an empty start.
- R31. Show inclusive project ranges clipped to the selected Gantt period. Mark single dates and task deadlines separately. Display project starts, deadlines and task deadlines in the calendar. Support month navigation, a shortcut to today, a task visibility toggle and editing from either view.

- R32. Offer Day, Week and Month in Calendar and Gantt only. Share the focused date within the board. Support previous, next and Today. Clicking a day number focuses that day. Weeks begin Monday.
- R33. Keep Kanban free of date controls and count all cards toward WIP limits. Show ongoing projects on each applicable day in the day and week calendars.
- R34. Configure the Gantt timeline separately from the calendar and Kanban. Offer 1, 7, 14 or 28 days, 1, 2, 4, 6, 8 or 12 ISO weeks, or 1, 3, 6 or 12 months. Keep bars and deadlines aligned to actual days. Click a grouped heading to see that period in daily detail.
- R35. Offer Standard, Deuteranopia, Protanopia, Tritanopia and High contrast profiles in Settings. Keep status and priority readable through text and indicate WIP violations with a warning symbol.
- R36. Allow text sizing from 100% to 200% independently of language and appearance. Apply changes immediately and remember them locally across boards and reloads.

## Project scheduling

- R37. Configure working weekdays and daily capacity locally. Default to all seven days and eight hours. Require at least one weekday and 1–24 whole hours.
- R38. Offer explicit scheduling in Edit with AI and recognize common scheduling phrases. Require a fresh choice between preserving and recalculating dates before each plan. Leave completed tasks unchanged.
- R39. Estimate remaining hours and dependencies for each open task. Retry missing estimates for up to three rounds. Reject incomplete, circular or conflicting plans. Share daily capacity across independent tasks within the current project.
- R40. Preview the entire schedule, including effort and date ranges. Apply dates together to the draft and require Save changes before committing. Keep task ranges visible in Gantt and Calendar and support older boards without task starts.
- R41. A project deadline must be at least the latest nonempty task deadline, including completed tasks. Fill missing deadlines and extend earlier ones on edit, AI transfer, scheduling, restore and import. Preserve later project deadlines during ordinary task edits.

## Home dashboard

- R42. Show a localized time-of-day greeting without a personal name, the local date and a rotating short thought. Display counts of unfinished projects, those due today and those overdue across all local boards.
- R43. Support board search, favorites, color and icon selection. Show progress, project status counts and the last known edit time. Each task contributes one unit. A project with no tasks contributes one unit.
- R44. Allow creation, editing, duplication and confirmed deletion from the dashboard. Preserve board chats on rename. Duplicates have independent projects, no favorite flag and no copied chat history.

## Desktop distribution

- R45. Package the same React application for Windows, macOS and Linux. Load compiled assets locally, with no development server or cloud login. Keep Ollama optional.
- R46. Keep the desktop profile separate from browser data. Support manual board transfer through existing .lightflow files. Use a single application instance and retain local data across restarts.
- R47. Prepare GitHub Release downloads from version tags. Run automated checks before packaging and leave releases in draft for maintainer review.
- R48. License the project under MIT. Include license notices in the desktop packages. Keep local boards, private profiles, credentials and build artifacts out of Git.
