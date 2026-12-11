import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import { ACCESS_COOKIE, accessToken } from "@/lib/server/access";

const req = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie: `${ACCESS_COOKIE}=${cookie}` } : {},
  });

afterEach(() => vi.unstubAllEnvs());

describe("Proxy: Zugangsschutz", () => {
  it("ohne Code in Entwicklung offen", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ACCESS_CODE", "");
    const res = await proxy(req("/"));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("ohne Code in Produktion gesperrt (503)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ACCESS_CODE", "");
    expect((await proxy(req("/"))).status).toBe(503);
    const api = await proxy(req("/api/draft"));
    expect(api.status).toBe(503);
    expect((await api.json()).code).toBe("access_not_configured");
  });

  it("mit Code: Seite leitet auf /zugang, API antwortet 401", async () => {
    vi.stubEnv("ACCESS_CODE", "test1234");
    const page = await proxy(req("/?tag=morgen"));
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe("http://localhost:3000/zugang?weiter=%2F%3Ftag%3Dmorgen");
    expect((await proxy(req("/"))).headers.get("location")).toBe("http://localhost:3000/zugang");
    const api = await proxy(req("/api/draft"));
    expect(api.status).toBe(401);
  });

  it("mit gültigem Cookie durch, mit manipuliertem nicht", async () => {
    vi.stubEnv("ACCESS_CODE", "test1234");
    const token = await accessToken("test1234");
    expect((await proxy(req("/api/draft", token))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/api/draft", token.replace(/^./, token[0] === "a" ? "b" : "a")))).status).toBe(401);
  });
});
