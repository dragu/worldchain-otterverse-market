import { BigInt, Bytes, Address, ethereum, log } from "@graphprotocol/graph-ts";
import {
    ListingCreated as ListingCreatedEvent,
    ListingUpdated as ListingUpdatedEvent,
    ListingActivated as ListingActivatedEvent,
    ListingDeactivated as ListingDeactivatedEvent,
    ListingFlagsSet as ListingFlagsSetEvent,
    ListingPurchased as ListingPurchasedEvent,
    ReviewSubmitted as ReviewSubmittedEvent,
    AdminChanged as AdminChangedEvent,
    AllowedTokenSet as AllowedTokenSetEvent,
    BeaconUpgraded as BeaconUpgradedEvent,
    Initialized as InitializedEvent,
    PlatformFeeRecipientUpdated as PlatformFeeRecipientUpdatedEvent,
    PlatformFeeUpdated as PlatformFeeUpdatedEvent,
    RoleAdminChanged as RoleAdminChangedEvent,
    RoleGranted as RoleGrantedEvent, // Import missing event type
    RoleRevoked as RoleRevokedEvent,
    TokenDiscountPercentSet as TokenDiscountPercentSetEvent,
    TokenUsdRateUpdated as TokenUsdRateUpdatedEvent,
    TokensRescued as TokensRescuedEvent,
    Upgraded as UpgradedEvent, // Import missing event type
    UserBanned as UserBannedEvent,
    UserUnbanned as UserUnbannedEvent,
} from "../generated/Marketplace/Marketplace";
import {
    Listing,
    Purchase,
    Review,
    AccessToken,
    AdminChange,
    AllowedToken,
    BeaconUpgrade,
    Initialization, // Import missing entity type
    PlatformFeeConfig,
    RoleAdminChange,
    RoleGrant, // Import missing entity type
    RoleRevoke,
    TokenDiscount,
    TokenUsdRate,
    TokenRescue,
    Upgrade, // Import missing entity type
    UserBan,
    UserUnban,
} from "../generated/schema";

// Helper to generate combined IDs for transaction-based entities
function generateEventId(event: ethereum.Event): string {
    return event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
}

// --- Core Listing Event Handlers ---

export function handleListingCreated(event: ListingCreatedEvent): void {
    let id = event.params.listingId.toString();
    let listing = Listing.load(id);
    if (listing != null) {
        log.warning("Listing {} already exists, skipping creation. Tx: {}", [id, event.transaction.hash.toHexString()]);
        return;
    }

    listing = new Listing(id);

    listing.listingId = event.params.listingId;
    listing.seller = event.params.seller;
    listing.owner = event.params.seller;
    listing.paymentToken = event.params.paymentToken;
    listing.pricePerItem = event.params.pricePerItem;
    listing.maxSupply = event.params.maxSupply;
    // 'sold' is emitted in the event, use it if non-zero, otherwise default to 0
    listing.sold = event.params.sold > BigInt.zero() ? event.params.sold : BigInt.fromI32(0);
    listing.fileCID = event.params.fileCID;
    listing.title = event.params.title;
    listing.description = event.params.description;
    listing.licenseType = event.params.licenseType;
    listing.active = false;
    listing.allowResale = event.params.allowResale;
    listing.fileSizeKB = event.params.fileSizeKB;
    listing.totalReviews = BigInt.fromI32(0);
    listing.ratingsSum = BigInt.fromI32(0);
    listing.accessTokenMetadataURL = event.params.accessTokenMetadataURL;

    // Sprawdź liczbę niezindeksowanych parametrów, aby rozróżnić wersje eventu
    // event.parameters to tablica ethereum.EventParam dla niezindeksowanych parametrów
    let categoryValue: string = "image"; // Domyślna wartość

    if (event.parameters.length == 15) {
        // To jest nowszy event z `category` (14 niezindeksowanych parametrów)
        // Parametr `category` jest dostępny jako event.params.category
        let categoryParam = event.params.category; // Teraz bezpieczny dostęp
        if (categoryParam && categoryParam.length > 0) {
            categoryValue = categoryParam;
        }
        log.info("Processing ListingCreated (new version with category) for listingId: {}. Category: {}. Tx: {}", [id, categoryValue, event.transaction.hash.toHexString()]);
    } else if (event.parameters.length == 14) {
        // To jest starszy event bez `category` (13 niezindeksowanych parametrów)
        // categoryValue pozostaje domyślne "image"
        log.info("Processing ListingCreated (old version without category) for listingId: {}. Defaulting category to 'image'. Tx: {}", [id, event.transaction.hash.toHexString()]);
    } else {
        // Nieoczekiwana liczba parametrów, może być potrzebny trzeci wariant lub błąd w ABI/YAML
        log.error(
            "Unexpected number of parameters for ListingCreated event: {}. Expected 13 or 14. ListingId: {}. Tx: {}",
            [event.parameters.length.toString(), id, event.transaction.hash.toHexString()]
        );
        // Możesz tu zdecydować o przerwaniu lub ustawieniu domyślnej kategorii
    }

    listing.category = categoryValue;

    listing.createdAt = event.block.timestamp;
    listing.activatedAt = event.block.timestamp;
    listing.updatedAt = event.block.timestamp;

    listing.wasDeactivatedByOperator = false;
    listing.deactivatedAt = null;
    listing.flaggedAt = null;

    listing.save();
}

