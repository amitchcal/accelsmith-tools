# What was tested, and what was not

State: 30 December 2026. All tests use invented salons. No real website was read.

## Tested by automatic checks (69, on Node 22 and on Node 26.15.1, on Linux)

| File | What it proves |
|---|---|
| `test/1-reading` | Private, local and cloud addresses are refused, also after a redirect and when a name changes its address; robots.txt, sitemaps, page limit, one page a second, safe unpacking of a zip |
| `test/2-checks` | The practice site gives exactly the 14 expected findings; both score formulas; each group of rules on small pages; very long hostile text |
| `test/3-loop` | A quote that is not on the page is refused; way "rules" ends with 12 open checks; faults 1 to 8 count as corrected and the new one as worse; all rows of the stop rule; the format of the files |
| `test/4-path` | All ten steps through the running app, forms filled in as they stand on the page; report address without a passcode, and switched off again; both PDFs have linked contents; delete removes everything |
| `test/5-link` | The four link addresses, wrong key, 409 while waiting, the same request twice, and that only the builder's preview folder is opened on this computer |
| `test/6-live-and-paid` | A live site inside an invented internet, crawlers turned away, speed figures, the paid way against stand-ins for Anthropic and Google, monthly limit, restart in the middle |
| `test/7-with-the-builder` | This app and the real website builder, both running: linked, audit, a change approved in the builder, a new build, second audit, corrected; then by file, a point became worse, and the builder went back |
| `test/8-look-and-scripts` | Contrast in all three looks, the small script of the pages |
| `test/9-from-outside` | A site without access, from the address to the report: only public pages under the app's own name, no password anywhere, nothing blocks, what needs the owner stays out of the scores; with the owner's consent and for one's own site the full check runs |

Every screen and both PDFs were also looked at as pictures, in the width of a phone and of a computer.

## Not tested

- On a Windows laptop. The .bat files are the same as those of the website builder, which runs on yours, with other names and numbers.
- In a real browser and on a real phone. The pictures came from a page printer that does not run scripts.
- On a real website in the real internet. The computer on which the app was built cannot open websites. Begin with a site of your own.
- With a real AI chat. The replies were written for the test.
- With a real paid key, and with a real PageSpeed Insights key.
- On a server with a public address.

## Where the app differs from the specification

- It is built with plain Node.js and SQLite instead of Next.js and Postgres, so that it runs on one laptop without any account.
- The specification says that no private address is ever opened and only the ports 80 and 443. There is one exception, because both apps run on the same laptop: the preview folder of the website builder at the address in Settings, and nothing else there. Empty the box in Settings to switch it off. It is always off when the app runs on a server.
- In the reports, "Tests by hand" and "What AI assistants say" appear only when something was entered.
- On a site without access, the check "Server or CDN blocks AI crawler user agents" is off, because it uses the names of other companies' crawlers. It can be switched on with the owner's consent. A robots.txt that keeps AI crawlers out is reported as a question to the owner, not as a fault.
- The specification leaves a point marked "Not a fault" in the report. Here it stays in the app with its reason, and counts nowhere: not in the report, the brief, the scores, the comparison or the file for the builder. "Accepted" in the report holds only real points that were left on purpose.
- In the report for the client, each point has a title in plain words. The title of the specification stands below it, for the person who looks after the site.
- The model names and prices for the paid way are not filled in. You copy them from the provider's page.
