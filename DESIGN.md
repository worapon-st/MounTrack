# Design: Workbench (working name)

How the app looks and feels. `SPEC.md` says what it does.

## 1. Which source wins

1. This file.
2. `reference/mockups/`: our own screens. Follow them for colour, type, icons, spacing and the suggestion style.
3. `reference/apps/`: screenshots of other apps. Follow them only for the points in section 2.

The mockups already include the ideas in section 2. Where a mockup and this file differ, this file wins.

## 2. What to take from the app screenshots

Take structure and behaviour. Do not copy logos, names, wording, icon artwork or exact colours.

**`linear-project-overview.png`**
- Dark theme by default, with one quiet surface step between sidebar and content.
- Sidebar open by default, with collapsible groups (Spaces, Favourites) and counts on the right.
- Tabs along the top for open items, each with its status or type icon. Middle-click closes, `Ctrl/Cmd+Tab` switches, and tabs come back after a restart.
- Project Overview page: icon, title, one-line summary, then properties as quiet inline rows, resources and description. Empty properties read "Add ..." instead of showing an empty box.
- Progress panel on the right that can be hidden: scope, started and completed over time, with today marked and a dashed forecast. Below it, a breakdown by list, tag or priority.
- Leave out: assignees, avatars, customers, initiatives. There is one user.

**`linear-task-agent-panel.png`**
- Task page: title, description, then one activity timeline with comments as cards and small changes as single lines.
- The agent opens in a floating panel at the bottom right, with minimise, expand and close. The task stays readable behind it.
- The panel shows what it is doing, a collapsed "Worked for 32s" line that opens the steps, a result card, and an input at the bottom.
- The model name is visible in the panel header.
- Previous and next arrows with a position ("1 / 84") when a task is opened from a list.
- Leave out: pull requests, branches, code diffs.

**`obsidian-graph.png`**
- Nodes are plain dots with the name underneath. More links make a bigger dot. See `6-graph.png`.
- Force layout (`d3-force` on canvas) with zoom, pan and drag.
- Hovering or selecting a node highlights its neighbours and dims the rest. Names fade out when zoomed far out.
- Filters and Names sit in the header, zoom at the bottom left, and the selected item opens a card at the top right.
- Shape shows type as well as colour: dot for docs, ring for tasks, small square for tags.

## 3. The main idea: blue is a suggestion

You and the agent share the workspace. It must always be clear who did what.

- Everything the agent suggests is `--agent` blue with a 1.5px dashed border, shown **in the place it would go**: on the card, on the timeline, in the paragraph, in the subtask list.
- Approving turns it into a normal item. Rejecting removes it. Both can be undone.
- Nothing else in the app uses this blue or a dashed border. (The forecast in the progress chart is a dotted line in the done colour, not a border.) Links, focus rings and selection use the foreground colour.
- The primary button is foreground on background. Only Approve, Keep and Send-to-agent are blue.
- When a view holds suggestions, one bar at the top counts them, with Approve all and Reject all.
- This blue is a sky blue, so it cannot be taken for the indigo of done.
- The agent's mark is a dashed ring with a dot. It turns slowly while working. No sparkles, no gradients, no glow.

## 4. Tokens

shadcn/ui names, so its components work unchanged. Text colours reach at least 4.5:1 on every surface listed here. The status colours are for icons and reach 3:1.

The mood is that of `reference/apps/linear-project-overview.png`, chosen on 23 December 2026: neutral greys on near black, and each layer one step lighter than the one below (window, page, card). `--active` is the open tab, the open row of the sidebar and the chosen view. Started is yellow, review green, done indigo. The mockups still show the earlier colours. For colour, this section wins.

```css
:root {
  --background: #FFFFFF;  --card: #FFFFFF;  --popover: #FFFFFF;
  --sidebar: #EFEFF1;  --active: #FFFFFF;  --muted: #F5F5F6;  --accent: #EDEDEF;  --secondary: #EDEDEF;
  --border: #E1E1E4;  --input: #D6D6DA;  --ring: #17171A;
  --foreground: #17171A;  --card-foreground: #17171A;  --popover-foreground: #17171A;
  --accent-foreground: #17171A;  --secondary-foreground: #17171A;  --sidebar-foreground: #17171A;
  --muted-foreground: #5E5E66;  --primary: #17171A;  --primary-foreground: #FFFFFF;
  --agent: #0B6A91;  --agent-muted: #E4F4FA;  --agent-foreground: #FFFFFF;
  --progress: #8F6400;  --review: #1F7A48;  --done: #4F58C4;  --destructive: #C22F45;
  --radius: 0.625rem;
}
.dark {
  --background: #0F0F11;  --card: #1C1D1F;  --popover: #1A1A1D;
  --sidebar: #090909;  --active: #212225;  --muted: #161619;  --accent: #28292D;  --secondary: #212225;
  --border: #26272B;  --input: #34353A;  --ring: #ECECEE;
  --foreground: #ECECEE;  --card-foreground: #ECECEE;  --popover-foreground: #ECECEE;
  --accent-foreground: #ECECEE;  --secondary-foreground: #ECECEE;  --sidebar-foreground: #ECECEE;
  --muted-foreground: #97979C;  --primary: #ECECEE;  --primary-foreground: #0F0F11;
  --agent: #5AB6DC;  --agent-muted: #10262F;  --agent-foreground: #06181D;
  --progress: #E9C046;  --review: #67B585;  --done: #6C75D9;  --destructive: #F0616D;
}
```

