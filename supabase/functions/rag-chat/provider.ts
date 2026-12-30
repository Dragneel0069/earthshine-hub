// Server-side configuration only. No provider receives document context by default.
type ChatProvider = { url: string; apiKey: string; model: string };

export function readChatProvider(get: (name: string) => string | undefined): ChatProvider | null {
  const endpoint = get("RAG_CHAT_COMPLETIONS_URL")?.trim();
  const apiKey = get("RAG_CHAT_API_KEY")?.trim();
  const model = get("RAG_CHAT_MODEL")?.trim();

  // An incomplete custom setup must never route data or credentials to Gemini.
  if (endpoint === undefined && apiKey === undefined && model === undefined) {
    const geminiKey = get("GEMINI_API_KEY")?.trim();
    if (!geminiKey || !/^[!-~]+$/.test(geminiKey)) return null;
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: geminiKey,
      model: get("GEMINI_MODEL")?.trim() || "gemini-2.5-flash",
    };
  }

  if (!endpoint || !apiKey || !model || !/^[!-~]+$/.test(apiKey)) return null;
  if (!/^https:\/\/[^/\\?#\s]+(?:\/[^\\?#\s]*)?$/i.test(endpoint)) return null;
  try {
    const url = new URL(endpoint);
    if (url.username || url.password) return null;
    return { url: url.href, apiKey, model };
  } catch {
    return null;
  }
}

export async function streamChat(
  provider: ChatProvider,
  messages: { role: string; content: string }[],
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<{ stream: ReadableStream<Uint8Array> } | { status: 429 | 502 }> {
  try {
    const response = await request(provider.url, {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ model: provider.model, messages, stream: true }),
    });

    const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (response.ok && response.body && mime === "text/event-stream") {
      return { stream: response.body };
    }

    // Upstream errors may contain credentials or document content.
    await response.body?.cancel().catch(() => {});
    return { status: response.status === 429 ? 429 : 502 };
  } catch {
    return { status: 502 };
  }
}
