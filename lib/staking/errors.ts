import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  WaitForTransactionReceiptTimeoutError,
} from "viem";

const INSUFFICIENT_GAS = "You need a little HYPE on Elysium for gas.";
const WALLET_REJECTED = "You rejected the request in your wallet.";

export function hasContractRevert(error: unknown) {
  return (
    error instanceof BaseError &&
    Boolean(
      error.walk((cause) => cause instanceof ContractFunctionRevertedError),
    )
  );
}

export function stakingErrorMessage(error: unknown): string {
  if (error instanceof WaitForTransactionReceiptTimeoutError) {
    return "The network is taking longer than usual to confirm. Check the explorer, then try again.";
  }

  if (error instanceof BaseError) {
    if (error.walk((cause) => cause instanceof UserRejectedRequestError)) {
      return WALLET_REJECTED;
    }

    const reverted = error.walk(
      (cause) => cause instanceof ContractFunctionRevertedError,
    ) as ContractFunctionRevertedError | null;
    const signature = (
      reverted?.signature ?? reverted?.raw
    )?.toLowerCase();

    if (signature?.startsWith("0x1de5204e")) {
      return "This collection's transfer policy does not allow the staking contract to move its NFTs. The collection owner has to add the staking contract as an allowed operator before staking can work.";
    }

    switch (reverted?.data?.errorName) {
      case "StillLocked":
        return "One of these NFTs is still locked. Wait for its timer to finish.";
      case "NotStaker":
        return "One of these NFTs was not staked by this wallet.";
      case "TermsChanged":
        return "This period was just changed by the team. Review the new terms and try again.";
      case "TierInactive":
        return "That period is no longer available. Pick another one.";
      case "InvalidTier":
        return "That period does not exist.";
      case "EmergencyActive":
        return "Staking is closed right now.";
      case "EnforcedPause":
        return "Staking is paused. You can still unstake finished NFTs.";
      case "BatchTooLarge":
        return "Too many NFTs in one transaction. Select fewer and try again.";
      case "ZeroQuantity":
        return "Select at least one NFT.";
      case "TransferCallerNotOwnerNorApproved":
        return "Approve the collection first, then stake.";
      case "TransferFromIncorrectOwner":
        return "You no longer own one of these NFTs. Refresh and try again.";
    }

    const message = reverted?.shortMessage ?? error.shortMessage ?? error.message;
    if (/insufficient funds/i.test(message)) return INSUFFICIENT_GAS;
    if (/user rejected|denied/i.test(message)) return WALLET_REJECTED;
    return message;
  }

  if (error instanceof Error) {
    if (/insufficient funds/i.test(error.message)) return INSUFFICIENT_GAS;
    if (/user rejected|denied/i.test(error.message)) return WALLET_REJECTED;
    return error.message;
  }

  return "Something went wrong. Please try again.";
}
