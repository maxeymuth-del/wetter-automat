import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCESS_COOKIE, accessToken } from "@/lib/server/access";

afterEach(() => vi.unstubAllEnvs());

const post = (code: unknown, ip = "1.2.3.4") =>
  new Request("http://localhost/api/zugang", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ code }),
  });

describe("POST /api/zugang", () => {
  it("richtiger Code setzt httpOnly-Cookie mit Token, nicht mit dem Code", async () => {
    vi.stubEnv("ACCESS_CODE", "test1234");
    vi.stubEnv("NODE_ENV", "production");
    const { POST } = await import("../route");
    const res = await POST(post("test1234", "10.0.0.1"));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${ACCESS_COOKIE}=${await accessToken("test1234")}`);
    expect(cookie).not.toContain("test1234;");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=lax/i);
  });

  it("falscher Code: 401 „Code stimmt nicht.“, kein Cookie", async () => {
    vi.stubEnv("ACCESS_CODE", "test1234");
    const { POST } = await import("../route");
    const res = await POST(post("falsch", "10.0.0.2"));
    expect(res.status).toBe(401);
    expect((await res.json()).message).toBe("Code stimmt nicht.");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("bremst nach 10 Versuchen pro IP", async () => {
    vi.stubEnv("ACCESS_CODE", "test1234");
    const { POST } = await import("../route");
    for (let i = 0; i < 10; i++) expect((await POST(post("x", "10.0.0.3"))).status).toBe(401);
    expect((await POST(post("test1234", "10.0.0.3"))).status).toBe(429);
  });

  it("ohne ACCESS_CODE in Produktion: 503", async () => {
    vi.stubEnv("ACCESS_CODE", "");
    vi.stubEnv("NODE_ENV", "production");
    const { POST } = await import("../route");
    expect((await POST(post("egal", "10.0.0.4"))).status).toBe(503);
  });
});
