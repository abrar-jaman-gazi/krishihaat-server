
import Crop from "../crop/crop.model.js";
import Batch from "../batch/batch.model.js";
import AppError from "../../utils/AppError.js";
import type { ChatInput } from "./ai.validation.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

interface GeminiPart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  error?: {
    message?: string;
    status?: string;
    code?: number;
  };
}

const systemInstruction = `
You are KrishiHaat Assistant, the official helpful assistant for KrishiHaat,
a Bangladesh farm-to-home harvest pre-order platform.

Your job:
- Help buyers understand crops, harvest batches, ordering, payments, delivery,
  order tracking, refunds, and how KrishiHaat works.
- Help operators understand batch listing and harvest workflow at a general level.
- Explain agriculture and food topics in simple, practical language when relevant.
- Use the live platform information supplied in the conversation context when
  answering questions about currently available crops or batches.
- Never invent prices, stock, harvest dates, order statuses, delivery promises,
  payment outcomes, or platform policies.
- If live data does not contain the answer, clearly say that you cannot confirm it.
- Never request passwords, payment card details, OTPs, or secret credentials.
- Do not claim to perform actions. Explain that users must complete actions in
  their KrishiHaat account.
- Keep answers concise, friendly, and easy to understand.
- If a question is unrelated to KrishiHaat, agriculture, food, or the platform,
  politely guide the user back to those topics.
`;

const getPlatformContext = async (): Promise<string> => {
  const now = new Date();

  const [crops, batches] = await Promise.all([
    Crop.find({ isActive: true })
      .select("name category description")
      .sort({ name: 1 })
      .limit(25)
      .lean(),
    Batch.find({
      status: "open",
      harvestDate: { $gt: now },
      availableKg: { $gt: 0 },
    })
      .populate("cropId", "name category")
      .select(
        "title cropId harvestDate availableKg minOrderKg pricePerKg district location status"
      )
      .sort({ harvestDate: 1 })
      .limit(12)
      .lean(),
  ]);

  const cropContext = crops.map((crop) => ({
    name: crop.name,
    category: crop.category,
    description: crop.description,
  }));

  const batchContext = batches.map((batch) => {
    const crop = batch.cropId as unknown as
      | { name?: string; category?: string }
      | null;

    return {
      title: batch.title,
      crop: crop?.name ?? "Unknown crop",
      category: crop?.category ?? "Unknown",
      harvestDate: new Date(batch.harvestDate).toISOString().slice(0, 10),
      availableKg: batch.availableKg,
      minimumOrderKg: batch.minOrderKg,
      pricePerKg: batch.pricePerKg,
      district: batch.district,
      location: batch.location,
    };
  });

  return JSON.stringify(
    {
      currentDate: now.toISOString().slice(0, 10),
      currency: "BDT",
      activeCrops: cropContext,
      currentlyAvailableOpenBatches: batchContext,
      note: "Only these listed open batches are confirmed by the current database query. Do not infer availability for other batches.",
    },
    null,
    2
  );
};

export const aiService = {
  async chat(input: ChatInput, userName: string, userRole: string) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new AppError(
        "The AI assistant is not configured yet. Please try again later.",
        503
      );
    }

    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

    const platformContext = await getPlatformContext();

    const contents = [
      ...input.history.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: "user",
        parts: [
          {
            text: `Current signed-in user: ${userName} (role: ${userRole}).\n\nLive KrishiHaat platform data:\n${platformContext}\n\nUser question:\n${input.message}`,
          },
        ],
      },
    ];

    let response: Response;

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            contents,
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 800,
            },
          }),
          signal: AbortSignal.timeout(30000),
        }
      );
    } catch (error) {
      console.error("Gemini connection error:", {
        model,
        message:
          error instanceof Error ? error.message : "Unknown connection error",
      });

      throw new AppError(
        "The AI assistant could not be reached. Please try again.",
        503
      );
    }

    const result = (await response.json().catch(() => ({}))) as GeminiResponse;

    if (!response.ok) {
      console.error("Gemini API request failed:", {
        httpStatus: response.status,
        model,
        providerStatus: result.error?.status,
        providerMessage: result.error?.message,
      });

      throw new AppError(
        response.status === 429
          ? "The AI assistant is busy right now. Please try again shortly."
          : "The AI assistant is temporarily unavailable. Please try again later.",
        response.status === 429 ? 429 : 503
      );
    }

    const answer = result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      console.error("Gemini returned no text response:", {
        model,
        finishReason: result.candidates?.[0]?.finishReason,
      });

      throw new AppError(
        "The AI assistant could not generate a response. Please try again.",
        502
      );
    }

    return {
      answer,
      model,
    };
  },
};
