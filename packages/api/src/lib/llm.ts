import type { Env } from '../types.js';

export type LLMProvider = 'anthropic' | 'openai';
export type LLMRole = 'system' | 'developer' | 'user' | 'assistant';

export interface LLMTextPart {
  type: 'text';
  text: string;
}

export interface LLMImagePart {
  type: 'image_url';
  imageUrl: string;
  detail?: 'low' | 'high' | 'auto';
}

export type LLMContentPart = LLMTextPart | LLMImagePart;

export interface LLMMessage {
  role: LLMRole;
  content: string | LLMContentPart[];
}

export interface LLMUsage {
  provider: LLMProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated: boolean;
  costUsd: number;
  durationMs: number;
  attempts: number;
}

export interface LLMResponse<T = unknown> {
  provider: LLMProvider;
  model: string;
  text: string;
  parsed?: T;
  usage: LLMUsage;
}

export interface LLMClientStats {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface LLMRequestOptions {
  providers?: LLMProvider[];
  model?: string;
  models?: Partial<Record<LLMProvider, string>>;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  metadata?: Record<string, string>;
}

export interface LLMStreamOptions extends LLMRequestOptions {
  onDelta?: (delta: string) => void | Promise<void>;
}

export interface LLMClientConfig {
  anthropicApiKey?: string;
  openaiApiKey?: string;
  primaryProvider?: LLMProvider;
  fallbackProvider?: LLMProvider;
  anthropicModel?: string;
  openaiModel?: string;
  maxRetries?: number;
  retryBaseDelayMs?: number;
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  estimated: boolean;
}

interface ProviderResponse {
  text: string;
  usage: TokenUsage;
  model: string;
  provider: LLMProvider;
}

interface SSEEvent {
  event: string;
  data: string;
}

const DEFAULT_CONFIG: Required<
  Pick<
    LLMClientConfig,
    | 'primaryProvider'
    | 'fallbackProvider'
    | 'anthropicModel'
    | 'openaiModel'
    | 'maxRetries'
    | 'retryBaseDelayMs'
  >
> = {
  primaryProvider: 'anthropic',
  fallbackProvider: 'openai',
  anthropicModel: 'claude-sonnet-4-20250514',
  openaiModel: 'gpt-4o-mini',
  maxRetries: 2,
  retryBaseDelayMs: 500,
};

// Prices are USD per 1M tokens.
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-3-5-haiku-20241022': { input: 0.8, output: 4 },
  'claude-3-5-sonnet-20241022': { input: 3, output: 15 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
};

export function createLLMClient(
  envOrConfig: Env | LLMClientConfig,
  overrides: Partial<LLMClientConfig> = {}
): LLMClient {
  if ('SYNTHETICA_DB' in envOrConfig) {
    return new LLMClient({
      anthropicApiKey: envOrConfig.ANTHROPIC_API_KEY,
      openaiApiKey: envOrConfig.OPENAI_API_KEY,
      ...overrides,
    });
  }

  return new LLMClient({ ...envOrConfig, ...overrides });
}

export class LLMClient {
  private readonly config: LLMClientConfig;
  private stats: LLMClientStats = {
    calls: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    costUsd: 0,
  };

  constructor(config: LLMClientConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async generateText(
    messages: LLMMessage[],
    options: LLMRequestOptions = {}
  ): Promise<LLMResponse> {
    return this.execute(messages, options, false);
  }

  async generateJson<T>(
    messages: LLMMessage[],
    options: LLMRequestOptions = {}
  ): Promise<LLMResponse<T>> {
    const response = await this.generateText(messages, {
      ...options,
      expectJson: true,
    });

    return {
      ...response,
      parsed: parseJsonResponse<T>(response.text),
    };
  }

  async streamText(
    messages: LLMMessage[],
    options: LLMStreamOptions = {}
  ): Promise<LLMResponse> {
    return this.execute(messages, options, true);
  }

  getStats(): LLMClientStats {
    return {
      ...this.stats,
      costUsd: round(this.stats.costUsd, 6),
    };
  }

  resetStats(): void {
    this.stats = {
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      costUsd: 0,
    };
  }

  private async execute(
    messages: LLMMessage[],
    options: LLMRequestOptions | LLMStreamOptions,
    stream: boolean
  ): Promise<LLMResponse> {
    const providers = this.resolveProviders(options.providers);
    let lastError: Error | null = null;

    for (const provider of providers) {
      if (!this.hasCredentials(provider)) {
        continue;
      }

      try {
        const startedAt = Date.now();
        const providerResponse = await this.withRetries(provider, () =>
          stream
            ? this.requestProviderStream(provider, messages, options as LLMStreamOptions)
            : this.requestProvider(provider, messages, options)
        );
        const durationMs = Date.now() - startedAt;
        const usage = this.finalizeUsage(
          providerResponse.provider,
          providerResponse.model,
          providerResponse.usage,
          durationMs
        );

        return {
          provider: providerResponse.provider,
          model: providerResponse.model,
          text: providerResponse.text,
          usage,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown LLM error');
      }
    }

    if (lastError) {
      throw lastError;
    }

    throw new Error('No configured LLM provider. Set ANTHROPIC_API_KEY or OPENAI_API_KEY.');
  }

  private async withRetries<T>(
    provider: LLMProvider,
    operation: () => Promise<T>
  ): Promise<T> {
    const maxAttempts = (this.config.maxRetries ?? DEFAULT_CONFIG.maxRetries) + 1;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = await operation();
        return result;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown LLM error');

        if (attempt >= maxAttempts || !shouldRetry(lastError)) {
          throw this.decorateError(provider, lastError, attempt);
        }

        const delayMs =
          (this.config.retryBaseDelayMs ?? DEFAULT_CONFIG.retryBaseDelayMs) *
          Math.pow(2, attempt - 1);
        await sleep(delayMs);
      }
    }

    throw this.decorateError(provider, lastError ?? new Error('Unknown LLM error'), maxAttempts);
  }