export function handleListingUpdated(event: ListingUpdatedEvent): void {
    let id = event.params.listingId.toString();
    let listing = Listing.load(id);
    if (listing == null) {
        log.error("Attempted to update non-existent listing {}", [id]);
        return;
    }

    listing.pricePerItem = event.params.pricePerItem; // Use correct schema field name
    listing.fileCID = event.params.fileCID;
    listing.title = event.params.title;
    listing.description = event.params.description;
    listing.active = event.params.active; // Update active status
    listing.updatedAt = event.block.timestamp; // Update timestamp

    listing.save();
}

export function handleListingActivated(event: ListingActivatedEvent): void {
    let id = event.params.listingId.toString();
    let listing = Listing.load(id);
    if (listing == null) {
        log.error("Attempted to activate non-existent listing {}", [id]);
        return;
    }

    listing.active = true;
    listing.activatedAt = event.block.timestamp; // Set specific activation time
    listing.updatedAt = event.block.timestamp; // Update timestamp

    listing.save();
}

export function handleListingDeactivated(event: ListingDeactivatedEvent): void {
    let id = event.params.listingId.toString();
    let listing = Listing.load(id);
    if (listing == null) {
        log.error("Attempted to deactivate non-existent listing {}", [id]);
        return;
    }

    listing.active = false;
    listing.deactivatedAt = event.block.timestamp; // Set specific deactivation time
    listing.updatedAt = event.block.timestamp; // Update timestamp

    listing.save();
}

export function handleListingFlagsSet(event: ListingFlagsSetEvent): void {
    let id = event.params.listingId.toString();
    let listing = Listing.load(id);
    if (listing == null) {
        log.error("Attempted to set flags on non-existent listing {}", [id]);
        return;
    }

    listing.active = event.params.active; // Update active status based on flag
    listing.wasDeactivatedByOperator = event.params.wasDeactivatedByOperator; // Set flag
    listing.flaggedAt = event.block.timestamp; // Set specific flagged time
    listing.updatedAt = event.block.timestamp; // Update timestamp

    listing.save();
}

