import { describe, it, expect, vi } from "vitest";
import { createAnnaHostAdapter } from "../../src/adapters/annaHostAdapter";
import { createStandaloneHost } from "../../src/adapters/standaloneAdapter";

describe("Anna Host API adapter & APS asset durability", () => {
  it("llmComplete always passes thinking: false and records CU usage", async () => {
    const completeMock = vi.fn(async () => ({
      role: "assistant",
      content: { type: "text", text: '{"ok":true}' },
      model: "gpt-test",
      stopReason: "endTurn",
      usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
      _meta: { quotaConsumed: 1.5 },
    }));

    const fakeRuntime = {
      theme: "dark" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: completeMock, stream: vi.fn(), catalog: vi.fn() },
      web: { search: vi.fn(), imageSearch: vi.fn(), imageFetch: vi.fn() },
      image: { generate: vi.fn(), resign: vi.fn() },
      storage: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      files: { upload_init: vi.fn(), upload_finalize: vi.fn(), download_url: vi.fn(), download: vi.fn() },
      share: { publish: vi.fn(), revoke: vi.fn() },
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const res = await host.llmComplete({
      systemPrompt: "sys",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 1024,
    });

    expect(completeMock).toHaveBeenCalledWith(
      expect.objectContaining({ thinking: false, maxTokens: 1024 }),
    );
    expect(res.quotaConsumed).toBe(1.5);
    expect(res.text).toBe('{"ok":true}');
  });

  it("generateSlideImage copies result to durable APS files.* and falls back to r2Key on upload failure", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      if (init?.method === "PUT") {
        return new Response(null, { status: 200, headers: { etag: '"e-put"' } });
      }
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });

    const uploadInit = vi.fn(async () => ({
      upload_id: "u1",
      put_url: "https://r2.example/put",
      headers: { "Content-Type": "image/png" },
      expires_at: new Date().toISOString(),
      r2_key: "aps/key",
    }));
    const uploadFinalize = vi.fn(async (args: { path: string }) => ({
      path: args.path,
      etag: "e-final",
      generation: 1,
      size_bytes: 4,
    }));

    const fakeRuntime = {
      theme: "light" as const,
      locale: "en",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: vi.fn(), stream: vi.fn(), catalog: vi.fn() },
      web: { search: vi.fn(), imageSearch: vi.fn(), imageFetch: vi.fn() },
      image: {
        generate: vi.fn(async () => ({
          images: [{ url: "https://r2.example/gen.png", r2_key: "exec-images/tmp/gen.png" }],
          model: "openai/gpt-image-2",
          quota_used: 1,
        })),
        resign: vi.fn(),
      },
      storage: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      files: {
        upload_init: uploadInit,
        upload_finalize: uploadFinalize,
        download_url: vi.fn(async () => ({ get_url: "https://r2.example/durable.png" })),
        download: vi.fn(async () => ({ ok: true })),
      },
      share: { publish: vi.fn(), revoke: vi.fn() },
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const okRes = await host.generateSlideImage({
      deckId: "d1",
      slideId: "s1",
      prompt: "minimal geometric prism",
    });
    expect(okRes.image.apsPath).toMatch(/^assets\/d1\/s1-[a-z0-9]+\.png$/);
    expect(okRes.image.source).toBe("ai");
    expect(uploadInit).toHaveBeenCalledTimes(1);
    expect(uploadFinalize).toHaveBeenCalledTimes(1);

    // Fallback when APS upload fails
    uploadInit.mockRejectedValueOnce(new Error("quota_exceeded"));
    const fbRes = await host.generateSlideImage({
      deckId: "d1",
      slideId: "s2",
      prompt: "minimal geometric prism",
    });
    expect(fbRes.image.apsPath).toBeUndefined();
    expect(fbRes.image.r2Key).toBe("exec-images/tmp/gen.png");

    fetchSpy.mockRestore();
  });

  it("uploads via two-phase files protocol and delegates download to host files.download, and surfaces quota errors without retrying", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 200, headers: { etag: '"e1"' } }),
    );
    const completeMock = vi.fn().mockRejectedValue({
      code: "APP_QUOTA_EXCEEDED",
      message: "Insufficient CU",
      details: { requiredCu: 18, remainingCu: 5 },
    });
    const downloadMock = vi.fn(async () => ({ ok: true }));

    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: completeMock, stream: vi.fn(), catalog: vi.fn() },
      web: { search: vi.fn(), imageSearch: vi.fn(), imageFetch: vi.fn() },
      image: { generate: vi.fn(), resign: vi.fn() },
      storage: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      files: {
        upload_init: vi.fn(async () => ({
          upload_id: "u2",
          put_url: "https://r2.example/put2",
          headers: { "Content-Type": "application/octet-stream" },
        })),
        upload_finalize: vi.fn(async (a: { path: string }) => ({
          path: a.path,
          etag: "e2",
          size_bytes: 3,
        })),
        download_url: vi.fn(),
        download: downloadMock,
      },
      share: { publish: vi.fn(), revoke: vi.fn() },
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    await host.uploadFileBytes("exports/d1/test.pptx", new Uint8Array([1, 2, 3]), "application/octet-stream");
    await host.downloadFile("exports/d1/test.pptx", "test.pptx");
    expect(downloadMock).toHaveBeenCalledWith({ path: "exports/d1/test.pptx", filename: "test.pptx" });

    await expect(
      host.llmComplete({ messages: [{ role: "user", content: "hi" }] }),
    ).rejects.toThrow(/Insufficient CU|APP_QUOTA_EXCEEDED/);
    expect(completeMock).toHaveBeenCalledTimes(1);

    const standalone = createStandaloneHost();
    await standalone.storageSet("k", { v: 1 });
    expect(await standalone.storageGet<{ v: number }>("k")).toEqual({ v: 1 });

    fetchSpy.mockRestore();
  });

  it("auto-recovers with fallback modelPreferences when user default upstream model returns 404 ModelNotFound", async () => {
    const completeMock = vi
      .fn()
      .mockRejectedValueOnce({
        code: "upstream_error",
        message: "OpenAIModelNotFoundError: Error code: 404 - xiaomi/mimo-v2.5 is no longer available on OpenRouter",
      })
      .mockResolvedValueOnce({
        role: "assistant",
        content: { type: "text", text: '{"recovered":true}' },
        model: "google/gemini-2.5-flash",
        stopReason: "endTurn",
        usage: { inputTokens: 80, outputTokens: 20, totalTokens: 100 },
        _meta: { quotaConsumed: 0.5 },
      });

    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: completeMock, stream: vi.fn(), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const res = await host.llmComplete({ messages: [{ role: "user", content: "outline" }] });
    expect(res.text).toBe('{"recovered":true}');
    expect(res.model).toBe("google/gemini-2.5-flash");
    expect(completeMock).toHaveBeenCalledTimes(2);
    expect(completeMock.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        modelPreferences: expect.objectContaining({ hints: expect.any(Array) }),
      }),
    );
  });

  it("transcribeAudio auto-recovers via uploaded audioUrl when STT provider rejects inline base64 with 400 url error", async () => {
    const transcribeMock = vi
      .fn()
      .mockRejectedValueOnce({
        code: "-32144",
        message: 'stt provider error (400): {"error":{"message":"url error, please check url!"}}',
      })
      .mockResolvedValueOnce({
        text: "帮我做一份季度复盘汇报",
        language: "zh",
        billedCostCU: 0.2,
      });

    const inlineUploadMock = vi.fn(async () => ({
      file_ref: "f1",
      url: "https://r2.example/voice.wav",
    }));

    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: vi.fn(), stream: vi.fn(), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
      upload: { inline: inlineUploadMock },
      audio: { transcribe: transcribeMock, speak: vi.fn() },
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const res = await host.transcribeAudio({
      audioBase64: "UklGRg==",
      format: "wav",
      language: "zh",
    });

    expect(res.text).toBe("帮我做一份季度复盘汇报");
    expect(inlineUploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        content_b64: "UklGRg==",
        mime_type: "audio/wav",
        purpose: "attachment",
      }),
    );
    expect(transcribeMock).toHaveBeenCalledTimes(2);
    expect(transcribeMock.mock.calls[1][0]).toEqual(
      expect.objectContaining({ audioUrl: "https://r2.example/voice.wav" }),
    );
  });

  it("llmComplete passes multimodal image blocks and auto-recovers with vision modelPreferences on APP_MODEL_NOT_VISION_CAPABLE", async () => {
    const completeMock = vi
      .fn()
      .mockRejectedValueOnce({
        code: "APP_MODEL_NOT_VISION_CAPABLE",
        message: "Selected model does not support vision inputs",
      })
      .mockResolvedValueOnce({
        role: "assistant",
        content: { type: "text", text: '{"reply":"图中 Q3 营收同比增长 42%。"}' },
        model: "google/gemini-2.5-flash",
        stopReason: "endTurn",
        usage: { inputTokens: 420, outputTokens: 40, totalTokens: 460 },
        _meta: { quotaConsumed: 0.4 },
      });

    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: completeMock, stream: vi.fn(), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const res = await host.llmComplete({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "分析这张图表" },
            { type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" },
          ],
        },
      ],
    });
    expect(res.text).toContain("42%");
    expect(completeMock).toHaveBeenCalledTimes(2);
    expect(completeMock.mock.calls[0][0].messages[0].content).toEqual([
      { type: "text", text: "分析这张图表" },
      { type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" },
    ]);
    expect(completeMock.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        modelPreferences: expect.objectContaining({ hints: expect.any(Array) }),
      }),
    );
  });

  it("speakText falls back from inline to url delivery when inline payload exceeds limit", async () => {
    const speakMock = vi
      .fn()
      .mockRejectedValueOnce({ code: "AUDIO_PROVIDER_ERROR", message: "inline payload exceeds 1 MB" })
      .mockResolvedValueOnce({
        url: "https://r2.example/tts-slide1.mp3",
        mimeType: "audio/mpeg",
        billedCostCU: 1,
      });
    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: vi.fn(), stream: vi.fn(), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
      audio: { speak: speakMock, transcribe: vi.fn() },
    };
    const host = createAnnaHostAdapter(fakeRuntime);
    const res = await host.speakText({ text: "欢迎来到季度复盘汇报", language: "zh" });
    expect(res.audioUrl).toBe("https://r2.example/tts-slide1.mp3");
    expect(res.quotaConsumed).toBe(1);
    expect(speakMock).toHaveBeenCalledTimes(2);
    expect(speakMock.mock.calls[1][0]).toEqual(expect.objectContaining({ delivery: "url" }));
  });

  it("startVoiceDictation wires Anna realtime audio.mic + audio.session(llm:'none') streaming ASR", async () => {
    const handlers = new Map<string, (ev: any) => void>();
    let chunkCb: ((pcm: Int16Array) => void) | undefined;
    const sendAudio = vi.fn();
    const flushAudio = vi.fn(() => {
      handlers.get("asr_final")?.({ text: "2026 年度 AI 战略汇报" });
    });
    const endSession = vi.fn(async () => ({ duration: 2, total_asr_seconds: 2 }));
    const micStop = vi.fn();
    const micSetMuted = vi.fn();
    const micMock = vi.fn((opts: { onChunk: (pcm: Int16Array) => void }) => {
      chunkCb = opts.onChunk;
      return { start: vi.fn(async () => {}), stop: micStop, setMuted: micSetMuted };
    });
    const sessionMock = vi.fn(async () => ({
      on: (ev: string, fn: (p: any) => void) => handlers.set(ev, fn),
      sendAudio,
      flushAudio,
      end: endSession,
    }));

    const fakeRuntime = {
      theme: "light" as const,
      locale: "zh-CN",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn(async () => ({})) },
      llm: { complete: vi.fn(), stream: vi.fn(), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
      audio: { speak: vi.fn(), transcribe: vi.fn(), mic: micMock, session: sessionMock },
    };

    const host = createAnnaHostAdapter(fakeRuntime);
    const partials: string[] = [];
    const finals: string[] = [];
    const handle = await host.startVoiceDictation!({
      language: "zh",
      onPartial: (t) => partials.push(t),
      onFinal: (t) => finals.push(t),
      onError: vi.fn(),
    });

    expect(sessionMock).toHaveBeenCalledWith(expect.objectContaining({ llm: "none", language: "zh" }));
    chunkCb?.(new Int16Array([100, 200]));
    expect(sendAudio).toHaveBeenCalledTimes(1);
    handlers.get("asr_partial")?.({ text: "2026 年度" });
    expect(partials).toEqual(["2026 年度"]);

    await handle.stop();
    expect(micStop).toHaveBeenCalledTimes(1);
    expect(flushAudio).toHaveBeenCalledTimes(1);
    expect(endSession).toHaveBeenCalledTimes(1);
    expect(finals).toEqual(["2026 年度 AI 战略汇报"]);

    // Reopening a second session immediately after stop() succeeds cleanly
    const handle2 = await host.startVoiceDictation!({
      language: "zh",
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    });
    expect(sessionMock).toHaveBeenCalledTimes(2);
    await handle2.stop();
    expect(endSession).toHaveBeenCalledTimes(2);
  });
});
