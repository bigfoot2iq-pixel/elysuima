"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { isAddress, zeroAddress, type Address } from "viem";
import { STAKING_ADDRESS } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { Field } from "./admin-ui";
import { sameAddress } from "./admin-utils";

export function ReturnStakedNftForm({
  disabled,
  onReturn,
}: {
  disabled: boolean;
  onReturn: (tokenId: bigint, recipient: Address) => Promise<void>;
}) {
  const [tokenIdInput, setTokenIdInput] = useState("");
  const [recipientInput, setRecipientInput] = useState("");
  const [confirming, setConfirming] = useState(false);

  const trimmedTokenId = tokenIdInput.trim();
  const tokenId = /^\d+$/.test(trimmedTokenId)
    ? BigInt(trimmedTokenId)
    : undefined;
  const trimmedRecipient = recipientInput.trim();
  const recipient = isAddress(trimmedRecipient)
    ? trimmedRecipient
    : undefined;

  let validationError: string | null = null;
  if (tokenId === undefined || tokenId === 0n) {
    validationError = "Enter the token id you want to return.";
  } else if (recipient) {
    if (sameAddress(recipient, zeroAddress)) {
      validationError = "The zero address cannot receive an NFT.";
    } else if (sameAddress(recipient, STAKING_ADDRESS)) {
      validationError = "The staking contract cannot receive a returned NFT.";
    }
  } else {
    validationError = "Enter a valid wallet address.";
  }

  async function confirmReturn() {
    if (
      disabled ||
      validationError ||
      tokenId === undefined ||
      !recipient
    ) {
      return;
    }

    setConfirming(false);
    await onReturn(tokenId, recipient);
  }

  return (
    <div className="mt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Token id">
          <input
            className="input"
            inputMode="numeric"
            placeholder="1"
            value={tokenIdInput}
            disabled={disabled}
            onChange={(event) => {
              setTokenIdInput(event.target.value);
              setConfirming(false);
            }}
          />
        </Field>
        <Field
          label="Send to"
          hint="Any wallet, including the original staker."
        >
          <input
            className="input font-mono"
            placeholder="0x…"
            value={recipientInput}
            disabled={disabled}
            onChange={(event) => {
              setRecipientInput(event.target.value);
              setConfirming(false);
            }}
          />
        </Field>
      </div>

      {confirming && recipient && tokenId !== undefined ? (
        <div className="mt-3 rounded-2xl border border-danger/25 bg-danger/[0.05] p-4">
          <p className="text-[11px] leading-5 text-danger">
            Return NFT #{tokenId.toString()} to {shortAddress(recipient, 6)}? Its
            stake record is deleted and the NFT leaves escrow immediately. This
            cannot be undone.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void confirmReturn()}
              disabled={disabled || Boolean(validationError)}
              className="h-10 flex-1 rounded-full border border-danger/40 bg-danger/10 text-[11px] font-semibold text-danger transition hover:bg-danger/15 disabled:opacity-50"
            >
              Confirm return
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="btn-ghost h-10 px-4 text-[11px]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            role={validationError ? "alert" : undefined}
            className={
              validationError
                ? "text-[10px] text-danger"
                : "text-[10px] text-paper-mute"
            }
          >
            {validationError ??
              "The stake record is cleared and the NFT is sent right away."}
          </p>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={disabled || Boolean(validationError)}
            className="btn-ghost h-11 shrink-0 px-5 text-xs"
          >
            <Undo2 className="size-3.5" />
            Return NFT
          </button>
        </div>
      )}
    </div>
  );
}
