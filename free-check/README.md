# Free check

A visitor answers a few questions, sees a result with three free first steps, and then your offer. This app makes such a page for any offer. You fill in the content; nothing is rebuilt or programmed.

Nine checks are ready, in two versions.

| Version | Check | Business | How it ends |
|---|---|---|---|
| Products | AI answer pack | Neo Digital Store | Your own checkout |
| Products | DPDP ready pack for coaching centres | Neo Digital Store | Your own checkout |
| Products | Qovanta websites | Qovanta | Sample website and an enquiry, no price |
| Products | Brain Training for Dogs (affiliate) | AffilyVault | Your overview page, with the commission named |
| Products | Home decoration (dropshipping, example) | Famperia | Pictures in the shop |
| Coaching and services | AccelPro coaching for professionals | AccelPro Academy | A talk, by WhatsApp or email |
| Coaching and services | AccelPro training for teams | AccelPro Academy | A first conversation |
| Coaching and services | AccelSmith business transformation | AccelSmith | The free AI audit form on its website |
| Coaching and services | General consultancy | Vividha Enterprise | A 30-minute call |

## 1. Put it on your laptop (once)

If you already have the folder `accelsmith-tools`, open it, go to `website-builder` and double-click **update.bat**. It loads this folder too.

If not, press the Windows key, type `PowerShell`, press Enter, and paste these lines one at a time:

```
cd $HOME
```
```
git clone https://github.com/amitchcal/accelsmith-tools.git
```
```
explorer accelsmith-tools\free-check
```

## 2. Start it

Double-click **start.bat**. Your browser opens `http://localhost:4330`. Leave the black window open while you work.

## 3. Get a check ready

1. Choose a check on the left. On the right you see it as a visitor does. Take it once yourself.
2. Open **Business**. Enter your WhatsApp number, digits only, with 91 in front. Fill in what is empty. These details count for all checks of that business.
3. Open **Posts and messages**. Read every sentence about you. It must be true.
4. Open **Finish**. It lists what is missing. When the list is empty, press **Make the page**.

You get one file, `index.html`. It needs no server and no other files.

## 4. Put it on your website

1. Open the file manager where the website of that business is kept.
2. Make a folder with a short name, for example `check`.
3. Upload `index.html` into it.
4. Open the address on your phone, for example `https://accelsmith.com/check/`, and take the check to the end. Send yourself the message once.

Give each partner or post its own address by adding a name: `https://accelsmith.com/check/?from=linkedin`. The name appears in the message you receive and in the counts.

## 5. Add a new offer

Press **New check**, or open one that is close and press **Copy**. There are three ways to work out a result:

- **Score from 0 to 100.** For "how good is mine?" Each answer gives points. The three weakest answers are explained.
- **One of several results.** For "which one suits me?" Answers speak for a result.
- **A number.** For hours or sizes. Answers are added up.

An answer can also end the check without an offer: **Stop here**. Use it when your offer is wrong for that person.

## 6. Answers, emails and counting

- **Answers** stay on the visitor's device. The page sends them to nobody, and nothing is stored on your website.
- **Messages** by WhatsApp or email open in the visitor's own app. They read the text and press send there. It then lies in your WhatsApp or mailbox.
- **Email list.** Only if you enter the form address of your email service under **Business** does the page show an email box. The visitor ticks a consent line first. The address, the name of the check and the result go straight to that service, not through this app. In the service, add two text fields named `CHECK` and `RESULT`, switch on the confirmation email, and test it once with your own address.
- **Counting.** Only if you enter a GoatCounter name. It counts start, finish and the last button, without cookies and names.

The consent line and the privacy note are in the page already. They are written to fit the Indian data protection rules and the usual rules abroad. They are not legal advice.

## 7. Keep your work safe

Your changes are only in the folder `data`. It is not on GitHub, because this repository is public. Double-click **backup.bat** at the end of a working day, and copy the new folder from `backups` into your OneDrive. **update.bat** gets a newer version and does not touch `data`.

"Remove" deletes nothing. The file moves to `data/removed`.

## 8. If something does not work

| What you see | What to do |
|---|---|
| "The app is already running" | Open http://localhost:4330, or close the other black window |
| "Make the page" is grey | Read the list above it. Each line says what is missing |
| The WhatsApp button does not show | Enter the number under Business, then make the page again and upload it again |
| A change is not on your website | Make the page again and upload the new file |

What was tested is in [docs/tested.md](docs/tested.md). The typeface is Figtree, under the licence in `assets/fonts/figtree.txt`.
