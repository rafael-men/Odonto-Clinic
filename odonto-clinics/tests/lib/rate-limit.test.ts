/** @jest-environment node */
import { peekRateLimit } from "@/lib/rate-limit";
import prisma from "@/lib/prisma";

jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  __esModule: true,
  default: {
    rateLimit: { findUnique: jest.fn(), deleteMany: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));

const NOW = new Date("2026-01-01T12:00:00.000Z");
const rateLimit = prisma.rateLimit as unknown as {
  findUnique: jest.Mock;
  deleteMany: jest.Mock;
};
const queryRaw = prisma.$queryRaw as unknown as jest.Mock;

const rule = { key: "ip:1.2.3.4", limit: 5, windowSeconds: 900 };

function secondsFromNow(seconds: number) {
  return new Date(NOW.getTime() + seconds * 1000);
}

describe("peekRateLimit", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("blocks when the count equals the limit and resetAt is in the future", async () => {
    rateLimit.findUnique.mockResolvedValue({
      key: rule.key,
      count: 5,
      resetAt: secondsFromNow(300),
    });

    const result = await peekRateLimit([rule]);

    expect(result.blocked).toBe(true);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
    expect(result.retryAfterSeconds).toBe(300);
  });

  it("does not block when the count is one less than the limit", async () => {
    rateLimit.findUnique.mockResolvedValue({
      key: rule.key,
      count: 4,
      resetAt: secondsFromNow(300),
    });

    const result = await peekRateLimit([rule]);

    expect(result).toEqual({ blocked: false, retryAfterSeconds: 0 });
  });

  it("does not block when resetAt is in the past, even with count above the limit", async () => {
    rateLimit.findUnique.mockResolvedValue({
      key: rule.key,
      count: 9,
      resetAt: secondsFromNow(-1),
    });

    const result = await peekRateLimit([rule]);

    expect(result).toEqual({ blocked: false, retryAfterSeconds: 0 });
  });

  it("does not block when there is no row for the key", async () => {
    rateLimit.findUnique.mockResolvedValue(null);

    const result = await peekRateLimit([rule]);

    expect(rateLimit.findUnique).toHaveBeenCalledWith({ where: { key: rule.key } });
    expect(result).toEqual({ blocked: false, retryAfterSeconds: 0 });
  });

  it("reports the first blocking rule when two rules are given", async () => {
    const first = { key: "ip:1.2.3.4", limit: 5, windowSeconds: 900 };
    const second = { key: "matricula:123", limit: 3, windowSeconds: 600 };
    rateLimit.findUnique.mockImplementation(async ({ where }: { where: { key: string } }) => {
      if (where.key === first.key) {
        return { key: first.key, count: 5, resetAt: secondsFromNow(120) };
      }
      if (where.key === second.key) {
        return { key: second.key, count: 3, resetAt: secondsFromNow(480) };
      }
      return null;
    });

    const result = await peekRateLimit([first, second]);

    expect(result).toEqual({ blocked: true, retryAfterSeconds: 120 });
  });

  it("writes no counter: only reads the row", async () => {
    rateLimit.findUnique.mockResolvedValue({
      key: rule.key,
      count: 5,
      resetAt: secondsFromNow(300),
    });

    await peekRateLimit([rule]);

    expect(rateLimit.findUnique).toHaveBeenCalled();
    expect(queryRaw).not.toHaveBeenCalled();
    expect(rateLimit.deleteMany).not.toHaveBeenCalled();
  });
});
