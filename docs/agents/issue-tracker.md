# GitHub Issues

Track work and publish specs in [StevenChang21/Sea-Hackathon Issues](https://github.com/StevenChang21/Sea-Hackathon/issues). Run `gh` from the repository root. Use `-R StevenChang21/Sea-Hackathon` to select the tracker explicitly when working from a fork.

- List open tickets with `gh issue list --state open`.
- Fetch a ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- Publish a spec or ticket with `gh issue create --title "<title>" --body-file <file>`.
- Link a child ticket with `gh issue edit <parent> --add-sub-issue <child>`. Record dependencies with `gh issue edit <child> --add-blocked-by <blocker>`. A ticket is ready when all its blockers are closed.
- Record the outcome with `gh issue comment <number> --body-file <file>`, then close the ticket with `gh issue close <number>`.

**PRs as a request surface: no.**
