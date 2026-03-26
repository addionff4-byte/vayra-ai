import { Groq } from "groq-sdk";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// Only initialize Redis if keys exist, otherwise defaults to no-limit for testing
const redis = (process.env.UPSTASH_REDIS_REST_URL) ? Redis.fromEnv() : null;
const ratelimit = redis ? new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "60 s"),
}) : null;

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ reply: "Method not allowed" });

  // Rate Limiting Logic
  if (ratelimit) {
    const ip = req.headers["x-forwarded-for"] || "global";
    const { success } = await ratelimit.limit(ip);
    if (!success) return res.status(429).json({ reply: "Whoa there! You've reached the 20 requests per minute limit. Slow down!" });
  }

  try {
    const completion = await groq.chat.completions.create({
      messages: [{ role: "user", content: req.body.prompt }],
      model: "llama-3.3-70b-versatile",
    });

    res.status(200).json({ reply: completion.choices[0].message.content });
  } catch (error) {
    res.status(500).json({ reply: "I'm having trouble thinking right now. Check your API keys!" });
  }
}
