import { NextResponse } from "next/server";
import { IS_STAKING_CONFIGURED } from "@/lib/config";
import { readAdminSession } from "@/lib/server/admin-session";
import { getClientIp, rateLimit } from "@/lib/server/rate-limit";
import { readStakingSnapshot } from "@/lib/server/staking-snapshot";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** Current staked and unstaked NFTs per wallet. Owner session only. */
export async function GET(request: Request) {
  if (!(await readAdminSession())) {
    return NextResponse.json(
      {
        error: "NOT_AUTHORIZED",
        message: "The owner session has ended. Unlock the console again.",
      },
      { status: 401, headers: NO_STORE },
    );
  }

  const limit = rateLimit(
    `staking-snapshot:${getClientIp(request)}`,
    20,
    60_000,
  );
  if (!limit.ok) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: "Too many snapshots. Wait a moment.",
      },
      {
        status: 429,
        headers: {
          ...NO_STORE,
          "Retry-After": String(
            Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1_000)),
          ),
        },
      },
    );
  }

  if (!IS_STAKING_CONFIGURED) {
    return NextResponse.json(
      {
        error: "NOT_CONFIGURED",
        message: "The staking contract is not configured yet.",
      },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    return NextResponse.json(await readStakingSnapshot(), {
      headers: NO_STORE,
    });
  } catch (error) {
    console.error("staking snapshot failed", error);
    return NextResponse.json(
      {
        error: "SNAPSHOT_FAILED",
        message: "The wallets could not be read from the chain. Please retry.",
      },
      { status: 503, headers: NO_STORE },
    );
  }
}
