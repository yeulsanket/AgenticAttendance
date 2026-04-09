require("dotenv").config();

const { ChatGroq } = require("@langchain/groq");
const { PromptTemplate } = require("@langchain/core/prompts");
const { Pinecone } = require("@pinecone-database/pinecone");
const Student = require("../models/Student");
const { LOCATIONS } = require("../config/locations");

// 🔐 Setup Pinecone (ENV based)
const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

const INDEX_NAME = process.env.PINECONE_INDEX_NAME || "campus-memory";

// 🧠 Fallback embedding (lightweight)
function generateFallbackVector(text) {
  const vec = new Array(384).fill(0);
  for (let i = 0; i < text.length; i++) {
    vec[i % 384] += text.charCodeAt(i) / 255.0;
  }
  const mag = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return vec.map((x) => x / mag);
}

// 🛠️ Ensure Pinecone Index Exists
async function ensurePineconeIndex() {
  try {
    const list = await pc.listIndexes();
    const exists = list.indexes?.some((idx) => idx.name === INDEX_NAME);

    if (!exists) {
      console.log(`🛠️ Creating Pinecone Index '${INDEX_NAME}'...`);
      await pc.createIndex({
        name: INDEX_NAME,
        dimension: 384,
        metric: "cosine",
        spec: {
          serverless: {
            cloud: "aws",
            region: process.env.PINECONE_REGION || "us-east-1",
          },
        },
      });
      console.log("✅ Pinecone Index Created");
    } else {
      console.log(`✅ Pinecone Index '${INDEX_NAME}' exists`);
    }
  } catch (err) {
    console.log("⚠️ Pinecone Setup Error:", err.message);
  }
}

// Initialize index (non-blocking)
ensurePineconeIndex();

// 🤖 Setup Groq LLM
const grokModel = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  temperature: 0.7,
});

// 🎯 MAIN FUNCTION
async function askCampusIntelligence(question, currentAlerts = []) {
  try {
    // 🔍 1. Retrieve past memory from Pinecone
    let pastMemories = "";

    try {
      const idx = pc.index(INDEX_NAME);
      const queryVec = generateFallbackVector(question);

      const queryResponse = await idx.query({
        vector: queryVec,
        topK: 10,
        includeMetadata: true,
      });

      if (queryResponse.matches?.length > 0) {
        pastMemories = queryResponse.matches
          .map((m) => m.metadata?.text)
          .filter(Boolean)
          .join("\n---\n");
      }
    } catch (err) {
      console.log("⚠️ Pinecone Retrieval Skipped:", err.message);
    }

    // 📊 2. Live campus data
    const distribution = await Student.aggregate([
      { $match: { currentLocationId: { $ne: null } } },
      { $group: { _id: "$currentLocationId", count: { $sum: 1 } } },
    ]);

    const campusState = distribution
      .map((d) => {
        const loc = LOCATIONS.find((l) => l.id === d._id);
        if (!loc) return null;
        return `${loc.name} (${loc.type}): ${d.count}/${loc.capacity} students`;
      })
      .filter(Boolean)
      .join("\n");

    const alertState =
      currentAlerts.length > 0
        ? currentAlerts
            .map(
              (a) =>
                `[${a.severity.toUpperCase()}] ${a.type} at ${a.location}: ${a.message}`
            )
            .join("\n")
        : "No active alerts.";

    // 🧠 3. Prompt Engineering
    const promptTemplate = PromptTemplate.fromTemplate(`
You are "CampusAI", an advanced predictive intelligence system.

📊 LIVE CAMPUS STATUS:
{campusState}

🚨 ACTIVE ALERTS:
{alertState}

🧠 PAST MEMORIES:
{pastMemories}

❓ USER QUERY:
{question}

🎯 Respond:
- Concise
- Analytical
- Use past memory if relevant
`);

    const formattedPrompt = await promptTemplate.invoke({
      campusState: campusState || "No data available",
      alertState,
      pastMemories: pastMemories || "No previous memory",
      question,
    });

    // 🤖 4. LLM Response
    const response = await grokModel.invoke(formattedPrompt);
    const textAnswer = response.content;

    // 💾 5. Store memory in Pinecone
    try {
      const idx = pc.index(INDEX_NAME);
      const docId = `mem_${Date.now()}`;

      const memoryText = `Q: ${question}\nA: ${textAnswer}`;

      await idx.upsert([
        {
          id: docId,
          values: generateFallbackVector(memoryText),
          metadata: {
            text: memoryText,
            timestamp: new Date().toISOString(),
          },
        },
      ]);

      console.log("✅ Memory stored in Pinecone");
    } catch (err) {
      console.log("⚠️ Pinecone Save Error:", err.message);
    }

    return textAnswer;
  } catch (error) {
    console.error("❌ AI Error:", error.message);
    return "CampusAI Error: " + error.message;
  }
}

module.exports = { askCampusIntelligence };