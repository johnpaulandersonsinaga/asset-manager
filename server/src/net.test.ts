import { afterAll, describe, expect, test } from "bun:test";
import { fetchWithTimeout } from "./net";

const server = Bun.serve({
  port: 0,
  async fetch(req) {
    if (new URL(req.url).pathname === "/slow") await Bun.sleep(600);
    return new Response("ok");
  },
});
afterAll(() => server.stop(true));
const base = `http://localhost:${server.port}`;

describe("fetchWithTimeout", () => {
  test("resolves when the server answers in time", async () => {
    const res = await fetchWithTimeout(`${base}/fast`, {}, 2000);
    expect(await res.text()).toBe("ok");
  });
  test("aborts a hung upstream instead of waiting for it", async () => {
    const t0 = Date.now();
    await expect(fetchWithTimeout(`${base}/slow`, {}, 100)).rejects.toBeDefined();
    expect(Date.now() - t0).toBeLessThan(500);
  });
});
