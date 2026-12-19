# CAMPUSIQ 2.0 — Your AI University Brain

CAMPUSIQ is a semester-aware AI copilot for university students. Upload timetable, date sheets, assignment briefs, quiz announcements, course outlines, lecture notes and personal study material. Ask natural-language questions across the uploaded knowledge base, create study plans, generate practice quizzes and get help drafting/reviewing assignments.

## Features
- Multi-file semester knowledge vault: PDF, TXT, Markdown, DOCX, XLSX, XLS and CSV.
- Browser-side text extraction for uploaded documents; PDF extraction supports up to 60 pages per file.
- AI copilot grounded in uploaded document text and saved planner tasks.
- Natural-language questions about classes, upcoming exams, deadlines, assignments and quizzes.
- Assignment Studio workflows: extract requirements, draft, critique against rubric, quiz preparation and weekly planning.
- AI-generated practice quiz from uploaded material.
- Planner, task tracking and Pomodoro focus timer.
- Responsive React/Vite interface.

## Run locally
1. Install Node.js 20 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
4. Run `npm run dev`.

The AI endpoint is a Vercel serverless function at `/api/ai`. For local AI testing, use Vercel CLI (`npx vercel dev`) after configuring the environment variable.

## Deploy to Vercel
1. Push this folder to a GitHub repository.
2. Import the repository in Vercel.
3. Add `GEMINI_API_KEY` under Project Settings → Environment Variables.
4. Deploy. Vercel detects Vite and the `/api/ai` serverless function.

Get a Gemini API key from https://aistudio.google.com/app/apikey.

## Important data and privacy notes
- Uploaded text, documents, tasks and chat history are currently stored in browser localStorage; files are not uploaded to a persistent server database.
- The extracted document text is sent to the configured Gemini API when the student asks the copilot a question. Do not upload sensitive personal or confidential institutional records.
- Browser storage is device/browser-specific. Clearing site data removes the local workspace. This version does not yet include login, cloud sync, push notifications or automatic background reminders.
- The assistant must not be treated as the authoritative source for exam dates or submission requirements; verify critical information against official university notices.
- Assignment support is intended to help understand, plan, draft and review work. The student remains responsible for checking accuracy, citations and course academic-integrity rules.

## Supported extraction limitations
- PDF extraction reads embedded text. Image-only/scanned PDFs need OCR before the contents can be searched reliably.
- DOCX, spreadsheet and CSV extraction runs in the browser using the included parsing libraries.
- PowerPoint files, images and handwriting are not currently parsed. Convert slides to PDF or paste their text before asking questions.
- The semester sync only adds items with a clear date in `YYYY-MM-DD` form. Check extracted items against the original official notice before relying on them.