export function handleListingPurchased(event: ListingPurchasedEvent): void {
    let listingId = event.params.listingId.toString();
    let listing = Listing.load(listingId);
    if (listing == null) {
        log.error("Purchase event for non-existent listing {}", [listingId]);
        return; // Should not happen if listing exists
    }

    // 1. Update Listing's sold count
    listing.sold = listing.sold.plus(event.params.quantity); // Use BigInt arithmetic

    // --- DODANA LOGIKA: Automatyczna deaktywacja po wyprzedaniu ---
    // Sprawdź, czy listing został wyprzedany (i czy ma ograniczony supply)
    if (listing.maxSupply > BigInt.zero() && listing.sold >= listing.maxSupply) {
        listing.active = false; // Ustaw listing jako nieaktywny
        listing.deactivatedAt = event.block.timestamp; // Zapisz czas deaktywacji
        log.info("Listing {} auto-deactivated due to sell out (sold: {}, maxSupply: {}).", [
            listingId,
            listing.sold.toString(),
            listing.maxSupply.toString()
        ]);
    }
    // --- KONIEC DODANEJ LOGIKI ---

    // Zaktualizuj timestamp ostatniej modyfikacji (pokrywa zakup i ewentualną deaktywację)
    listing.updatedAt = event.block.timestamp;
    listing.save(); // Zapisz zmiany w listingu (sold, active, deactivatedAt, updatedAt)

    // 2. Create Purchase entity (bez zmian)
    let purchaseId = generateEventId(event);
    let purchase = new Purchase(purchaseId);
    purchase.listing = listingId;
    purchase.buyer = event.params.buyer;
    purchase.lastMintedAccessTokenId = event.params.lastMintedAccessTokenId;
    purchase.quantity = event.params.quantity;
    purchase.totalPrice = event.params.totalPrice;
    purchase.purchasedAt = event.block.timestamp;
    purchase.save();

    // 3. Create AccessToken entities for each minted token (bez zmian)
    let startId = event.params.lastMintedAccessTokenId
        .minus(event.params.quantity)
        .plus(BigInt.fromI32(1));
    let endId = event.params.lastMintedAccessTokenId;

    for (let idIter = startId; idIter.le(endId); idIter = idIter.plus(BigInt.fromI32(1))) {
        let tokenId = idIter.toString();
        let accessToken = AccessToken.load(tokenId);
        if (accessToken == null) {
            accessToken = new AccessToken(tokenId);
            accessToken.listing = listingId;
            accessToken.owner = event.params.buyer;
            accessToken.mintedAt = event.block.timestamp;
            accessToken.updatedAt = event.block.timestamp;
            accessToken.save();
        } else {
            log.warning("AccessToken {} already exists during purchase for listing {}", [tokenId, listingId]);
        }
    }
}

export function handleReviewSubmitted(event: ReviewSubmittedEvent): void {
    let listingId = event.params.listingId.toString();
    let listing = Listing.load(listingId);
    if (listing == null) {
        log.error("Review submitted for non-existent listing {}", [listingId]);
        return;
    }

    // 1. Create Review entity
    let reviewId = generateEventId(event);
    let review = new Review(reviewId);
    review.listing = listingId; // Link to the listing entity
    review.reviewer = event.params.reviewer;
    review.rating = event.params.rating; // Direct assignment (uint8 fits in i32/Int!)
    review.comment = event.params.comment;
    review.reviewedAt = event.block.timestamp;
    review.save();

    // 2. Update Listing's review stats and timestamp
    // Use the existing values from the loaded entity ('listing')
    listing.totalReviews = listing.totalReviews.plus(BigInt.fromI32(1)); // Use BigInt
    listing.ratingsSum = listing.ratingsSum.plus(BigInt.fromI32(event.params.rating)); // Use BigInt
    listing.updatedAt = event.block.timestamp; // Update timestamp
    listing.save();
}

// --- System / Config Event Handlers ---

export function handleAdminChanged(event: AdminChangedEvent): void {
    let id = generateEventId(event);
    let change = new AdminChange(id);
    change.previousAdmin = event.params.previousAdmin;
    change.newAdmin = event.params.newAdmin;
    change.changedAt = event.block.timestamp;
    change.save();
}

export function handleAllowedTokenSet(event: AllowedTokenSetEvent): void {
    let id = event.params.token.toHexString(); // Use token address as ID
    let token = AllowedToken.load(id);
    if (token == null) {
        token = new AllowedToken(id);
        token.token = event.params.token; // Set token address only on creation
    }
    token.allowed = event.params.allowed;
    token.changedAt = event.block.timestamp;
    token.save();
}

export function handleBeaconUpgraded(event: BeaconUpgradedEvent): void {
    let id = generateEventId(event);
    let upgrade = new BeaconUpgrade(id);
    upgrade.beacon = event.params.beacon;
    upgrade.upgradedAt = event.block.timestamp;
    upgrade.save();
}

export function handleInitialized(event: InitializedEvent): void {
    let id = event.transaction.hash.toHexString(); // Use tx hash as ID for initialization
    // Check if already initialized (though contract prevents re-initialization)
    let initCheck = Initialization.load(id);
    if (initCheck != null) {
        log.warning("Initialization event {} processed again.", [id]);
        return;
    }
    let init = new Initialization(id);
    init.version = event.params.version; // uint8 fits i32
    init.initializedAt = event.block.timestamp;
    init.save();
}

export function handlePlatformFeeRecipientUpdated(event: PlatformFeeRecipientUpdatedEvent): void {
    let id = "platformFeeConfig"; // Singleton ID
    let config = PlatformFeeConfig.load(id);
    if (config == null) {
        config = new PlatformFeeConfig(id);
        // Initialize feePercent to a sensible default or zero if loading for the first time
        config.feePercent = BigInt.fromI32(0);
    }
    config.feeRecipient = event.params.newRecipient;
    config.updatedAt = event.block.timestamp;
    config.save();
}

