# AccelSmith tools

One place for the tools that make the work faster. Each tool has its own folder, its own README and its own list of parts, so it can be moved to a separate repository later.

| Folder | What it does | State |
|---|---|---|
| [website-builder](website-builder/) | A client fills in a form for their industry and sends back a PDF. The tool turns that PDF into a prompt, a checked text, a finished website, audit rounds and a launch pack. | Version 1 |
| seo-audit-tool | Reads a website and reports what to correct for search engines and AI assistants. Works together with the website builder. | Planned, not started |

## Rules for this repository

- One folder for each tool. Nothing in one folder depends on another.
- No client data, passwords or keys. Each tool keeps those in its own `data` folder, which Git leaves out.
- Samples use invented businesses only.
