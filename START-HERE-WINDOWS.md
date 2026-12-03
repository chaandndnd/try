# gudfood. — start here (Windows)

How to run gudfood. on a Windows laptop. You do the setup once, in about 10 minutes, and need the internet only during setup.

Do it a few days before you present, not on the day, so there is time to fix anything that comes up.

---

## 1. Install Node.js (once)

1. Go to <https://nodejs.org>.
2. Download the **LTS** version (the button on the left).
3. Run the installer and click **Next** through every screen, keeping the default options.
4. **Restart the laptop** when it finishes.

To check that it worked, open **Windows PowerShell** from the Start menu, type `node --version` and press `Enter`. It should print a version number such as `v22.11.0`.

## 2. Unzip the project

1. Right-click **gudfood.zip** and choose **Extract All…**, then **Extract**.
2. Open the extracted **gudfood** folder: the one that contains `README.md`, `DEMO.md` and this file.

Always work in this extracted folder, never inside the zip.

## 3. Open a terminal in the folder

Inside the **gudfood** folder, right-click an empty space and choose **Open in Terminal**.

If that option is missing (older Windows): hold `Shift`, right-click an empty space, and choose **Open PowerShell window here**.

A window opens. Its last line ends with `\gudfood>`.

## 4. Set up the app (once)

Type each command, press `Enter`, and wait for it to finish before typing the next.

```powershell
npm install
```

This downloads what the app needs and takes 2 to 5 minutes. Some yellow `warn` lines are normal.

```powershell
npm run setup
```

This creates the database, the recipes and the demo account. It ends with **"gudfood. is ready."**

## 5. Start the app

```powershell
npm run dev
```

Wait for a line containing **"Ready"**. Then open **Chrome** or **Edge** and go to:

<http://localhost:3000>

**Keep the terminal window open** while you use the app. Closing it stops the app.

## 6. Log in

| | |
| --- | --- |
| Email | `demo@gudfood.app` |
| Password | `gudfood-demo` |

Or click **Get started** to register a new account.

To present, follow **DEMO.md** in the same folder.

---

## Every time after the first

1. Open the **gudfood** folder.
2. Right-click an empty space, then **Open in Terminal**.
3. Type `npm run dev`.
4. Open <http://localhost:3000>.

You do not need `npm install` or `npm run setup` again.

## Stop the app

Click the terminal window and press `Ctrl+C`. If it asks "Terminate batch job (Y/N)?", type `Y` and press `Enter`.

## Fresh start before a presentation

This resets the demo data so that it is dated from today. Stop the app first (`Ctrl+C`), then:

```powershell
npm run db:reset
npm run dev
```

It deletes every account registered on this laptop and rebuilds the demo account.

---

## If something goes wrong

| What you see | What to do |
| --- | --- |
| **"running scripts is disabled on this system"** | Type `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, press `Enter`, type `Y`, press `Enter`. Then run the command again |
| **`node` or `npm` "is not recognized"** | Node.js is not installed, or the terminal was opened before installing it. Install Node.js (step 1), restart the laptop, and open a new terminal |
| **"Packages are not installed yet"** | Run `npm install` |
| **"Setup stopped: the database does not exist yet"**, or a page says a table is missing | Run `npm run setup` |
| **A message that port 3000 is already in use** | The app is already running in another terminal window. Use that one, or close it and try again |
| **The browser says "This site can't be reached"** | The app is not running. Run `npm run dev` and keep the window open |
| **"Too many attempts"** when logging in | Wait one minute and try again |
| **`npm install` stops with errors** | Check the internet connection and run `npm install` again |
| **Windows Firewall asks about Node.js** | Click **Allow** or **Cancel**. The app works either way on this laptop |
| **Anything else** | Take a screenshot of the whole terminal window and send it to the person who gave you this project |

---

## Good to know

- Everything stays on this laptop. Nothing is uploaded anywhere.
- The demo account's name and password cannot be changed, so the sign-in above always works.
- The freshness labels (Fresh, Use Soon, Urgent, Expired) follow the date typed in. They are not a food safety guarantee.
- `README.md` explains how every feature works, including the score and savings formulas.