  private async requestProvider(
    provider: LLMProvider,
    messages: LLMMessage[],
    options: LLMRequestOptions
  ): Promise<ProviderResponse> {
    switch (provider) {
      case 'anthropic':
        return this.requestAnthropic(messages, options);
      case 'openai':
        return this.requestOpenAI(messages, options);
    }
  }

  private async requestProviderStream(
    provider: LLMProvider,
    messages: LLMMessage[],
    options: LLMStreamOptions
  ): Promise<ProviderResponse> {
    switch (provider) {
      case 'anthropic':
        return this.streamAnthropic(messages, options);
      case 'openai':
        return this.streamOpenAI(messages, options);
    }
  }

  private async requestAnthropic(
    messages: LLMMessage[],
    options: LLMRequestOptions
  ): Promise<ProviderResponse> {
    const apiKey = this.config.anthropicApiKey;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY not configured');
    }

    const model = this.resolveModel('anthropic', options);
    const payload = this.buildAnthropicPayload(messages, options, model, false);
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await createProviderError('anthropic', response);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };

    return {
      provider: 'anthropic',
      model,
      text: data.content?.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('') ?? '',
      usage: {
        inputTokens: data.usage?.input_tokens ?? estimateInputTokens(messages),
        outputTokens: data.usage?.output_tokens ?? estimateTokens(''),
        estimated: !data.usage,
      },
    };
  }

  private async streamAnthropic(
    messages: LLMMessage[],
    options: LLMStreamOptions
  ): Promise<ProviderResponse> {
    const apiKey = this.config.anthropicApiKey;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY not configured');
    }

    const model = this.resolveModel('anthropic', options);
    const payload = this.buildAnthropicPayload(messages, options, model, true);
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await createProviderError('anthropic', response);
    }

    if (!response.body) {
      throw new Error('Anthropic streaming response body was empty');
    }

    let text = '';
    let inputTokens = estimateInputTokens(messages);
    let outputTokens = 0;
    let usageProvided = false;

    await consumeSSE(response.body, async ({ data }) => {
      if (!data || data === '[DONE]') {
        return;
      }

      const chunk = JSON.parse(data) as {
        type?: string;
        delta?: { type?: string; text?: string };
        message?: { usage?: { input_tokens?: number; output_tokens?: number } };
        usage?: { input_tokens?: number; output_tokens?: number };
      };

      if (chunk.type === 'content_block_delta' && chunk.delta?.type === 'text_delta') {
        const delta = chunk.delta.text ?? '';
        if (delta) {
          text += delta;
          await options.onDelta?.(delta);
        }
      }

      if (chunk.message?.usage?.input_tokens !== undefined) {
        inputTokens = chunk.message.usage.input_tokens;
        usageProvided = true;
      }

      if (chunk.usage?.output_tokens !== undefined) {
        outputTokens = chunk.usage.output_tokens;
        usageProvided = true;
      }
    });

    if (!usageProvided) {
      outputTokens = estimateTokens(text);
    }

    return {
      provider: 'anthropic',
      model,
      text,
      usage: {
        inputTokens,
        outputTokens,
        estimated: !usageProvided,
      },
    };
  }

  private async requestOpenAI(
    messages: LLMMessage[],
    options: LLMRequestOptions
  ): Promise<ProviderResponse> {
    const apiKey = this.config.openaiApiKey;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const model = this.resolveModel('openai', options);
    const payload = this.buildOpenAIPayload(messages, options, model, false);
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await createProviderError('openai', response);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ type: string; text?: string }> } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const rawContent = data.choices?.[0]?.message?.content;
    const text = Array.isArray(rawContent)
      ? rawContent.map((part) => part.text ?? '').join('')
      : rawContent ?? '';

    return {
      provider: 'openai',
      model,
      text,
      usage: {
        inputTokens: data.usage?.prompt_tokens ?? estimateInputTokens(messages),
        outputTokens: data.usage?.completion_tokens ?? estimateTokens(text),
        estimated: !data.usage,
      },
    };
  }

  private async streamOpenAI(
    messages: LLMMessage[],
    options: LLMStreamOptions
  ): Promise<ProviderResponse> {
    const apiKey = this.config.openaiApiKey;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const model = this.resolveModel('openai', options);
    const payload = this.buildOpenAIPayload(messages, options, model, true);
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw await createProviderError('openai', response);
    }

    if (!response.body) {
      throw new Error('OpenAI streaming response body was empty');
    }

    let text = '';
    let promptTokens = estimateInputTokens(messages);
    let completionTokens = 0;
    let usageProvided = false;

    await consumeSSE(response.body, async ({ data }) => {
      if (!data || data === '[DONE]') {
        return;
      }

      const chunk = JSON.parse(data) as {
        choices?: Array<{
          delta?: {
            content?: string | Array<{ type: string; text?: string }>;
          };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const deltaContent = chunk.choices?.[0]?.delta?.content;
      const deltaText = Array.isArray(deltaContent)
        ? deltaContent.map((part) => part.text ?? '').join('')
        : deltaContent ?? '';

      if (deltaText) {
        text += deltaText;
        await options.onDelta?.(deltaText);
      }

      if (chunk.usage) {
        promptTokens = chunk.usage.prompt_tokens ?? promptTokens;
        completionTokens = chunk.usage.completion_tokens ?? completionTokens;
        usageProvided = true;
      }
    });

    if (!usageProvided) {
      completionTokens = estimateTokens(text);
    }

    return {
      provider: 'openai',
      model,
      text,
      usage: {
        inputTokens: promptTokens,
        outputTokens: completionTokens,
        estimated: !usageProvided,
      },
    };
  }

  private buildAnthropicPayload(
    messages: LLMMessage[],
    options: LLMRequestOptions,
    model: string,
    stream: boolean
  ): Record<string, unknown> {
    const system = collectSystemText(messages);
    const conversation = messages
      .filter((message) => message.role === 'user' || message.role === 'assistant')
      .map((message) => ({
        role: message.role,
        content: normalizeAnthropicContent(message.content),
      }));

    const payload: Record<string, unknown> = {
      model,
      max_tokens: options.maxTokens ?? 1200,
      temperature: options.temperature ?? 0.3,
      messages: conversation,
      stream,
    };

    if (system) {
      payload.system = options.expectJson
        ? `${system}\n\nReturn valid JSON only.`
        : system;
    } else if (options.expectJson) {
      payload.system = 'Return valid JSON only.';
    }

    if (options.metadata) {
      payload.metadata = options.metadata;
    }

    return payload;
  }

  private buildOpenAIPayload(
    messages: LLMMessage[],
    options: LLMRequestOptions,
    model: string,
    stream: boolean
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      model,
      messages: messages.map((message) => ({
        role: message.role === 'developer' ? 'system' : message.role,
        content: normalizeOpenAIContent(message.content),
      })),
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1200,
      stream,
    };

    if (stream) {
      payload.stream_options = { include_usage: true };
    }

    if (options.expectJson) {
      payload.response_format = { type: 'json_object' };
    }

    return payload;
  }

  private finalizeUsage(
    provider: LLMProvider,
    model: string,
    usage: TokenUsage,
    durationMs: number
  ): LLMUsage {
    const attempts = (this.config.maxRetries ?? DEFAULT_CONFIG.maxRetries) + 1;
    const costUsd = estimateCost(model, usage.inputTokens, usage.outputTokens);
    const finalized: LLMUsage = {
      provider,
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.inputTokens + usage.outputTokens,
      estimated: usage.estimated,
      costUsd: round(costUsd, 6),
      durationMs,
      attempts,
    };

    this.stats.calls += 1;
    this.stats.inputTokens += finalized.inputTokens;
    this.stats.outputTokens += finalized.outputTokens;
    this.stats.totalTokens += finalized.totalTokens;
    this.stats.costUsd += finalized.costUsd;

    return finalized;
  }

  private resolveProviders(providers?: LLMProvider[]): LLMProvider[] {
    if (providers && providers.length > 0) {
      return [...new Set(providers)];
    }

    return [
      this.config.primaryProvider ?? DEFAULT_CONFIG.primaryProvider,
      this.config.fallbackProvider ?? DEFAULT_CONFIG.fallbackProvider,
    ].filter((value, index, array): value is LLMProvider => Boolean(value) && array.indexOf(value) === index);
  }

  private resolveModel(provider: LLMProvider, options: LLMRequestOptions): string {
    if (options.models?.[provider]) {
      return options.models[provider]!;
    }

    if (options.model) {
      return options.model;
    }

    if (provider === 'anthropic') {
      return this.config.anthropicModel ?? DEFAULT_CONFIG.anthropicModel;
    }

    return this.config.openaiModel ?? DEFAULT_CONFIG.openaiModel;
  }

  private hasCredentials(provider: LLMProvider): boolean {
    return provider === 'anthropic'
      ? Boolean(this.config.anthropicApiKey)
      : Boolean(this.config.openaiApiKey);
  }

  private decorateError(provider: LLMProvider, error: Error, attempt: number): Error {
    error.message = `[${provider}] ${error.message} (attempt ${attempt})`;
    return error;
  }
}