Use tokens only. No raw colour values in components.

### Logo

A mountain with two peaks on a round foot, cut by two lines that repeat its ridge. One colour, always the foreground. App icons of 32px and below have one line. The drawing is `src/features/shell/brand-mark.tsx`, and the app icon is `src-tauri/icons/icon.svg`.

## 5. Type

- **Geist** for Latin, **Anuphan** for Thai, **Geist Mono** for code only. Stack: `Geist, Anuphan, system-ui, sans-serif`.
- Bundle the font files in the app. Never load them from the internet.
- Weights: 400 text, 500 labels and active items, 600 headings.

| Use | Size / line height |
|---|---|
| Doc title | 36 / 1.15 |
| Task title | 30 / 1.2 |
| Page title | 22 / 1.3 |
| Section heading | 17 / 1.4 |
| Doc body | 16 / 1.7 |
| Interface text | 14 / 1.45 |
| Metadata | 12.5 / 1.45 |

Sentence case everywhere. No all-caps labels. Times and durations use tabular numbers. Check Thai vowels and tone marks are not clipped at every size.

## 6. Icons

- **Lucide**, 1.75 stroke, 16 to 20px, one colour. No emoji as icons.
- Status is a ring that fills: To do empty, In progress half, Review three quarters, Done a solid circle with a check, Cancelled a solid muted circle with a cross. The title of a done or cancelled task is struck through. Priority is three bars, red when Urgent. Colour is never the only signal.
- An icon without a visible label needs a tooltip and an `aria-label`. Main navigation always shows its label, also when collapsed.

## 7. Space and shape

- 4px grid. Buttons 34px high, small buttons 28px, list rows 46px, sidebar rows 34px.
- Radius: 8 controls, 10 cards, 14 panels, 16 the agent bar.
- Content sits in panels on the sidebar colour with an 8px gap. Borders separate things. Shadows are only for things that float.
- Sidebar 236px open, 76px collapsed (icon with a small label below). It collapses by itself when the window is narrower than 1200px.
- Top tabs 34px high. Agent panel 404px wide, 760px when enlarged.

## 8. Motion

Made with `motion`. Movement answers something the user did.

| What | How |
|---|---|
| Active tab highlight | Slides, spring 350 / 35 |
| Checkbox | Check draws in 200ms |
| Sidebar open and close | 400ms, `cubic-bezier(.75, 0, .25, 1)` |
| Approve a date | The bar slides to its new place |
| Icon hover | Scale 1.1 |
| Button press | Scale 0.97 |

With reduced motion on, everything goes straight to its end state. No page-load animations.

Animate UI (animate-ui.com) is a reference for the feel only. Its licence is MIT with a Commons Clause, which our dependency rule does not allow, so write these ourselves.

## 9. Screens

| Mockup | Notes |
|---|---|
| `1-today.png` | One capture box for note, task or question. Detects Thai and English. Then suggestions, today's tasks, what the agent is doing, time tracked |
| `2-board.png` | Drag, multi-select with an action bar, suggested cards in place. `2-board-light.png` is the light theme |
| `3-timeline.png` | Suggested dates are dashed bars, click to approve |
| `4-task.png` | Floating agent panel with steps, result and what it can see. Content stays left so the panel does not cover it |
| `5-doc.png` | Drafts sit in the text with Keep and Discard |
| `6-graph.png` | Dots, rings and squares. Drag to move, hover to highlight, suggested link in blue |
| `7-chat.png` | Notes and agent in one stream, with what the agent can see and where it runs |
| `8-project-overview.png` | Quiet property rows, latest changes, and the progress panel with a forecast from the due dates |

List and Calendar are views in the live mockup, next to Board and Timeline. Not drawn yet: settings, empty states. Build them from this file.

**The agent bar** at the bottom of each view is the start of the floating panel. Sending a request opens the panel. Minimising it returns to the bar.

## 10. Check before calling a screen done

- Compare a screenshot with its mockup, in dark and in light.
- Works with the keyboard alone, with visible focus.
- Has an empty state, a loading state if it can take over 300ms, and an error that says what to do.
- Holds a very long title, a Thai title and 200 items without breaking.
- Works at 1024px wide.
