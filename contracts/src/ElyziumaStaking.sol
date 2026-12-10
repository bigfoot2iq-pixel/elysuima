// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Elyziuma Staking
/// @notice Holders lock Elyziuma NFTs in this contract for an admin-configured
///         period (a "tier"). When the lock ends the holder unstakes and gets the
///         same NFTs back. While the owner has enabled the emergency exit, the
///         owner can also return a staked NFT to a wallet it chooses. There are
///         no rewards, points or balances here: the contract only escrows NFTs
///         and remembers who staked what.
contract ElyziumaStaking is Ownable2Step, Pausable, ReentrancyGuard {
    // ---- Limits -------------------------------------------------------------
    /// @notice Maximum NFTs in one stake or unstake transaction.
    uint256 public constant MAX_BATCH = 50;

    /// @notice Maximum number of tiers that can exist.
    uint256 public constant MAX_TIERS = 8;

    /// @notice Shortest lock the admin can configure.
    uint256 public constant MIN_DURATION = 1 hours;

    /// @notice Longest lock the admin can configure, so no tier can trap an NFT
    ///         for years, whether by mistake or on purpose.
    uint256 public constant MAX_DURATION = 365 days;

    // ---- Types --------------------------------------------------------------
    struct Tier {
        uint32 duration; // seconds
        bool active;
    }

    /// @dev One slot. The unlock time is fixed when the NFT is staked, so a later
    ///      change to the tier can never lengthen a stake that already exists.
    struct Stake {
        address owner;
        uint40 unlockAt;
        uint8 tierId;
    }

    // ---- Storage ------------------------------------------------------------
    IERC721 public immutable nft;

    Tier[] private _tiers;

    /// @notice The stake record for a token id. `owner` is zero when the token is
    ///         not staked. Only that wallet can ever unstake it.
    mapping(uint256 tokenId => Stake) public stakes;

    /// @dev Token ids each wallet has staked, in no stable order. OpenZeppelin's
    ///      EnumerableSet is avoided on purpose: in 5.6.x it pulls in `Arrays`,
    ///      which compiles to MCOPY, and Elysium does not support that opcode.
    mapping(address wallet => uint256[]) private _stakedIds;

    /// @dev 1-based position of a staked token inside its wallet's list.
    mapping(uint256 tokenId => uint256) private _stakedIndex;

    /// @notice NFTs currently held in escrow.
    uint256 public totalStaked;

    /// @notice When true, NFTs can leave before their lock ends, no new stakes
    ///         are accepted, and the owner may return a staked NFT to a wallet it
    ///         chooses with {returnStakedNft}. Stakers can still only unstake to
    ///         the wallet that staked the NFT.
    bool public emergencyExit;

    // ---- Events -------------------------------------------------------------
    event TierAdded(uint256 indexed tierId, uint32 duration);
    event TierUpdated(uint256 indexed tierId, uint32 duration, bool active);
    event Staked(
        address indexed staker, uint256 indexed tokenId, uint256 indexed tierId, uint256 unlockAt
    );
    event Unstaked(address indexed staker, uint256 indexed tokenId);
    event EmergencyExitSet(bool enabled);
    event NftRescued(uint256 indexed tokenId, address indexed to);
    event StakedNftReturned(
        uint256 indexed tokenId, address indexed staker, address indexed to
    );

    // ---- Errors -------------------------------------------------------------
    error ZeroAddress();
    error TooManyTiers();
    error InvalidTier(uint256 tierId);
    error InvalidDuration();
    error ZeroQuantity();
    error BatchTooLarge(uint256 max);
    error TierInactive(uint256 tierId);
    error TermsChanged();
    error NotStaker(uint256 tokenId);
    error StillLocked(uint256 tokenId, uint256 unlockAt);
    error EmergencyActive();
    error EmergencyInactive();
    error InvalidRecipient();
    error NotStaked(uint256 tokenId);
    error NotRescuable(uint256 tokenId);

    /// @param nft_ The Elyziuma collection. Immutable for the life of this contract.
    /// @param initialOwner Address that configures tiers, pauses and enables
    ///        emergency exit. During normal operation it cannot move a staked
    ///        NFT; while the emergency exit is on it can return one to a chosen
    ///        wallet with {returnStakedNft}.
    /// @param durations Lock length in seconds for each starting tier.
    constructor(IERC721 nft_, address initialOwner, uint32[] memory durations)
        Ownable(initialOwner)
    {
        if (address(nft_) == address(0)) revert ZeroAddress();

        nft = nft_;

        for (uint256 i = 0; i < durations.length; ++i) {
            _addTier(durations[i]);
        }
    }

    // ---- Staking ------------------------------------------------------------

    /// @notice Lock NFTs in escrow for a tier's duration.
    /// @dev The caller must have approved this contract. NFTs move with
    ///      `transferFrom`, so no receiver hook runs and a contract wallet can
    ///      always take its NFT back. `expectedDuration` is the lock length the
    ///      caller saw; if the owner changed the tier since, the call reverts
    ///      instead of locking the NFT for a period nobody agreed to.
    /// @param tokenIds NFTs to stake. Bounded by {MAX_BATCH}.
    /// @param tierId Tier to stake into.
    /// @param expectedDuration Lock length in seconds the caller was shown.
    function stake(uint256[] calldata tokenIds, uint256 tierId, uint256 expectedDuration)
        external
        nonReentrant
        whenNotPaused
    {
        if (emergencyExit) revert EmergencyActive();

        uint256 count = tokenIds.length;
        if (count == 0) revert ZeroQuantity();
        if (count > MAX_BATCH) revert BatchTooLarge(MAX_BATCH);
        if (tierId >= _tiers.length) revert InvalidTier(tierId);

        Tier memory tier = _tiers[tierId];
        if (!tier.active) revert TierInactive(tierId);
        if (tier.duration != expectedDuration) revert TermsChanged();

        uint40 unlockAt = uint40(block.timestamp + tier.duration);
        totalStaked += count;

        for (uint256 i = 0; i < count; ++i) {
            uint256 tokenId = tokenIds[i];

            stakes[tokenId] = Stake(msg.sender, unlockAt, uint8(tierId));
            _track(msg.sender, tokenId);
            emit Staked(msg.sender, tokenId, tierId, unlockAt);

            // Reverts unless the caller owns the token and approved this contract.
            nft.transferFrom(msg.sender, address(this), tokenId);
        }
    }

    /// @notice Take NFTs back once their lock has ended.
    /// @dev Works while paused. Only the wallet that staked a token can unstake
    ///      it, and the NFT always returns to that wallet. While
    ///      {emergencyExit} is on, a stake that is still locked can leave early.
    /// @param tokenIds NFTs to unstake. Bounded by {MAX_BATCH}.
    function unstake(uint256[] calldata tokenIds) external nonReentrant {
        uint256 count = tokenIds.length;
        if (count == 0) revert ZeroQuantity();
        if (count > MAX_BATCH) revert BatchTooLarge(MAX_BATCH);

        // Effects first: check, then clear each record.
        for (uint256 i = 0; i < count; ++i) {
            uint256 tokenId = tokenIds[i];
            Stake memory record = stakes[tokenId];

            if (record.owner != msg.sender) revert NotStaker(tokenId);
            if (block.timestamp < record.unlockAt && !emergencyExit) {
                revert StillLocked(tokenId, record.unlockAt);
            }

            delete stakes[tokenId];
            _untrack(msg.sender, tokenId);
            emit Unstaked(msg.sender, tokenId);
        }

        totalStaked -= count;

        // Interactions last.
        for (uint256 i = 0; i < count; ++i) {
            nft.transferFrom(address(this), msg.sender, tokenIds[i]);
        }
    }

    // ---- Admin --------------------------------------------------------------

    /// @notice Add a tier. Existing stakes are not affected by any tier change.
    function addTier(uint32 duration) external onlyOwner {
        _addTier(duration);
    }

    /// @notice Change a tier's lock length or switch it on or off. Stakes already
    ///         created keep the unlock time they were created with.
    function setTier(uint256 tierId, uint32 duration, bool active) external onlyOwner {
        if (tierId >= _tiers.length) revert InvalidTier(tierId);
        _validate(duration);

        _tiers[tierId] = Tier(duration, active);
        emit TierUpdated(tierId, duration, active);
    }

    /// @notice Stop new stakes. Unstaking is never blocked.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Let locked NFTs leave early, and stop new stakes.
    /// @dev A safety valve that only helps stakers: it never moves an NFT
    ///      anywhere but back to the wallet that staked it.
    function setEmergencyExit(bool enabled) external onlyOwner {
        emergencyExit = enabled;
        emit EmergencyExitSet(enabled);
    }

    /// @notice Return a staked NFT to a wallet chosen by the owner.
    /// @dev Only available while {emergencyExit} is on, so the owner can never
    ///      move a staked NFT during normal operation. The stake record, the
    ///      staker's list and {totalStaked} are updated exactly as in {unstake};
    ///      only the recipient is different, which lets the owner send an NFT
    ///      to a replacement wallet. There is no unlock-time check, because the
    ///      emergency exit already releases locks.
    /// @param tokenId The staked NFT to return.
    /// @param to Recipient. It may be the original staker or another wallet.
    function returnStakedNft(uint256 tokenId, address to) external onlyOwner nonReentrant {
        if (!emergencyExit) revert EmergencyInactive();
        if (to == address(0) || to == address(this)) revert InvalidRecipient();

        Stake memory record = stakes[tokenId];
        address staker = record.owner;
        if (staker == address(0)) revert NotStaked(tokenId);

        delete stakes[tokenId];
        _untrack(staker, tokenId);
        totalStaked -= 1;

        emit StakedNftReturned(tokenId, staker, to);
        nft.transferFrom(address(this), to, tokenId);
    }

    /// @notice Return an NFT that was sent here directly instead of through
    ///         {stake}. It can never be used on a staked token; use
    ///         {returnStakedNft} for those, while the emergency exit is on.
    function rescueNft(uint256 tokenId, address to) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (stakes[tokenId].owner != address(0) || nft.ownerOf(tokenId) != address(this)) {
            revert NotRescuable(tokenId);
        }

        emit NftRescued(tokenId, to);
        nft.transferFrom(address(this), to, tokenId);
    }

    // ---- Views --------------------------------------------------------------

    function tierCount() external view returns (uint256) {
        return _tiers.length;
    }

    function getTier(uint256 tierId) external view returns (Tier memory) {
        if (tierId >= _tiers.length) revert InvalidTier(tierId);
        return _tiers[tierId];
    }

    function getTiers() external view returns (Tier[] memory) {
        return _tiers;
    }

    /// @notice How many NFTs a wallet currently has staked.
    function stakedCount(address wallet) external view returns (uint256) {
        return _stakedIds[wallet].length;
    }

    /// @notice A page of the token ids a wallet currently has staked.
    /// @dev Order is not stable across unstakes. Page with a small `limit`.
    function stakedTokensOf(address wallet, uint256 offset, uint256 limit)
        external
        view
        returns (uint256[] memory ids)
    {
        uint256[] storage all = _stakedIds[wallet];
        uint256 total = all.length;
        if (offset >= total || limit == 0) return new uint256[](0);

        uint256 size = total - offset;
        if (limit < size) size = limit;

        ids = new uint256[](size);
        for (uint256 i = 0; i < size; ++i) {
            ids[i] = all[offset + i];
        }
    }

    // ---- Internal -----------------------------------------------------------

    function _track(address wallet, uint256 tokenId) private {
        uint256[] storage ids = _stakedIds[wallet];
        ids.push(tokenId);
        _stakedIndex[tokenId] = ids.length;
    }

    /// @dev Swap-and-pop, so removal costs the same whatever the list length.
    function _untrack(address wallet, uint256 tokenId) private {
        uint256[] storage ids = _stakedIds[wallet];
        uint256 position = _stakedIndex[tokenId];
        uint256 last = ids.length;

        if (position != last) {
            uint256 moved = ids[last - 1];
            ids[position - 1] = moved;
            _stakedIndex[moved] = position;
        }

        ids.pop();
        delete _stakedIndex[tokenId];
    }

    function _addTier(uint32 duration) private {
        if (_tiers.length >= MAX_TIERS) revert TooManyTiers();
        _validate(duration);

        _tiers.push(Tier(duration, true));
        emit TierAdded(_tiers.length - 1, duration);
    }

    function _validate(uint32 duration) private pure {
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert InvalidDuration();
    }
}
