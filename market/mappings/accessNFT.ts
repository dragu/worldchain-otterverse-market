import { Address, log } from "@graphprotocol/graph-ts";
import { Transfer as TransferEvent } from "../generated/AccessNFT/AccessNFT";
import { AccessToken } from "../generated/schema";

const ZERO_ADDRESS = Address.fromString("0x0000000000000000000000000000000000000000");

/**
 * Synchronizes AccessNFT transfers with the AccessToken entity:
 * - Mint (from == ZERO): Ignored (handled by handleListingPurchased).
 * - Burn (to == ZERO): Updates owner to ZERO_ADDRESS (or could remove entity).
 * - Transfer: Updates the owner of the AccessToken.
 */
export function handleTransfer(event: TransferEvent): void {
    let tokenId = event.params.tokenId.toString();
    let accessToken = AccessToken.load(tokenId);

    // If token doesn't exist, it means it wasn't created via our ListingPurchased handler,
    // or it's a transfer happening before the purchase event in the same block.
    if (accessToken == null) {
        // Log only if it's not a mint event.
        if (event.params.from != ZERO_ADDRESS) {
            log.debug("Transfer event for non-existent or untracked AccessToken {}", [tokenId]);
        }
        return;
    }

    if (event.params.from == ZERO_ADDRESS) {
        // Mint event - Owner and timestamps are set during handleListingPurchased.
        // Avoid overwriting initial data unless necessary.
        return;
    }

    // Update owner for both burn (to=ZERO) and regular transfers.
    accessToken.owner = event.params.to;
    accessToken.updatedAt = event.block.timestamp;
    accessToken.save();

    if (event.params.to == ZERO_ADDRESS) {
        log.info("AccessToken {} burned (owner set to zero).", [tokenId]);
        // Optionally, remove the entity if burned tokens should disappear from the graph:
        // import { store } from "@graphprotocol/graph-ts"
        // store.remove("AccessToken", tokenId);
    }
}