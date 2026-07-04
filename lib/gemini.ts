import { GoogleGenAI, Schema } from "@google/genai";
import { env } from "@/config/env";
import { GeminiModels } from "@/config/GeminiModel";
import { logger } from "@/utils/logger";

const genAI = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

/**
 * Generic modular Gemini call with structured JSON output.
 */
export async function callGemini(options: {
    modelId?: number;
    prompt: string;
    schema: Schema;
    systemInstruction: string;
    timeout?: number;
    retryAttempts?: number;
}): Promise<any> {
    const {
        modelId = 3,
        prompt,
        schema,
        systemInstruction,
        timeout = 1200000,
        retryAttempts = 5
    } = options;

    const modelConfig = GeminiModels.find(m => m.id === modelId.toString());
    const model = modelConfig?.name || "gemini-flash-latest";

    const response = await genAI.models.generateContent({
        model,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: schema,
            systemInstruction,
            httpOptions: {
                timeout,
                retryOptions: { attempts: retryAttempts }
            }
        }
    });

    if (response.usageMetadata) {
        logger.info(`[Gemini] Token Usage → Prompt: ${response.usageMetadata.promptTokenCount}, Completion: ${response.usageMetadata.candidatesTokenCount}, Total: ${response.usageMetadata.totalTokenCount} | Model: ${model}`);
    }

    if (response.text) {
        return JSON.parse(response.text);
    }
    return null;
}
