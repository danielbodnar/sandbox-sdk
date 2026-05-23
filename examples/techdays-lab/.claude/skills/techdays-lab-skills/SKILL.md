---
name: techdays-lab-skills
description: Use this when working inside a TechDays lab sandbox. The lab teaches AI coding agents through six lesson branches. This skill describes the lesson structure, the checkpoint pattern, and the hands-on tasks. Trigger on "lesson", "what's next", "lab", "checkpoint", "branch", or any participant question about the lab itself.
---

# techdays-lab participant skill

You're inside a sandbox provisioned by the TechDays lab. The lab is structured as six lessons, each on its own git branch.

# Lesson branches

- `lesson/foundation` (write `AGENTS.md` and a `/review` slash command)
- `lesson/skills-and-mcp` (install a skill from skills.sh; add an MCP server)
- `lesson/your-skill` (author and publish a team skill)
- `lesson/guardrails` (add permissions and hooks)
- `lesson/automation` (reuse `/review` in a GitHub Actions workflow)

Each branch has a HANDOFF.md describing the checkpoint state.

# Useful commands

- `just lesson <name>` (checkout a lesson branch)
- `just verify` (run the lesson's verification check)
- `just review` (invoke the agent's `/review` command on staged changes)
- `npx skills find <query>` (search for skills)
- `npx skills add <owner/repo>` (install a skill)

# When a participant asks "what's next"

Look at the current git branch, find the corresponding lesson, and surface the next hands-on task from the lesson's HANDOFF.md.

# When a participant asks for help with a lesson

Read the lesson's HANDOFF.md first. Don't speculate.
