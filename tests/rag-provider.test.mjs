import test from "node:test";
import assert from "node:assert/strict";
import { readChatProvider, streamChat } from "../supabase/functions/rag-chat/provider.ts";

const secrets = {
  RAG_CHAT_COMPLETIONS_URL: "https://chat.example.invalid/v1/chat/completions",
  RAG_CHAT_API_KEY: "fixture-key",
  RAG_CHAT_MODEL: "fixture-model",
};
const configure = (vars) => readChatProvider((name) => vars[name]);
const provider = configure(secrets);
const messages = [{ role: "user", content: "fixture question" }];
const signal = new AbortController().signal;

test("custom chat needs all three valid settings", () => {
  assert.equal(configure({}), null);
  for (const key of Object.keys(secrets)) {
    for (const missing of [undefined, "", " "]) {
      assert.equal(configure({ ...secrets, [key]: missing }), null);
    }
  }
  assert.equal(configure({ ...secrets, RAG_CHAT_API_KEY: "abc\nx" }), null);
});

test("Gemini requires an explicit key and supports the destination model setting", () => {
  const gemini = { GEMINI_API_KEY: "fixture-gemini-key" };
  assert.equal(configure({ GEMINI_MODEL: "fixture" }), null);
  assert.equal(configure({ GEMINI_API_KEY: "   " }), null);
  assert.equal(configure({ GEMINI_API_KEY: "invalid\nkey" }), null);
  assert.deepEqual(configure(gemini), {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    apiKey: "fixture-gemini-key",
    model: "gemini-2.5-flash",
  });
  assert.equal(configure({ ...gemini, GEMINI_MODEL: "custom-model" }).model, "custom-model");
});

test("custom configuration takes precedence and never falls back to Gemini on errors", () => {
  const gemini = { GEMINI_API_KEY: "fixture-gemini-key", GEMINI_MODEL: "other-model" };
  assert.deepEqual(configure({ ...gemini, ...secrets }), provider);
  for (const [key, value] of Object.entries(secrets)) {
    assert.equal(configure({ ...gemini, [key]: value }), null);
    assert.equal(configure({ ...gemini, [key]: "" }), null);
  }
  assert.equal(configure({ ...gemini, ...secrets, RAG_CHAT_COMPLETIONS_URL: "invalid" }), null);
});

test("chat accepts only absolute HTTPS endpoints with no embedded secrets, queries or fragments", () => {
  for (const url of [
    "/chat/completions",
    "http://chat.example.invalid/v1",
    "https://user:password@chat.example.invalid/v1",
    "https://chat.example.invalid/v1?key=ignored",
    "https://chat.example.invalid/v1#ignored",
    "https://bad host/v1",
    "https://[invalid",
  ]) {
    assert.equal(configure({ ...secrets, RAG_CHAT_COMPLETIONS_URL: url }), null);
  }
  assert.equal(provider.url, secrets.RAG_CHAT_COMPLETIONS_URL);
});

test("chat forwards the original SSE stream with cancellation and disables redirects", async () => {
  const upstream = new Response("data: [DONE]\n\n", {
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
  let sent;
  const result = await streamChat(provider, messages, signal, async (url, init) => {
    sent = { url, ...init };
    return upstream;
  });
  assert.equal(sent.url, secrets.RAG_CHAT_COMPLETIONS_URL);
  assert.equal(sent.method, "POST");
  assert.equal(sent.redirect, "error");
  assert.equal(sent.signal, signal);
  assert.equal(sent.headers.Authorization, "Bearer fixture-key");
  assert.deepEqual(JSON.parse(sent.body), { model: "fixture-model", messages, stream: true });
  assert.equal(result.stream, upstream.body);
  assert.equal(upstream.bodyUsed, false);
  assert.equal(await new Response(result.stream).text(), "data: [DONE]\n\n");
});

test("chat discards upstream diagnostics and non-streaming responses", async () => {
  for (const status of [200, 400, 401, 402, 429, 500]) {
    const response = new Response("private fixture diagnostics", { status });
    const result = await streamChat(provider, messages, signal, async () => response);
    assert.deepEqual(result, { status: status === 429 ? 429 : 502 });
    assert.equal(response.bodyUsed, true);
  }
  const result = await streamChat(provider, messages, signal, async () => {
    throw new Error("private fixture diagnostics");
  });
  assert.deepEqual(result, { status: 502 });
});
