# Website builder

From a client's answers to a finished website, in eight steps: form, PDF, facts, plan, text, first version, audit rounds, launch pack. It runs on your own computer. No paid service is needed.

## 1. Put it on your laptop (once)

You need Git and Node.js. Both are already on your laptop.

1. Press the Windows key, type `PowerShell` and press Enter.
2. Paste these lines, one at a time, and press Enter after each:

```
cd $HOME
```
```
git clone https://github.com/amitchcal/accelsmith-tools.git
```
```
explorer accelsmith-tools\website-builder
```

The last line opens the folder of the app. You can close PowerShell now.

## 2. Start it

1. Double-click **start.bat**. The first time it loads its parts, which takes a few minutes.
2. Your browser opens `http://localhost:4310`. If the page is empty, wait a few seconds and load it again.
3. First start only: the black window shows a **setup code**. Type it, choose a passcode of at least 8 characters, and enter your business name and email address.

Leave the black window open while you work. To stop the app, close that window.

## 3. Look at the finished example

1. Double-click **practice.bat**. It puts an invented salon into the app, "Practice: Kumudini Lane Salon", finished up to the first version of its website.
2. In the app, open that client and go to step 6. You see the site at three widths; "Phone", "Tablet" and "Computer" show one of them larger. Press "Measure every page now": it opens every page at eight window sizes, from 360 to 1920 pixels, and names what does not fit.

## 4. The eight steps

| Step | You do | The app does |
|---|---|---|
| 1. Client | Enter the client, switch off questions that make no sense | Puts the form for the industry together |
| 2. Form and PDF | Send the form as a file, drop the PDF that comes back | Reads the answers exactly |
| 3. Read the answers | Settle what disagrees, send the open questions | Shows conflicts, hidden instructions, offers without an end |
| 4. Plan | Copy the prompt into your AI chat, paste the reply, choose a headline | Checks the reply, shows pages and look |
| 5. Text | The same for the text, then read every page | Compares every number, price and name with the answers |
| 6. First version | Look at it, send it to the client, enter the points | Builds the whole website |
| 7. Audit | Pass the files to the Audit Tool and back, approve changes | Corrects, builds again, says when to stop |
| 8. Launch | Put the pack on the client's host, do the tests WM-11 to WM-19 | Refuses the pack while anything is open, then makes it |

Step 7 works together with the [SEO audit tool](../seo-audit-tool/) in this repository. Its README, part 5, shows how to link the two once. Without it, press "Go on without an audit for now".

## 5. Try the whole path yourself with the invented salon

`practice.bat` also writes a folder `data\practice-files` with a filled-in PDF, pictures and three replies as an AI chat would give them.

1. **New client**: name `Kumudini Lane Salon` (exactly so), industry "Salon, spa and beauty". Press "The form is ready".
2. **Step 2**: drop the PDF and all pictures from `data\practice-files`.
3. **Step 3**: open `1-facts-reply.txt`, copy all of it, paste it into the reply box and press "Check reply". Choose 2018 for the conflict. At `salon-1.jpg` and `rukmini.jpg` say what the picture shows, who is in it, and that permission is there; only then does the website use them. Confirm the word list and the business details. Press "Facts are right".
4. **Step 4**: paste `2-plan-reply.txt` in the same way. Choose a headline and enter an approval.
5. **Step 5**: paste `3-content-reply.txt`. Look through the drafted texts. Press "Text is right".
6. **Step 6**: press "Build the website".
7. **Step 8**: the launch pack is refused, and the reasons are listed, each with the step where you settle it. That is right: the opening hours of the second branch, for example, are missing on purpose.

## 6. See a site on your phone

Close the app and start it with **start-wifi.bat**. Step 6 then shows an address for your phone. Phone and laptop must be in the same Wi-Fi. If Windows asks, choose "Private networks" only. Do not use this in a public Wi-Fi.

## 7. Keep your work safe

- The app itself is in this GitHub repository. It can always be loaded again.
- Your clients are **not** on GitHub, because this repository is public. They are only in the folder `data`.
- So double-click **backup.bat** at the end of a working day. It makes a zip in the folder `backups`. Copy that zip into your OneDrive.
- To go back to a backup: close the app, rename `data` to `data-old`, and unpack the zip here.

**update.bat** gets a newer version of the app. It does not touch your clients.

## 8. If something does not work

| What you see | What to do |
|---|---|
| "Node.js is not installed" | Install it from https://nodejs.org, restart the computer |
| "The app is already running" | It is open in another black window. Use that one |
| "The parts could not be loaded" | Check the internet connection and double-click start.bat again |
| You forgot the passcode | Close the app. Open PowerShell in this folder and paste: `node scripts/new-passcode.mjs`. Start again and choose a new one. Your clients stay |
| A client cannot open the form file on the phone | Ask them to open it with Chrome or on a computer, or fill in the form with them on a call (step 2) |

## 9. Good to know

- **Ways to run the prompts** (Settings): Paste uses the AI chat you already have, at no extra cost. Own words uses no AI. Automatic uses your own paid key and is off.
- **Online later:** the app can run on a server so that clients open the form by a link. It needs a host that runs Node.js and keeps files on a disk. Vercel does not keep files, so it does not fit. Set `HOST=0.0.0.0`, `PUBLIC_URL=https://...` and `SETUP_CODE=...` there.
- **What has been tested, and what has not:** [docs/tested.md](docs/tested.md). The specification is in [docs/build-prompt.md](docs/build-prompt.md).
- **Tests:** `npm.cmd install`, then `npm.cmd test`.
