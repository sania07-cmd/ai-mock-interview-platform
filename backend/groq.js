const fetch = global.fetch || (() => {
  try {
    // lazily require node-fetch if global fetch isn't available
    // node 18+ has global fetch; for older environments user can install node-fetch
    return require('node-fetch');
  } catch (e) {
    return null;
  }
})();

// Model fallback chain for Groq
const GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
  "mixtral-8x7b-32768",  // Deprecated, kept for reference
];

async function callGroq(prompt, temperature = 0.7) {
  try {
    if (!process.env.GROQ_API_KEY) {
      console.warn('GROQ_API_KEY is not set');
      return null;
    }

    if (!fetch) {
      console.error('No fetch available. Install node-fetch for older Node versions.');
      return null;
    }

    // Try each model in fallback chain
    for (const model of GROQ_MODELS) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: model,
            messages: [{ role: "user", content: prompt }],
            temperature: temperature,
          }),
        });

        if (!res.ok) {
          const text = await res.text().catch(() => '');
          console.error(`Groq model ${model} failed (${res.status}):`, text.substring(0, 200));
          continue; // Try next model
        }

        const data = await res.json().catch(() => null);
        const content = data?.choices?.[0]?.message?.content;
        if (content) {
          console.log(`Groq: Using model ${model}`);
          return content;
        }
      } catch (err) {
        console.error(`Groq model ${model} error:`, err.message);
      }
    }

    console.error('All Groq models failed');
    return null;
  } catch (err) {
    console.error('Groq error:', err);
    return null;
  }
}

function safeJSONParse(text) {
  try {
    if (typeof text !== 'string') return null;
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    
    // Ensure strengths and weaknesses are always arrays
    if (parsed.strengths && !Array.isArray(parsed.strengths)) {
      parsed.strengths = [parsed.strengths];
    }
    if (parsed.weaknesses && !Array.isArray(parsed.weaknesses)) {
      parsed.weaknesses = [parsed.weaknesses];
    }
    if (parsed.improvements && !Array.isArray(parsed.improvements)) {
      parsed.improvements = [parsed.improvements];
    }
    
    return parsed;
  } catch (err) {
    return null;
  }
}

module.exports = { callGroq, safeJSONParse };
