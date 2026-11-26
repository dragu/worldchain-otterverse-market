import { Address, log } from "@graphprotocol/graph-ts";
import { Transfer as TransferEvent } from "../generated/ListingNFT/ListingNFT";
import { Listing } from "../generated/schema";

const ZERO_ADDRESS = Address.fromString("0x0000000000000000000000000000000000000000");

/**
 * Synchronizes ListingNFT transfers with the Listing entity:
 * - Mint (from == ZERO): Ignored (handled by handleListingCreated).
 * - Burn (to == ZERO): Sets Listing as inactive.
 * - Transfer: Updates the owner of the Listing.
 */
export function handleTransfer(event: TransferEvent): void {
    let listingId = event.params.tokenId.toString();
    let listing = Listing.load(listingId);

    // If listing doesn't exist, it might be created in the same block.
    // Or it might be a transfer for an NFT not related to our tracked listings.
    if (listing == null) {
        // Log only if it's not a mint event, as mints are handled separately.
        if (event.params.from != ZERO_ADDRESS) {
            log.debug("Transfer event for non-existent or untracked ListingNFT {}", [listingId]);
        }
        return;
    }

    if (event.params.from == ZERO_ADDRESS) {
        // Mint event - Owner is set during handleListingCreated.
        // We might want to update updatedAt here if creation and mint are separate txs/events.
        // listing.updatedAt = event.block.timestamp;
        // listing.save();
        return;
    }

    if (event.params.to == ZERO_ADDRESS) {
        // Burn event - Mark the listing as inactive.
        listing.active = false;
        // Optionally set owner to zero address or leave as is? Let's leave last owner.
        // listing.owner = ZERO_ADDRESS;
        listing.updatedAt = event.block.timestamp;
        listing.save();
        log.info("ListingNFT {} burned, listing marked inactive.", [listingId]);
        return;
    }

    // Regular transfer (resale) - Update the owner.
    listing.owner = event.params.to;
    // Decide if resale should deactivate the listing based on project rules.
    // if (!listing.allowResale) { // Example rule
    //     listing.active = false;
    // }
    listing.updatedAt = event.block.timestamp;
    listing.save();
}