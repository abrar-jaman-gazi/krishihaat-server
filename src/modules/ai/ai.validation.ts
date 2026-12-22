import AppError from "../../utils/AppError.js";

export type ChatRole = "user" | "model";

export interface ChatMessage {
  role: ChatRole;
  text: string;
}

export interface ChatInput {
  message: string;
  history: ChatMessage[];
}

export const parseChatInput = (body: unknown): ChatInput => {
  if (!body || typeof body !== "object") {
    throw new AppError("Please enter a message.", 400);
  }

  const input = body as Record<string, unknown>;
  const message =
    typeof input.message === "string" ? input.message.trim() : "";

  if (!message) {
    throw new AppError("Please enter a message.", 400);
  }

  if (message.length > 2000) {
    throw new AppError("Your message must be 2,000 characters or fewer.", 400);
  }

  const rawHistory = Array.isArray(input.history) ? input.history : [];

  if (rawHistory.length > 10) {
    throw new AppError("Conversation history is too long. Please start a new chat.", 400);
  }

  const history: ChatMessage[] = rawHistory.map((item) => {
    if (!item || typeof item !== "object") {
      throw new AppError("Invalid conversation history.", 400);
    }

    const record = item as Record<string, unknown>;
    const role = record.role;
    const text = typeof record.text === "string" ? record.text.trim() : "";

    if ((role !== "user" && role !== "model") || !text || text.length > 2000) {
      throw new AppError("Invalid conversation history.", 400);
    }

    return { role, text };
  });

  return { message, history };
};
