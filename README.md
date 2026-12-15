# PeopleWing demo

A demo copy of PeopleWing, the HR app (attendance, leave, payroll, goals, reviews
and more), filled with made-up data for a small 4-person company. Everything runs
on your own computer. There is no server and no real data.

## Run it (Windows)

1. Install **Node.js** (the LTS version) from https://nodejs.org. Do this once.
2. Download this project as a ZIP (green **Code** button, then **Download ZIP**)
   and unzip it.
3. Double-click **START-DEMO.bat** in the unzipped folder.
   The first start installs the app, which takes a few minutes. After that it
   starts in seconds.
4. Your browser opens the sign-in page. Click one of the demo accounts, then
   **Sign in**.

Keep the black window open while you use the demo. Close it to stop the app.

On a Mac or Linux, open a terminal in the folder and run `npm install` once,
then `npm run dev -- --open`.

## Demo accounts

Password for every account: `demo1234`

| Person | Email | Role |
|---|---|---|
| Asha Verma | admin@peoplewing.test | Admin: every HR page |
| Nisha Kapoor | hr@peoplewing.test | HR: HR dashboard and leave requests |
| Vikram Rao | manager@peoplewing.test | Manager |
| Ravi Iyer | ravi@peoplewing.test | Employee |

## About the data

- All data is dated in the **current month**. When you open the demo in a new
  month, it builds fresh data for that month.
- Changes you make (clock-ins, leave requests, approvals) are saved in your
  browser, so they are still there next time.
- To start over, click **Reset demo data** on the sign-in page.
- Ask Wingman (AI assistant), AI Insights, Google Calendar and push
  notifications need online services, so they don't work in this demo.

## For developers

The app uses a small built-in database in `src/demo/` in place of Supabase:
`seed.ts` holds the demo data, `client.ts` answers the app's database calls, and
`schema.json` lists the tables.
