export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "GEMINI_API_KEY is not configured in Vercel."
    });
  }

  try {
    const {
      prompt = "",
      material = "",
      documents = [],
      tasks = [],
      mode = "chat"
    } = req.body || {};

    const documentText = Array.isArray(documents)
      ? documents.map((d) => {
          if (typeof d === "string") return d;
          return `${d.name || "Document"}:\n${d.content || d.text || ""}`;
        }).join("\n\n")
      : "";

    const taskText = Array.isArray(tasks)
      ? tasks.map((t) => JSON.stringify(t)).join("\n")
      : "";

    let instruction = `
You are CAMPUSIQ, an expert university study assistant.
Use the student's supplied course material and tasks.
Never invent examination dates, deadlines, timetable entries or facts.
If information is missing, clearly say it is unavailable.
Explain concepts clearly and help students learn.
`;

    if (mode === "quiz") {
      instruction += `
Create exactly five multiple-choice questions from the supplied material.
Give four options per question and identify the correct answer.
`;
    }

    if (mode === "extract") {
      instruction += `
Extract academic events and deadlines from the supplied documents.
Return valid JSON only. Do not invent dates.
Use this structure:
{"events":[{"title":"Event title","date":"YYYY-MM-DD","description":"Details"}]}
Only include events with clear, explicit dates.
`;
    }

    const fullPrompt = `
${instruction}

STUDENT MATERIAL:
${material}

UPLOADED DOCUMENTS:
${documentText}

STUDENT TASKS:
${taskText}

STUDENT REQUEST:
${prompt}
`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 22000);

    let response;

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: fullPrompt }]
              }
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1200,
              ...(mode === "extract"
                ? { responseMimeType: "application/json" }
                : {})
            }
          }),
          signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const raw = await response.text();

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return res.status(502).json({
        error: "Gemini returned an invalid response."
      });
    }

    if (!response.ok) {
      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "Gemini API request failed."
      });
    }

    const answer = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("");

    if (!answer) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

    return res.status(200).json({
      text: answer
    });

  } catch (error) {
    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "Gemini took too long to respond. Please try again."
      });
    }

    console.error("CAMPUSIQ AI error:", error);

    return res.status(500).json({
      error: "AI service failed. Please try again."
    });
  }
}