export function parseJsonResponse<T>(content: string): T {
  const json = extractJson(content);
  return JSON.parse(json) as T;
}

export function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced =
    trimmed.match(/```json\s*([\s\S]*?)\s*```/i) ??
    trimmed.match(/```\s*([\s\S]*?)\s*```/);

  return (fenced?.[1] ?? trimmed).trim();
}

function normalizeOpenAIContent(content: string | LLMContentPart[]): string | Array<Record<string, unknown>> {
  if (typeof content === 'string') {
    return content;
  }

  return content.map((part) => {
    if (part.type === 'text') {
      return { type: 'text', text: part.text };
    }

    return {
      type: 'image_url',
      image_url: {
        url: part.imageUrl,
        detail: part.detail ?? 'auto',
      },
    };
  });
}

function normalizeAnthropicContent(content: string | LLMContentPart[]): string | Array<Record<string, unknown>> {
  if (typeof content === 'string') {
    return content;
  }

  return content.map((part) => {
    if (part.type === 'text') {
      return { type: 'text', text: part.text };
    }

    return {
      type: 'image',
      source: {
        type: 'url',
        url: part.imageUrl,
      },
    };
  });
}

function collectSystemText(messages: LLMMessage[]): string {
  return messages
    .filter((message) => message.role === 'system' || message.role === 'developer')
    .map((message) => contentToPlainText(message.content))
    .filter(Boolean)
    .join('\n\n');
}

