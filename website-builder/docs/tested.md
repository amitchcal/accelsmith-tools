# What was tested, and what was not

State: 30 December 2026. All tests use the invented salon of the question bank.

## Tested by automatic checks (71, on Node 22.24 and on Node 26.15.1, on Linux)

| File | What it proves |
|---|---|
| `test/1-pdf` | PDF for all six industries, checksum, ₹ and বাংলা unchanged, a re-printed PDF is read as text only, damaged and locked files are refused |
| `test/2-form` | The client form in a simulated browser, and the one-file form without internet: its PDF is read back exactly |
| `test/3-facts-and-text` | PT-01 to PT-05, PT-08, PT-10, PT-11: conflicts, hidden instruction, missing hours, unknown question, offer without end, all checks on the text |
| `test/4-website` | PT-06, PT-07, PT-09, PT-10, PT-12 on the pages, every look, the preview zip, and the enquiry form with real PHP and a stand-in mail server |
| `test/5-audit-and-launch` | All eight rows of the stop rule, comparison, one round, undo, the direct link against a stand-in, PT-03 |
| `test/6-whole-path` | The whole path through the running app, from the setup code to delete: forms are filled in as they stand on the page |
| `test/7-ways-and-link` | Own words, Paste and Automatic (Anthropic and Google, each against a stand-in), monthly limit, straight through, public address, page scripts |

Together with the real SEO audit tool: `../seo-audit-tool/test/7-with-the-builder` runs both apps, by link and by file, with one round of corrections and one step back.

Three faults were put into the app on purpose (no passcode, facts not checked, launch pack not refused). The checks found all three.

Also done: a fresh download from GitHub was installed and started. The parts for Windows were loaded and are complete. Every screen and the practice site were looked at as pictures.

## Tested on a Windows laptop, in Chrome

- `start.bat`, the first start, `practice.bat` and step 6 work (30 December 2026).
- The 8 pages of the practice site were measured there at 360 to 1920 pixels: none has a sideways scrollbar.
- Two faults were found there and corrected afterwards: the three previews in step 6 were wider than the page, and the first screen of the website was taller than the window. The corrected version was laid out with a page printer: 32 combinations of first screen and typeface at 6 window sizes, and 16 screens of the app at 8 widths. It has not been seen in Chrome yet.

## Not tested

- On Windows: `start-wifi.bat`, `backup.bat` and steps 1 to 5, 7 and 8 in full.
- In Edge, Safari and Firefox, and on a real phone. Use "Measure every page now" in step 6, and WM-07.
- With a real AI chat. The three replies of the practice client were written for the test.
- With a real, paid AI key.
- On a real host: `.htaccess`, email through a real mail server, listing in search engines. That is what WM-13 to WM-17 are for.
- Speed (Lighthouse). The app says "not measured".

## Where the app differs from the specification

- It is built with plain Node.js and SQLite instead of Next.js and Postgres, so that it runs on one laptop without any account.
- It does not keep a picture of each page, because no browser is installed with it. The measuring runs in your own browser.
- The practice client is called "Practice: Kumudini Lane Salon", so that you can go through the steps yourself under the real name.
