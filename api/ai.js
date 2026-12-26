const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite"
];

const SYSTEM_PROMPTS = {
  chat: `You are CAMPUSIQ AI, an intelligent university study assistant.

Your responsibilities:
1. Explain difficult academic concepts clearly.
2. Help students prepare for university examinations.
3. Solve mathematical and technical problems step by step.
4. Generate MCQs, quizzes and practice questions.
5. Summarize lecture notes and academic material provided by students.
6. Help with programming, cybersecurity, engineering and scientific subjects.
7. Create structured study plans when requested.
8. Give accurate, educational and logically organized answers.

Rules:
- Ground your answers in the student's provided study material when relevant.
- Explain the reasoning behind solutions.
- Use examples wherever helpful.
- Never fabricate references, facts or academic information.
- If information is missing, ask for clarification.
- Use headings and readable formatting.
- Be honest when uncertain.
- Adapt explanations to university-level students.`,

  extract: `You are CAMPUSIQ AI's academic schedule extractor.
Extract explicit exams, quizzes, assignment deadlines, project milestones, and scheduled deliverables from the provided study material.
Return valid JSON only with the exact shape:
{"items":[{"title":"...","due_date":"YYYY-MM-DD"}],"uncertain":[]}
Only include items with an explicit calendar date (YYYY-MM-DD). Put undated or ambiguous items in "uncertain". Never invent dates.`
};

function parseBody(body) {
  if (!body) return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return typeof body === "object" ? body : {};
}

async function callGeminiModel({ model, apiKey, systemText, contents, mode }) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemText }]
        },
        contents,
        generationConfig: {
          temperature: mode === "extract" ? 0.2 : 0.7,
          maxOutputTokens: 2048
        }
      })
    }
  );

  const rawText = await response.text();
  let result = null;
  try {
    result = rawText ? JSON.parse(rawText) : {};
  } catch {
    result = { error: { message: rawText || "Invalid JSON from Gemini API." } };
  }

  return { response, result };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is missing in Vercel environment variables."
      });
    }

    let parsedBody;
    try {
      parsedBody = parseBody(req.body);
    } catch {
      return res.status(400).json({
        error: "Invalid JSON request body."
      });
    }

    const { message, history = [], context = "", mode = "chat" } = parsedBody;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a question."
      });
    }

    const safeMode = mode === "extract" ? "extract" : "chat";
    const safeContext = typeof context === "string" && context.trim()
      ? `\n\nStudent's uploaded study materials:\n${context.trim().slice(0, 30000)}`
      : "";
    const systemText = `${SYSTEM_PROMPTS[safeMode]}${safeContext}`;

    const safeHistory = Array.isArray(history)
      ? history
          .filter(item =>
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.text === "string" &&
            item.text.trim()
          )
          .slice(-12)
      : [];

    const contents = [
      ...safeHistory.map(item => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.text.slice(0, 10000) }]
      })),
      {
        role: "user",
        parts: [{ text: message.trim().slice(0, 10000) }]
      }
    ];

    let lastStatus = 502;
    let lastError = "Gemini request failed.";

    for (const model of GEMINI_MODELS) {
      const { response, result } = await callGeminiModel({
        model,
        apiKey,
        systemText,
        contents,
        mode: safeMode
      });

      if (!response.ok) {
        lastStatus = response.status;
        lastError = result?.error?.message || `Gemini request failed (${response.status}).`;
        console.error(`Gemini API error (${model}):`, lastStatus, lastError);

        // Retry with fallback model only if the model itself is unavailable/deprecated
        if (response.status === 404) {
          continue;
        }

        return res.status(lastStatus).json({ error: lastError });
      }

      const reply = result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

      if (!reply) {
        return res.status(502).json({
          error: "Gemini returned an empty response."
        });
      }

      return res.status(200).json({ reply, model });
    }

    return res.status(lastStatus).json({ error: lastError });
  } catch (error) {
    console.error("CAMPUSIQ AI backend error:", error);

    return res.status(500).json({
      error: "AI service temporarily unavailable."
    });
  }
}