export function handlePlatformFeeUpdated(event: PlatformFeeUpdatedEvent): void {
    let id = "platformFeeConfig"; // Singleton ID
    let config = PlatformFeeConfig.load(id);
    if (config == null) {
        config = new PlatformFeeConfig(id);
        // Initialize recipient to a sensible default or zero address if loading for the first time
        config.feeRecipient = Address.zero(); // Use Address.zero()
    }
    config.feePercent = event.params.newFeePercent;
    config.updatedAt = event.block.timestamp;
    config.save();
}

export function handleRoleAdminChanged(event: RoleAdminChangedEvent): void {
    let id = generateEventId(event);
    let change = new RoleAdminChange(id);
    change.role = event.params.role; // Assign Bytes directly
    change.previousAdminRole = event.params.previousAdminRole; // Assign Bytes directly
    change.newAdminRole = event.params.newAdminRole; // Assign Bytes directly
    change.changedAt = event.block.timestamp;
    change.save();
}

// Implement missing handler
export function handleRoleGranted(event: RoleGrantedEvent): void {
    let id = generateEventId(event);
    let grant = new RoleGrant(id);
    grant.role = event.params.role; // Assign Bytes directly
    grant.account = event.params.account;
    grant.sender = event.params.sender;
    grant.grantedAt = event.block.timestamp;
    grant.save();
}

export function handleRoleRevoked(event: RoleRevokedEvent): void {
    let id = generateEventId(event);
    let revoke = new RoleRevoke(id);
    revoke.role = event.params.role; // Assign Bytes directly
    revoke.account = event.params.account;
    revoke.sender = event.params.sender;
    revoke.revokedAt = event.block.timestamp;
    revoke.save();
}

export function handleTokenDiscountPercentSet(event: TokenDiscountPercentSetEvent): void {
    let id = event.params.token.toHexString(); // Use token address as ID
    let discount = TokenDiscount.load(id);
    if (discount == null) {
        discount = new TokenDiscount(id);
        discount.token = event.params.token; // Set token address only on creation
    }
    discount.discountPercent = event.params.discountPercent;
    discount.setAt = event.block.timestamp;
    discount.save();
}

export function handleTokenUsdRateUpdated(event: TokenUsdRateUpdatedEvent): void {
    let id = event.params.token.toHexString(); // Use token address as ID
    let rate = TokenUsdRate.load(id);
    if (rate == null) {
        rate = new TokenUsdRate(id);
        rate.token = event.params.token; // Set token address only on creation
    }
    rate.rate = event.params.rate;
    rate.updatedAt = event.block.timestamp;
    rate.save();
}

export function handleTokensRescued(event: TokensRescuedEvent): void {
    let id = generateEventId(event);
    let rescue = new TokenRescue(id);
    rescue.token = event.params.token;
    rescue.recipient = event.params.recipient;
    rescue.amount = event.params.amount;
    rescue.rescuer = event.params.rescuer;
    rescue.rescuedAt = event.block.timestamp;
    rescue.save();
}

// Implement missing handler
export function handleUpgraded(event: UpgradedEvent): void {
    let id = generateEventId(event);
    let upgrade = new Upgrade(id);
    upgrade.implementation = event.params.implementation;
    upgrade.upgradedAt = event.block.timestamp;
    upgrade.save();
}

export function handleUserBanned(event: UserBannedEvent): void {
    let id = generateEventId(event); // Unique ID per ban event
    let ban = new UserBan(id);
    ban.user = event.params.user;
    ban.bannedAt = event.block.timestamp;
    ban.save();
    // Note: Consider adding a 'banned: Boolean!' field to a generic 'User' entity
    // and updating it here for easier querying of current ban status.
    // let user = User.load(event.params.user.toHexString());
    // if (user != null) { user.banned = true; user.save(); }
}

export function handleUserUnbanned(event: UserUnbannedEvent): void {
    let id = generateEventId(event); // Unique ID per unban event
    let unban = new UserUnban(id);
    unban.user = event.params.user;
    unban.unbannedAt = event.block.timestamp;
    unban.save();
    // Note: See comment in handleUserBanned about updating a 'User' entity.
    // let user = User.load(event.params.user.toHexString());
    // if (user != null) { user.banned = false; user.save(); }
}