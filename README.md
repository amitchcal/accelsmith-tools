# AccelSmith tools

One place for the tools that make the work faster. Each tool has its own folder, its own README and its own list of parts, so it can be moved to a separate repository later.

| Folder | What it does | State |
|---|---|---|
| [website-builder](website-builder/) | A client fills in a form for their industry and sends back a PDF. The tool turns that PDF into a prompt, a checked text, a finished website, audit rounds and a launch pack. | Version 1 |
| [seo-audit-tool](seo-audit-tool/) | Reads a website, shows each fault with its proof for search engines and AI assistants, checks again after the corrections, and writes a report. Works together with the website builder. | Version 1 |
| [free-check](free-check/) | Makes free check pages that lead to an offer: a few questions, a result with first steps, then the next step. Nine are ready, for products and for coaching and services. | Version 1 |

## Rules for this repository

- One folder for each tool. Nothing in one folder depends on another.
- No client data, passwords or keys. Each tool keeps those in its own `data` folder, which Git leaves out.
- Samples use invented businesses only.
