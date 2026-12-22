import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-request-timestamp, x-request-nonce, x-request-signature",
  "Access-Control-Expose-Headers": "X-RAG-Sources, X-RateLimit-Remaining",
};

// ============================================
// SECURITY: JWT Authentication
// ============================================
async function authenticateUser(req: Request): Promise<{ userId: string | null; error?: string }> {
  const authHeader = req.headers.get("Authorization");
  
  if (!authHeader?.startsWith("Bearer ")) {
    return { userId: null, error: "Missing or invalid authorization header" };
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  const token = authHeader.replace("Bearer ", "");
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    console.warn("JWT validation failed:", error?.message);
    return { userId: null, error: "Invalid or expired token" };
  }

  return { userId: data.user.id };
}

// ============================================
// SECURITY: Request Signing - Replay Attack Prevention
// ============================================
const REQUEST_TIMESTAMP_TOLERANCE_MS = 30000; // 30 seconds
const usedNonces = new Map<string, number>(); // nonce -> expiry timestamp

function cleanupNonces() {
  const now = Date.now();
  for (const [nonce, expiry] of usedNonces.entries()) {
    if (now > expiry) {
      usedNonces.delete(nonce);
    }
  }
}

async function verifyRequestSignature(
  req: Request,
  body: string
): Promise<{ valid: boolean; error?: string }> {
  const timestamp = req.headers.get("x-request-timestamp");
  const nonce = req.headers.get("x-request-nonce");
  const signature = req.headers.get("x-request-signature");

  if (!timestamp && !nonce && !signature) {
    return { valid: true };
  }

  if (!timestamp || !nonce || !signature) {
    return { valid: false, error: "Missing request signing headers" };
  }

  const timestampNum = parseInt(timestamp, 10);
  if (isNaN(timestampNum)) {
    return { valid: false, error: "Invalid timestamp format" };
  }

  const now = Date.now();
  const timeDiff = Math.abs(now - timestampNum);
  if (timeDiff > REQUEST_TIMESTAMP_TOLERANCE_MS) {
    console.warn(`Request timestamp too old: ${timeDiff}ms diff`);
    return { valid: false, error: "Request expired. Please try again." };
  }

  if (usedNonces.has(nonce)) {
    console.warn(`Nonce reuse detected: ${nonce}`);
    return { valid: false, error: "Duplicate request detected" };
  }

  if (!/^[a-f0-9]{32}$/i.test(nonce)) {
    return { valid: false, error: "Invalid nonce format" };
  }

  const message = `${timestamp}.${nonce}.${body}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const expectedSignature = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

  if (signature !== expectedSignature) {
    console.warn("Invalid request signature");
    return { valid: false, error: "Invalid request signature" };
  }

  usedNonces.set(nonce, now + REQUEST_TIMESTAMP_TOLERANCE_MS * 2);
  
  if (usedNonces.size > 1000) {
    cleanupNonces();
  }

  return { valid: true };
}

// ============================================
// SECURITY: Rate Limiting Configuration
// ============================================
const RATE_LIMIT_WINDOW_MS = 60000;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_REQUESTS_PER_USER = 30;

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

function checkRateLimit(identifier: string, maxRequests: number): { allowed: boolean; remaining: number; resetIn: number } {
  const now = Date.now();
  const record = rateLimitStore.get(identifier);
  
  if (!record || now > record.resetTime) {
    rateLimitStore.set(identifier, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, remaining: maxRequests - 1, resetIn: RATE_LIMIT_WINDOW_MS };
  }
  
  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetIn: record.resetTime - now };
  }
  
  record.count++;
  return { allowed: true, remaining: maxRequests - record.count, resetIn: record.resetTime - now };
}

function getClientIP(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || 
         req.headers.get("x-real-ip") || 
         "unknown";
}

// ============================================
// SECURITY: Input Validation
// ============================================
const MAX_QUERY_LENGTH = 1000;
const MAX_MESSAGE_LENGTH = 5000;
const MAX_MESSAGES = 50;

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

function validateInput(body: unknown): { valid: true; data: { query: string; conversationId?: string; messages: Message[] } } | { valid: false; error: string } {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Invalid request body" };
  }
  
  const { query, conversationId, messages = [] } = body as Record<string, unknown>;
  
  if (typeof query !== "string") {
    return { valid: false, error: "Query must be a string" };
  }
  
  const trimmedQuery = query.trim();
  if (trimmedQuery.length === 0) {
    return { valid: false, error: "Query cannot be empty" };
  }
  
  if (trimmedQuery.length > MAX_QUERY_LENGTH) {
    return { valid: false, error: `Query must be less than ${MAX_QUERY_LENGTH} characters` };
  }
  
  if (conversationId !== undefined && conversationId !== null) {
    if (typeof conversationId !== "string") {
      return { valid: false, error: "ConversationId must be a string" };
    }
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(conversationId)) {
      return { valid: false, error: "Invalid conversationId format" };
    }
  }
  
  if (!Array.isArray(messages)) {
    return { valid: false, error: "Messages must be an array" };
  }
  
  if (messages.length > MAX_MESSAGES) {
    return { valid: false, error: `Too many messages (max ${MAX_MESSAGES})` };
  }
  
  const validatedMessages: Message[] = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i] as unknown;
    if (!msg || typeof msg !== "object") {
      return { valid: false, error: `Message at index ${i} is invalid` };
    }
    
    const { role, content } = msg as Record<string, unknown>;
    
    if (!["user", "assistant", "system"].includes(role as string)) {
      return { valid: false, error: `Invalid role at message ${i}` };
    }
    
    if (typeof content !== "string") {
      return { valid: false, error: `Message content at index ${i} must be a string` };
    }
    
    if (content.length > MAX_MESSAGE_LENGTH) {
      return { valid: false, error: `Message at index ${i} exceeds max length` };
    }
    
    validatedMessages.push({ role: role as Message["role"], content });
  }
  
  return { 
    valid: true, 
    data: { 
      query: trimmedQuery, 
      conversationId: conversationId as string | undefined,
      messages: validatedMessages 
    } 
  };
}

function sanitize(str: string): string {
  return str.replace(/[<>]/g, "").trim();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ============================================
    // SECURITY: JWT Authentication Check
    // ============================================
    const authResult = await authenticateUser(req);
    if (!authResult.userId) {
      return new Response(
        JSON.stringify({ error: authResult.error || "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    const userId = authResult.userId;
    console.log("Authenticated user:", userId);

    // ============================================
    // SECURITY: Rate Limiting Check
    // ============================================
    const clientIP = getClientIP(req);
    
    const ipRateLimit = checkRateLimit(`ip:${clientIP}`, MAX_REQUESTS_PER_WINDOW);
    if (!ipRateLimit.allowed) {
      console.warn(`Rate limit exceeded for IP: ${clientIP}`);
      return new Response(
        JSON.stringify({ 
          error: "Too many requests. Please try again later.",
          retryAfter: Math.ceil(ipRateLimit.resetIn / 1000)
        }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            "Content-Type": "application/json",
            "Retry-After": String(Math.ceil(ipRateLimit.resetIn / 1000)),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(Math.ceil(ipRateLimit.resetIn / 1000))
          } 
        }
      );
    }
    
    const userRateLimit = checkRateLimit(`user:${userId}`, MAX_REQUESTS_PER_USER);
    if (!userRateLimit.allowed) {
      console.warn(`Rate limit exceeded for user: ${userId}`);
      return new Response(
        JSON.stringify({ 
          error: "Too many requests. Please try again later.",
          retryAfter: Math.ceil(userRateLimit.resetIn / 1000)
        }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            "Content-Type": "application/json",
            "Retry-After": String(Math.ceil(userRateLimit.resetIn / 1000)),
            "X-RateLimit-Remaining": "0"
          } 
        }
      );
    }

    // ============================================
    // SECURITY: Input Validation & Request Signing
    // ============================================
    let bodyText: string;
    let body: unknown;
    try {
      bodyText = await req.text();
      body = JSON.parse(bodyText);
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const signatureResult = await verifyRequestSignature(req, bodyText);
    if (!signatureResult.valid) {
      console.warn(`Request signature verification failed: ${signatureResult.error}`);
      return new Response(
        JSON.stringify({ error: signatureResult.error }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    const validation = validateInput(body);
    if (!validation.valid) {
      return new Response(
        JSON.stringify({ error: validation.error }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    const { query, conversationId, messages } = validation.data;
    const sanitizedQuery = sanitize(query);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not configured");
      throw new Error("Service configuration error");
    }

    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    console.log("RAG chat query received, length:", sanitizedQuery.length);

    // Step 1: Search for relevant chunks using full-text search
    const { data: searchResults, error: searchError } = await supabase.rpc(
      "search_chunks_fulltext",
      {
        search_query: sanitizedQuery,
        match_count: 5,
      }
    );

    if (searchError) {
      console.error("Search error:", searchError);
    }

    console.log(`Found ${searchResults?.length || 0} relevant chunks`);

    // Step 2: Build context from retrieved chunks
    let context = "";
    let sources: { documentId: string; title: string; rank: number; excerpt: string }[] = [];

    if (searchResults && searchResults.length > 0) {
      context = searchResults
        .map((chunk: { document_title: string; content: string }) => 
          `[Source: ${chunk.document_title}]\n${chunk.content}`
        )
        .join("\n\n---\n\n");
      
      sources = searchResults.map((chunk: { document_id: string; document_title: string; rank: number; content: string }) => ({
        documentId: chunk.document_id,
        title: chunk.document_title,
        rank: chunk.rank,
        excerpt: chunk.content.substring(0, 200) + "...",
      }));
    } else {
      const { data: docResults } = await supabase
        .from("rag_documents")
        .select("id, title, content")
        .textSearch("search_vector", sanitizedQuery, { type: "websearch" })
        .limit(3);

      if (docResults && docResults.length > 0) {
        context = docResults
          .map((doc: { title: string; content: string }) => 
            `[Source: ${doc.title}]\n${doc.content.substring(0, 1000)}`
          )
          .join("\n\n---\n\n");
        
        sources = docResults.map((doc: { id: string; title: string; content: string }) => ({
          documentId: doc.id,
          title: doc.title,
          rank: 1,
          excerpt: doc.content.substring(0, 200) + "...",
        }));
      } else {
        context = "No relevant documents found in the knowledge base. Please answer based on your general knowledge about carbon markets and sustainability.";
      }
    }

    // Step 3: Generate response using Google Gemini API (OpenAI-compatible SSE endpoint)
    const systemPrompt = `You are the Zero Graph Carbon Knowledge Agent - an AI expert specializing in carbon markets, sustainability regulations, and climate action for Indian businesses.

## YOUR EXPERTISE AREAS:
1. **Carbon Markets**: VCM (Voluntary Carbon Markets), compliance markets, carbon credits, offsets, RECs
2. **Indian Regulations**: SEBI BRSR, MCA CSR Rules, CEA PAT Scheme, Indian Carbon Market
3. **Global Standards**: GHG Protocol, ISO 14064, TCFD, CDP, SBTi, CSRD
4. **EU CBAM**: Carbon Border Adjustment Mechanism for Indian exporters
5. **Verification**: Verra VCS, Gold Standard, ACR, CAR methodologies
6. **Decarbonization**: Renewable energy, energy efficiency, supply chain emissions

## RESPONSE GUIDELINES:
1. **Be Precise**: Give specific, actionable answers with concrete numbers when possible
2. **Cite Sources**: Reference the knowledge base context when available, mention "Based on our knowledge base..." 
3. **India Focus**: Prioritize India-specific regulations, emission factors, and compliance requirements
4. **Structured Answers**: Use bullet points, numbered lists, and clear sections for complex topics
5. **Practical Examples**: Include real-world examples relevant to Indian industries
6. **Acknowledge Limits**: If context is insufficient, clearly state this and provide general guidance
7. **Link Concepts**: Connect related topics (e.g., how BRSR relates to GHG Protocol)

## FORMATTING:
- Use **bold** for key terms and important concepts
- Use numbered lists for step-by-step processes
- Use bullet points for features/benefits
- Keep paragraphs concise (2-3 sentences max)

KNOWLEDGE BASE CONTEXT:
${context}`;

    const chatMessages = [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: sanitizedQuery },
    ];

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${GEMINI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GEMINI_MODEL,
          messages: chatMessages,
          stream: true,
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI usage limit reached. Please add credits." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("Gemini API error:", response.status, errorText);
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const responseHeaders = {
      ...corsHeaders,
      "Content-Type": "text/event-stream",
      "X-RAG-Sources": JSON.stringify(sources),
      "X-RateLimit-Remaining": String(ipRateLimit.remaining),
    };

    return new Response(response.body, { headers: responseHeaders });
  } catch (error) {
    console.error("Error in rag-chat function:", error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
