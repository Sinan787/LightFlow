# LightFlow

Created by [Sinan787](https://github.com/Sinan787).

LightFlow is a local-first Kanban app with Gantt timelines, a calendar and optional AI through local Ollama or OpenAI Cloud. Organize projects and tasks without an account. The interface supports English, German, French, Spanish and Turkish.

## Desktop

When a release is available, open **Releases** on the GitHub repository and download the asset for your platform. No app store, development server or Ollama installation is required for normal board use.

| Platform | Package | Installation |
| --- | --- | --- |
| macOS on Apple silicon | .dmg | Open the image and drag LightFlow into Applications. |
| Windows x64 | .exe | Run the setup wizard. |
| Linux x64 | .AppImage | Mark the file executable and run it on a distribution with AppImage support. |

These development packages have no verified publisher signature. macOS builds use ad hoc signing without notarization. Operating systems may warn or block installation. You can also build from reviewed source.

Desktop and web use separate local storage. To transfer a board, save its .lightflow file in one version and open it in the other. Chats and global preferences are separate and stay in the original profile. Back up boards before removing app data.

## Build from source

Use Node.js 24 or newer. Run `npm ci` and `npm run desktop`. To package locally, run `npm run package:mac`, `npm run package:win` or `npm run package:linux` on the corresponding operating system. Find the results in `release/`. The initial build downloads Electron and platform tools.

[Contribution and release guide](CONTRIBUTING.md) · [Requirements](REQUIREMENTS.md)


## Run and deploy

Use Node 24 or newer. Run `npm ci`, then `npm run dev` and open the printed URL. Choose Personal board for editable examples or click New board and enter a name. Use Boards to return to the library.

Run `npm run build` and serve the contents of `dist/` on a static HTTPS host. The manifest requests a standalone window. On browsers that support desktop installation, use the browser's install or add-to-dock command. The web version requires its host to load. The desktop app ships the compiled assets inside the application.

## Code guide

- [Board and Project](src/board.ts) own workflow rules and data. A single ordered array preserves the relative order of cards across layout changes. A move removes the project and inserts it before the target, or appends it. WIP counts derive from visible cards. Task records have no separate lifecycle outside a project. Completed tasks are counted on demand.
- [App](src/main.tsx) renders React class views. Event handlers mutate the board and request a render through `changed()`. The editor clones a project, so Escape discards nested task edits. The same field bindings serve both projects and tasks. A click opens the editor with the title selected, including when double-clicking.
- [StorageFile](src/storage.ts) writes a recovery snapshot after committed changes. Save downloads a complete JSON file. Cmd/Ctrl+S commits a valid open form first. Opening a file validates version, dates, status values, titles and limits before adding a separate board named after the file. Browser recovery is per origin and shared across tabs. Use one editing tab and keep downloaded backups.
- [Styles](src/style.css) follow the system color scheme with manual overrides. On narrow screens the board scrolls horizontally. Use the status selector to move cards without dragging.

## Verification

Run `npm test` for domain regressions. Run `npx playwright install chromium` once and `npm run e2e` for browser flows. Set `BROWSER_PATH` to use an existing compatible Chromium executable. Playwright starts and stops its own Vite server on port 5182.

## Quick actions

[QuickView](src/QuickView.tsx) shares one floating panel across cards. Hover over progress to preview tasks or click to pin. Use the pencil to rename, Enter to submit and a task title to open its details. Clearing a completed checkbox returns the task to To Do. New quick tasks start in To Do.

Quick edits persist immediately. Undo restores the latest deleted project or quick task at its former index for eight seconds while on the same board. In the full editor, task edits remain drafts until saved. Cancel discards them. Board deletion requires confirmation and is permanent in this browser. A stored null marker keeps the initial example board from returning after deletion.

## Language

[Locale](src/language.ts) uses English message keys and a German, French, Spanish and Turkish translation table. English is the initial default. The navigation selector updates the document language and UI labels. The preference is stored separately from board snapshots. Status, priority and theme options keep stable internal values. User content and editable examples stay in their original language. Native validation prompts follow browser settings.

The calendar icon selects a browser-local display format. DD/MM/YYYY is the default format in every language. All formats use the calendar components of the ISO date directly. [DateField](src/DateField.tsx) accepts the selected format and opens a localized calendar via its button or Arrow Down. Month and weekday names follow the interface language.

## Settings and local discovery

Open the gear on the board or home screen. Test connection reads only the installed model list from the loopback Ollama service. Choose a model to save its name in this browser. The [settings dialog](src/Settings.tsx) receives a [ModelProvider](src/provider.ts) through its props. Chat requires a selected model. No project data is included automatically. To start a local test process with cloud features disabled, run `OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 ollama serve` if no other service is running.

## Desktop agents

Install and sign in to [Codex](https://developers.openai.com/codex/cli/) or [Claude Code](https://code.claude.com/docs/en/setup) using the CLI’s own login. LightFlow checks standard executable locations including `~/.local/bin` and the desktop process PATH, then checks bundled executables in the VS Code extensions for Codex and Claude Code. Use a current native CLI. The web version has no process bridge.

- In **Assistant**, select Codex or Claude Code to ask questions, continue a thread or turn a reply into a draft with **Add to board**. Check the preview for messages from earlier exchanges.
- In a project’s **Edit with AI** dialog, select an agent, choose the project or one task, enter the instruction and review the context. Run the agent, review the summary and proposed changes, then apply selected items to the draft and save. Invalid proposals are discarded. Agents cannot save a board themselves.
- For coding tasks only, enable folder edits, select a trusted working copy and confirm the executable and directory. Codex uses workspace-write and can run commands. Claude Code uses file tools with automatic edit approval. File changes happen immediately, independently of board approval. Cancellation, failures and closing the draft do not roll back files. Use version control, review the diff and keep secrets out of the workspace.

Without folder access, jobs start in a temporary directory with Codex in read-only mode and shell tools disabled or Claude Code without built-in tools. CLI permissions and provider policies apply. These are external processes and may transmit data or incur charges. Use only trusted installations and prompts. LightFlow runs one job at a time with a ten-minute process limit. Shorter timeouts apply to chat and board transfer. No background agent or unattended board access is enabled.

## OpenAI-compatible servers

Select **OpenAI-compatible API** in the assistant or settings. Enter the server’s API base URL including its path, for example `http://127.0.0.1:1234/v1` or `https://example.org/api/v1`. Remote connections require HTTPS. HTTP is allowed for localhost, 127.0.0.1 and [::1]. Do not put credentials in the URL.

Enter an optional bearer token and choose **Test connection** to request `GET /models`. Select a suggested model ID or type an ID directly if the server does not list models. LightFlow sends approved requests to `POST /chat/completions` using `model`, `messages` and `max_tokens`. The response must contain text in `choices[0].message.content`. Structured board features require a model that follows JSON instructions. The browser version also requires the server to allow cross-origin requests.

The address, model and token are session-only. Editing the URL clears the token and model. Verify the destination before testing or sending. A local gateway can forward data to another service. Retention and fees depend on that service.

## Optional OpenAI Cloud

In Settings, choose **AI provider → OpenAI · Cloud**, enter your own API key, test the connection and select a model. The test authenticates directly with `https://api.openai.com/v1/models` and sends no board content. Small model aliases appear first. Availability, pricing and support for structured outputs vary by model.

Use only a trusted personal installation. The key is accessible to the running client. Never embed a shared key in a deployment. LightFlow keeps the key in memory and clears it when you switch to Ollama or reload. Each reload starts with Ollama. Chat history has a separate local storage setting.

Review each request before it leaves the device. Existing chats can include earlier local messages, so start a new chat for a clean context. The preview shows the entire JSON body, including instructions and any project data. Approval sends one Chat Completions request with `store: false`. API fees and [OpenAI data retention policies](https://developers.openai.com/api/docs/guides/your-data) apply. Cloud chat titles are generated locally. There are no automatic retries or provider fallbacks.

## Chat

Select a model in Settings and open the speech bubble on a board. Enter sends and Shift+Enter adds a line. The plus button creates an independent conversation. The picker switches between chats. Confirm the trash action to remove a conversation and cancel its pending request. Switching boards or threads discards late results. Collapsing the sidebar allows a reply to finish.

[Assistant](src/Assistant.tsx) sends plain text with a system instruction, interface language and up to two recent exchanges from that thread (6,000 bytes combined user and conversation text, 2,600 bytes per new message). The Ollama adapter checks the server's reported cloud-disabled state and model list first. A trusted local Ollama installation with a compatible status endpoint is required. Text chat does not modify projects.

[ChatStore](src/chats.ts) keeps completed exchanges per board in unencrypted localStorage by default. Use one editing tab. Turning off history clears persisted conversations across boards after confirmation. Opened chats remain in memory until reload. Re-enable storage and start a new chat for persistent conversations. Deletion removes LightFlow's local copy, not other tabs, system backups or server logs.

For an optional local integration run, set LIGHTFLOW_TEST_MODEL=qwen3.5:9b when running the browser suite. The chat smoke test sends a synthetic prompt only.

## Formatted messages and board drafts

[Markdown](src/Markdown.tsx) loads on demand. It supports GitHub-style Markdown, code fences, tables and KaTeX math. Use dollar delimiters for inline math and double dollars for display math. Raw HTML and external images are disabled. HTTP links open only on click. The first exchange also triggers a short local title request. If interrupted, a short extract is used.

Select **Add to board** on a reply. [BoardTransfer](src/BoardTransfer.tsx) shows the editable source and destination. The selected model receives the edited text, date, language and instructions. The destination and existing board content stay in LightFlow. [ProjectGenerator](src/proposals.ts) validates a single proposal of 1–12 tasks. Matching titles start unchecked. Choose tasks and review the regular editor. Saving is explicit. Cancel leaves the board unchanged.

Wide tables scroll horizontally inside the message. Choose **Expand table** for a larger view and press Escape to return to the chat.

## Revising existing projects

Choose **Edit with AI** in a card menu or in the project editor. Describe the change, inspect the project context and generate a proposal. For example, “Raise priority to High and add a task to test checkout.” The current draft, including unsaved edits and tasks, is used. This action does not use or change the chat history.

[RevisionDialog](src/RevisionDialog.tsx) shows selectable differences. [Revision](src/proposals.ts) checks target references and allowed field names, validates values and rejects duplicate writes. Generated task identifiers only refer to positions in the current request. The model cannot delete tasks or rewrite the board. Requests are limited to 6,000 UTF-8 bytes of instruction and serialized project data. Responses allow 30 field edits and 12 task additions. Apply edits the draft. Review it and choose **Save changes** or cancel to discard.

## Board views

Use the view selector beside the board name. [Schedule](src/Schedule.tsx) derives both time views directly from the current board. The Gantt chart shows a bar from project start through the due date. A flag represents a start alone and a diamond marks a deadline alone. Select **Set dates** on an unscheduled project, or open a project or task directly from a chart entry.

The monthly calendar lists starts and deadlines. Day and week views also include ongoing projects. Click a date number in the calendar or Gantt header to focus that day. Use the arrows to move by the selected period or Today to return. Weeks run Monday through Sunday. Expand **No dates** to schedule undated entries. Views share the focused date while the board stays open. Gantt zoom can be adjusted independently. Kanban always shows all cards and has no date controls. Start dates are optional ISO dates in board files. The app never assumes that the creation date was the project start.

In Gantt, choose Day, Week or Month and use the adjacent range selector. Multiple weeks show ISO week numbers and dates. Multiple months show month and year. Click a grouped heading to zoom into its individual days. The arrows move one selected unit at a time. Changing Gantt zoom does not change the calendar scale.

### Accessibility settings

Open Settings → Accessibility to change the color profile or font size. Choose Standard and 100% to restore the defaults. The profiles are presets for visual preferences. Status and priority labels remain available independently of color.

`DisplayPreferences` in `src/display.ts` validates browser preferences and updates the document root. The CSS uses relative font sizes to respect browser defaults and shared status colors across Kanban, Gantt and Calendar. If local storage is unavailable, changes still apply for the current page.

### AI scheduling

Set working days and daily hours in Settings. In Edit with AI, select Plan all open tasks or enter a scheduling request. Choose whether to keep existing dates or recalculate. Review estimated hours and dates, apply the plan to the draft, then save the project.

`ProjectPlanner` asks the existing provider for estimates in groups of up to six tasks. It validates IDs, effort and dependency order before allocating whole hours from today. Equal-deadline tasks share available hours in rotation. Dependencies can finish and release a successor on the same day. Fixed dates constrain the schedule. Recalculation replaces dates on the project and its open tasks. A project without tasks is scheduled as one work item.

Capacity applies to the selected project only. Holidays, other boards and time off are not deducted. The scheduler uses the configured work week and preserved dates. Free-text calendar constraints are not parsed as binding dates. Set fixed dates in the editor and choose Keep dates for those constraints. Effort estimates and dependencies are temporary. Only the resulting dates are saved.

### Project deadlines

`Project.syncDeadline()` uses the latest dated task as the minimum project deadline. The editor disables earlier calendar dates and adjusts earlier typed deadlines. Loading a board applies the same rule in memory. Moving a task earlier or removing it does not shorten the project automatically.

### Home dashboard

`Dashboard` renders board cards, search and an editor for board metadata. It refreshes the greeting and project counters every minute using the device clock. Localized messages rotate every six hours without sending data to a model. Search filters the cards while the counters always cover all boards.

`Board.progress` counts completed tasks plus completed standalone projects as a percentage of all tasks and standalone projects. Backlog and To Do share the first status count. Older files use default icons and colors until customized. The board file includes appearance, favorite status and the last known edit timestamp. Chats stay in separate local storage and follow a renamed board.

## License

LightFlow is available under the [MIT License](LICENSE). Third-party software retains its own licenses. The production build generates a list of bundled frontend notices in `dist/THIRD_PARTY_LICENSES.md`. Ollama and model weights are separate installations.
