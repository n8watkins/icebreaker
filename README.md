# icebreaker

Practise talking to women out loud, with five anime-style characters who each have their own accent, age, history and goals. Get honest feedback after every talk.

It runs on your own Windows PC, in Chrome, with nothing to pay per talk.

**Status: step 2 of 6.** There is a test kit, not the finished app. It shows whether a PC is fast enough and which of two AIs feels more real. The woman on screen is a stand-in.

- [PLAN.md](PLAN.md): what it does, who the women are, how it works and the build steps
- [docs/SOURCES.md](docs/SOURCES.md): the research behind it and the open-source projects it will reuse

## Running the test

You need Windows 11, Chrome, a graphics card with 16 GB (AMD: driver 26.9.2 or newer), about 15 GB of free disk space, and a `voices` folder. The voices are private, so they aren't in this repo.

1. Unpack the zip, and put the `voices` folder next to `Start Icebreaker.bat`.
2. Double-click `Start Icebreaker.bat`. A black window opens, then the app.
3. Click **Start the download**. It fetches about 13 GB, once, and checks every file.
4. Do tests 1 and 2, then talk to her.
5. Close the app window. The black window tells you whether everything is gone and your memory is back.

Downloads and results sit in `%LOCALAPPDATA%\Icebreaker`. To remove everything, delete that folder and this one.

## Working on it

`app/server` is the local server, `app/web` the page, `app/page` the built page, `app/start.ps1` the Windows starter. In `app`, run `npm ci`, `npm test` and `npm run build`. Every push is started, clicked through and closed on a real Windows machine by GitHub, with a tiny AI and a stock voice.

Nothing you say is saved. Practice talks, recordings and keys stay on your PC. They are never stored in this repo.