function contentToPlainText(content: string | LLMContentPart[]): string {
  if (typeof content === 'string') {
    return content;
  }

  return content
    .filter((part): part is LLMTextPart => part.type === 'text')
    .map((part) => part.text)
    .join('\n');
}

async function consumeSSE(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: SSEEvent) => Promise<void> | void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });

    let boundaryIndex = buffer.indexOf('\n\n');
    while (boundaryIndex !== -1) {
      const rawEvent = buffer.slice(0, boundaryIndex);
      buffer = buffer.slice(boundaryIndex + 2);
      const event = parseSSEEvent(rawEvent);
      if (event) {
        await onEvent(event);
      }
      boundaryIndex = buffer.indexOf('\n\n');
    }

    if (done) {
      const finalEvent = parseSSEEvent(buffer);
      if (finalEvent) {
        await onEvent(finalEvent);
      }
      break;
    }
  }
}

function parseSSEEvent(rawEvent: string): SSEEvent | null {
  const trimmed = rawEvent.trim();
  if (!trimmed) {
    return null;
  }

  let event = 'message';
  const dataLines: string[] = [];

  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith(':')) {
      continue;
    }

    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
      continue;
    }

    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  }

  return {
    event,
    data: dataLines.join('\n'),
  };
}

async function createProviderError(provider: LLMProvider, response: Response): Promise<Error> {
  const text = await response.text();
  return new Error(`${provider} API error ${response.status}: ${text}`);
}

function estimateInputTokens(messages: LLMMessage[]): number {
  const raw = messages.map((message) => contentToPlainText(message.content)).join('\n');
  return estimateTokens(raw);
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) {
    return 0;
  }

  return (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output;
}

function shouldRetry(error: Error): boolean {
  return (
    /429/.test(error.message) ||
    /5\d{2}/.test(error.message) ||
    /timed out/i.test(error.message) ||
    /network/i.test(error.message) ||
    /fetch/i.test(error.message)
  );
}

function round(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
