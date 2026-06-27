import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

// Middleware for body parsing
app.use(express.json());

// Initialize Gemini SDK lazily if key exists
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined. Please set it in Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/tutor", async (req, res) => {
  try {
    const { message, history, context } = req.body;
    
    const ai = getAiClient();
    
    // Construct rich system instructions to ensure perfect mathematical tutoring in Portuguese
    const systemInstruction = `Você é um Tutor de Cálculo Diferencial e Integral especialista nos temas de Integral de Riemann, Teoremas de Integrabilidade e Séries Numéricas.
Seu objetivo é guiar o aluno de forma didática, clara e rigorosa, mas sem intimidação matemática.

Instruções fundamentais:
1. Responda em português brasileiro.
2. Utilize formatação matemática LaTeX para todas as expressões, variáveis e equações. 
   - SEMPRE use os delimitadores para fórmulas em bloco: \\[ e \\]
   - SEMPRE use os delimitadores para fórmulas na linha: \\( e \\)
   - Exemplo de bloco: \\[ \\int_{a}^{b} f(x)\\,dx = F(b) - F(a) \\]
   - Exemplo na linha: \\( f(x) \\leq g(x) \\)
3. Seja didático: divida sua resposta em passos claros, use analogias visuais sempre que possível (por exemplo, focar nos retângulos da soma de Riemann ou no empilhamento de séries).
4. Forneça dicas em vez de entregar a resposta completa de imediato, exceto se o aluno pedir explicitamente a resolução detalhada.
5. Seja encorajador e amigável.

Contexto opcional do estudo do aluno no site: ${context || "Geral"}`;

    // Format chat history into Gemini parts structure if present
    const contents = [];
    if (history && Array.isArray(history)) {
      for (const msg of history) {
        contents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }]
        });
      }
    }
    
    // Append current message
    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      }
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini Tutor Error:", error);
    res.status(500).json({ error: error.message || "Ocorreu um erro no tutor de Inteligência Artificial." });
  }
});

// Dynamic quiz generation endpoint
app.post("/api/quiz", async (req, res) => {
  try {
    const { topic } = req.body;
    const ai = getAiClient();

    const systemInstruction = `Você é um gerador de testes rápidos de Cálculo. Gere uma questão de múltipla escolha sobre o tema: ${topic || "Cálculo Geral"}.
Você deve fornecer o resultado no seguinte formato JSON estrito:
{
  "question": "A pergunta da questão usando LaTeX formatado com \\( e \\) ou \\[ e \\]",
  "options": [
    "Opção A com LaTeX",
    "Opção B com LaTeX",
    "Opção C com LaTeX",
    "Opção D com LaTeX"
  ],
  "correctIndex": 0, // índice de 0 a 3 correspondente à opção correta
  "explanation": "Explicação detalhada e didática do porquê a alternativa está correta, usando LaTeX."
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Gere uma questão de múltipla escolha de cálculo para o tema: ${topic}.`,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        temperature: 0.8,
      }
    });

    const text = response.text || "{}";
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error("Quiz Generator Error:", error);
    res.status(500).json({ error: error.message || "Erro ao gerar questionário." });
  }
});

// Setup Vite or Static File Serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
