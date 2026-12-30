# SEO audit tool

Reads a website, shows each fault with its proof, says what to do, and checks again after the corrections. It looks at three things: search engines (SEO), direct answers (AEO) and AI assistants (GEO). It runs on your own computer. No paid service is needed.

## 1. Put it on your laptop (once)

You need Git and Node.js. Both are already on your laptop. If you already have the website builder, the folder `accelsmith-tools` is there too, and this tool comes with the next update.

1. Press the Windows key, type `PowerShell` and press Enter.
2. Paste these lines, one at a time, and press Enter after each:

```
cd $HOME\accelsmith-tools
```
```
git pull
```
```
explorer seo-audit-tool
```

The last line opens the folder of the app. You can close PowerShell now.

If the first line says that the folder does not exist, paste `cd $HOME` and then `git clone https://github.com/amitchcal/accelsmith-tools.git`, and begin again.

## 2. Start it

1. Double-click **start.bat**. The first time it loads its parts, which takes a few minutes.
2. Your browser opens `http://localhost:4320`. If the page is empty, wait a few seconds and load it again.
3. First start only: the black window shows a **setup code**. Type it, choose a passcode of at least 8 characters, and enter your business name and email address.

Leave the black window open while you work. To stop the app, close that window. The website builder can run at the same time in its own window.

## 3. Look at the finished example, then try it yourself

1. Double-click **practice.bat**. It puts an invented salon into the app, "Practice: Palash Lane Salon", checked twice: with faults, and after the corrections. Open it and go through the ten steps.
2. It also writes a folder `data\practice-files`. To walk the path yourself, press **Import a request** and choose `audit-request.json` and `1-site-with-faults.zip` together.
3. In step 4, open `reply-for-step-4.txt`, copy all of it, paste it into the reply box and press "Check reply". It stands for the answer of your AI chat.

## 4. The ten steps

| Step | You do | The app does |
|---|---|---|
| 1. The site | Say whether you have access to the site, enter the address, or add a zip of a site that is not online | Refuses private addresses |
| 2. Reading the pages | Wait. You may close the page | Reads at most one page a second and keeps to robots.txt |
| 3. Automatic checks | Look | Runs 59 checks with fixed rules |
| 4. Checks that need reading | Copy the prompt into your AI chat, paste the reply | Compares every quote with the page |
| 5. Results | Look at the first five faults yourself | Three scores, all findings, sorted by who acts |
| 6. Hand over | Send the brief, or let the builder fetch the result | Makes the file, the PDF and the prompt |
| 7. Check again | Press "Check again" after the corrections are online | Compares, and says when to stop |
| 8. Tests by hand | Phone, speed, lock sign, Google | Fills in the address, keeps your results |
| 9. AI assistants | Ask ten questions in at least two assistants | Counts how often the business was named |
| 10. Report | Send the PDF | Writes the report for the client with your name and logo |

## 5. Check a site you have no access to

This is the normal choice in step 1: **I have no access to this site**. It is meant for sites of people you know, of prospects, and of anybody else.

- **You need nothing secret.** No password, no DNS, no hosting panel, no Search Console, no analytics. Never ask for them, and do not take them if somebody offers.
- **The app reads public pages only**, one a second, keeps to robots.txt, changes nothing and sends no form.
- **It does not guess.** What only the owner can settle is shown in step 5 under "Not checked from outside". It does not count in the scores, and the report asks the owner.
- **Names of AI crawlers are not used** on a site that is not yours. One check needs that: whether the web host turns AI tools away. Tick the box in step 1 only when the owner has agreed.
- **All ten steps work.** Step 7, "Check again", is only for later, when the owner says that corrections are online. In step 8, each test says which part needs no access.
- **The report** begins with what it is and how to use it, lists what only the owner can do or confirm, and says what a check from outside cannot show.

Tell the owner before you do more than one check.

For your own site, or a client's site that you look after, choose **I run this site or have access**.

## 6. Link it to the website builder (once)

Both apps must be running.

1. Here, open **Settings** and press **Create key**. Copy the key. It is shown only once.
2. In the website builder, open **Settings**, "Link to the Audit Tool". Enter the address `http://localhost:4320`, paste the key and press **Save**.
3. Press **Test the link**. It should say that the link works.

From then on, step 7 of the builder starts the audit, and this app reads the builder's preview by itself. The builder waits while you do step 4 here. When the reply is accepted here, press "Check again" in the builder. The scores and findings appear there, and it corrects what it can.

Without the link the same works by file: the builder's step 7 gives you the files, and "Import a request" takes them here.

## 7. Keep your work safe

- The app itself is in this GitHub repository. It can always be loaded again.
- Your sites and results are **not** on GitHub, because this repository is public. They are only in the folder `data`.
- So double-click **backup.bat** at the end of a working day. It makes a zip in the folder `backups`. Copy that zip into your OneDrive.
- To go back to a backup: close the app, rename `data` to `data-old`, and unpack the zip here.

**update.bat** gets the newest version of all tools in this repository. It does not touch your sites and results.

## 8. If something does not work

| What you see | What to do |
|---|---|
| "Node.js is not installed" | Install it from https://nodejs.org, restart the computer |
| "The app is already running" | It is open in another black window. Use that one |
| "The parts could not be loaded" | Check the internet connection and double-click start.bat again |
| You forgot the passcode | Close the app. Open PowerShell in this folder and paste: `node scripts/new-passcode.mjs`. Start again and choose a new one. Your sites stay |
| "The site turned us away" | Open the site in your own browser. If it opens there, its firewall blocks the app. Step 2 says what to do |
| The builder says that the live domain is missing | Enter the domain of the website in the builder first (step 3 there) |

## 9. Good to know

- **Ways to do the 12 reading checks:** Paste uses the AI chat you already have, at no extra cost. Automatic uses your own paid key, shows the price before each run, keeps a monthly limit, and is off. You can also judge by hand, or leave them out.
- **"Not a fault" and "Accept as it is"** (step 5) are two different things. "Not a fault" means that the app is wrong: the point stays here with your reason and counts nowhere. "Accept as it is" means that the point is real but stays: the report shows it with your reason.
- **The scores** measure technical signals. They do not promise rankings, visits or mentions.
- **Sending a report:** the app runs on your laptop, so send the PDF. A secret address works only when the app runs on a server.
- **What has been tested, and what has not:** [docs/tested.md](docs/tested.md). The specification is in [docs/build-prompt.md](docs/build-prompt.md).
- **Tests:** `npm.cmd install`, then `npm.cmd test`.
