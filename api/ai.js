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

    const { message, history = [] } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a question."
      });
    }

    const safeHistory = Array.isArray(history)
      ? history
          .filter(item =>
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.text === "string"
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

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{
              text: `
You are CAMPUSIQ AI, an intelligent university study assistant.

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
- Explain the reasoning behind solutions.
- Use examples wherever helpful.
- Never fabricate references, facts or academic information.
- If information is missing, ask for clarification.
- Use headings and readable formatting.
- Be honest when uncertain.
- Adapt explanations to university-level students.
`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", result);

      return res.status(response.status).json({
        error: result.error?.message || "Gemini request failed."
      });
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

    return res.status(200).json({
      reply
    });

  } catch (error) {
    console.error("CAMPUSIQ AI backend error:", error);

    return res.status(500).json({
      error: "AI service temporarily unavailable."
    });
  }
}