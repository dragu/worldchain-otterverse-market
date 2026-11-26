# Using the Otterverse contracts directly

Otterverse no longer has an official app, but its contracts keep working on World Chain. This guide
explains how to list and buy on both marketplaces by calling the contracts directly, from your own
script, frontend or a wallet that can call contracts.

- Chain: World Chain, chain ID `480`
- Contract addresses: see the [README](../README.md)

## ⚠️ Read this first

**Token prices in Otterverse Market are frozen.** Otterverse Market prices are set in USD and converted to
tokens using exchange rates stored in the contract. Otterverse used to update these rates automatically;
they are no longer updated. Every payment and fee is calculated with the last stored rate, whatever the
token is worth on the open market. Always read the current rate from the chain before you pay:

```sh
cast call 0x47Be4949552E101184a029Ce53eA0d17f81be86c "getTokenUsdRate(address)(uint256)" <token> \
  --rpc-url https://worldchain-mainnet.g.alchemy.com/public
```

The rate is the USD value of one whole token, with 18 decimals (`1e18` = $1). The Otterverse NFT
Marketplace is not affected: its prices are set directly in tokens.

**Files from existing listings are no longer delivered.** Files for listings created through the Otterverse
app were kept on Otterverse's private storage, which is going offline. If you buy one of those listings,
you only receive the Access NFT, not the file. Don't buy existing listings expecting a download.

**Nobody moderates the marketplaces anymore.** Anyone can create a listing. Check what you're buying.

## Payment tokens

Both marketplaces accept the same tokens. All of them have 18 decimals.

| Token | Address |
|---|---|
| WLD | `0x2cFc85d8E48F8EAB294be644d9E25C3030863003` |
| BOTR | `0x00471C596755C5EB197a3e43683534b4858C2c0f` |
| OTTV | `0xBD179ad384a11Ac2162c0E808212ee3699D18447` |

## Paying with Permit2

Every payment, including listing fees, purchases and bids, goes through
[Permit2](https://docs.uniswap.org/contracts/permit2/overview)
(`0x000000000022D473030F116dDEE9F6B43aC78BA3`) using a signed `PermitTransferFrom`.

1. Approve Permit2 to spend your token once (`approve(Permit2, amount)` on the token contract). World App
   wallets usually have this approval already.
2. Sign an EIP-712 `PermitTransferFrom` message where `spender` is the marketplace contract you're calling.
3. Pass the permit to the marketplace function.

Example with [viem](https://viem.sh):

```ts
const PERMIT2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3"

const permit = {
  permitted: { token, amount },          // token address and amount in wei
  nonce: BigInt(Date.now()),             // any nonce you haven't used with Permit2 before
  deadline: BigInt(Math.floor(Date.now() / 1000) + 30 * 60),
}

const signature = await walletClient.signTypedData({
  account,
  domain: { name: "Permit2", chainId: 480, verifyingContract: PERMIT2 },
  types: {
    PermitTransferFrom: [
      { name: "permitted", type: "TokenPermissions" },
      { name: "spender", type: "address" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
    TokenPermissions: [
      { name: "token", type: "address" },
      { name: "amount", type: "uint256" },
    ],
  },
  primaryType: "PermitTransferFrom",
  message: { ...permit, spender: MARKETPLACE_ADDRESS },
})

// Arguments the marketplace functions expect:
const transferDetails = { to: MARKETPLACE_ADDRESS, requestedAmount: amount }
const permitOwner = account.address
```

`transferDetails.to` must be the marketplace contract, and `permitOwner` must be the wallet sending the
transaction.

---

## Otterverse Market

Contract: `0x47Be4949552E101184a029Ce53eA0d17f81be86c`

A listing sells access to a digital item. The seller gets a **Listing NFT**, which controls the listing
and receives its sales revenue. Each buyer gets an **Access NFT** per unit bought, as proof of purchase.

**The contract stores only a file reference (`fileCID`), not the file.** If you list something new, you
need to host the file yourself and give buyers a way to get it, for example by checking that they own an
Access NFT for your listing (`accessNFT.ownerOf(tokenId)` and `accessNFT.listingOfToken(tokenId)` on
`0x72E33648076e801F5c4501fb4b2a79DC3F40A91e`).

Prices (`pricePerItem`) are in **USD with 18 decimals**: `1e18` is $1, `2e17` is $0.20.

### Create a listing

Creating a listing takes two transactions.

**1. `createListing`**: creates the listing (inactive) and mints the Listing NFT to you.

| Parameter | Value |
|---|---|
| `paymentToken` | One of the payment tokens. It's also the token you pay the listing fee with |
| `pricePerItem` | Price in USD, 18 decimals |
| `title` | Up to 128 bytes |
| `description` | Up to 200 bytes |
| `licenseType` | Free text, e.g. `personal` or `commercial` |
| `category` | Up to 25 bytes |
| `fileSizeKB` | File size in KB. It sets the listing fee and can only be lowered later |
| `maxSupply` | Maximum units to sell. `0` = unlimited. `1` = a single sale, after which the listing hides itself |
| `allowResaleFlag` | `1` if buyers may transfer or resell their Access NFTs, `0` if not |
| `accessTokenMetadataURL` | Metadata URL for the Access NFTs buyers receive (must not be empty) |
| `listingNFTMetadataURL` | Metadata URL for your Listing NFT (must not be empty) |
| `worldParams` | World ID verification is no longer required. Pass zeros: `(0, 0, [0,0,0,0,0,0,0,0])` |
| `permitParams` | Permit2 payment of the listing fee: `(permit, transferDetails, permitOwner, signature)` |

The **listing fee** is calculated as:

```
feeUsd    = max(fileSizeKB × listingFeePerKB / 100, 0.5 USD)       // listingFeePerKB = 5e17, so $0.005 per KB
feeTokens = feeUsd × 1e18 / getTokenUsdRate(paymentToken)
feeTokens = feeTokens − feeTokens × getTokenDiscount(paymentToken) / 100   // BOTR and OTTV: 50% discount
```

`requestedAmount` in the permit must be within 20 gwei (`2e10` wei) of `feeTokens`. Otherwise the
transaction reverts with `ILF`.

Your new `listingId` is the first field of the `ListingCreated` event. You can also read `nextListingId()`
before sending the transaction.

**2. `editListing(listingId, 0, fileCID, "", "", 0)`**: sets the file reference and publishes the
listing. `fileCID` is whatever identifier your own file hosting uses. It can be set only once.

### Manage a listing

Only the current owner of the Listing NFT can do this:

- `editListing(listingId, newPrice, "", newDescription, newTitle, newFileSizeKB)`: pass `0` or `""`
  to leave a field unchanged. File size can only be lowered.
- `deactivateListing(listingId)` and `activateListing(listingId)`: hide or show the listing.

Transferring the Listing NFT (`0x9a949544Fd9CD752eC7d5D05609b6937d56eF5cD`) transfers control of the
listing and all its future sales revenue to the new owner.

### Buy

`purchase(listingId, quantity, permit, transferDetails, permitOwner, permitSignature)`

- `quantity`: 1 to 100.
- You can pay with any of the payment tokens, not only the listing's `paymentToken`.
- Amount to pay: `pricePerItem × quantity × 1e18 / getTokenUsdRate(token)`, within 20 gwei.

Tip: to get the exact amount, simulate the call (`eth_call`) with `requestedAmount = 0`. It reverts with
`P7: expected <amount>`.

10% of the payment goes to the Otterverse fee address and the rest goes to the owner of the Listing NFT.
You receive one Access NFT per unit.

Read a listing with `getListing(listingId)`. It returns `seller, paymentToken, pricePerItem, maxSupply,
sold, fileCID, title, description, licenseType, active, hiddenAfterFirstPurchase, allowResale, fileSizeKB,
wasDeactivatedByOperator, accessTokenMetadataURL, category`.

### Review

`submitReview(listingId, accessTokenId, rating, comment)`: `rating` is 1 to 5, and you must own an
Access NFT for that listing. One review per wallet per listing.

### Error codes

| Code | Meaning |
|---|---|
| `TNA` | Payment token not allowed |
| `TTL` / `DTL` / `CTL` | Title / description / category too long |
| `ATU` / `LNU` | Access token / Listing NFT metadata URL is empty |
| `ARF` | `allowResaleFlag` must be 0 or 1 |
| `TRNS` / `P6` | No exchange rate stored for the token |
| `ILF` | Permit amount doesn't match the listing fee |
| `P1` / `P2` | Quantity is 0 / above 100 |
| `P3` | Listing is not active |
| `P4` | Single-sale listing already sold |
| `P5` | Would exceed `maxSupply` |
| `P7: expected <amount>` | Permit amount doesn't match the price. The message shows the expected amount |
| `PUT` | Payment token not allowed |
| `P88` | Permit2 transfer failed (check approval, balance, nonce, deadline and signature) |

---

## Otterverse NFT Marketplace

Contract: `0xdc42A83f6C7165bE0cDFb0d26321D1181a3250F8`

Fixed-price (buy-now) and auction listings for supported NFT collections. Prices are in **token units**
(wei of the payment token), so they are not affected by frozen exchange rates. NFTs you list are held by
the contract until they sell or you cancel.

### Supported collections

| Collection | Address | Standard |
|---|---|---|
| Otterverse Access | `0x72E33648076e801F5c4501fb4b2a79DC3F40A91e` | ERC-721 |
| Otterverse Listing | `0x9a949544Fd9CD752eC7d5D05609b6937d56eF5cD` | ERC-721 |
| Orb Operator modules | `0x884e0f45167d3522F27644459F1e072ab1777aC9` | ERC-1155 |
| Orb Operator materials | `0xdAbb0d6b355Fe469F80F6a3861a8fb50C9E555c3` | ERC-1155 |

Access NFTs can only be listed if their listing allowed resale (`isResaleAllowed(tokenId)` on the
Access NFT contract). Access NFTs without resale permission can't be transferred at all.

### Sell at a fixed price

1. Approve the marketplace for your NFTs: `setApprovalForAll(0xdc42…50F8, true)` on the collection contract.
2. `createBuyNowListing(nftContract, tokenId, amount, paymentToken, unitPrice, title, description)`
   - `amount` is `1` for ERC-721; for ERC-1155, any number of copies you own.
   - `unitPrice` is per copy, in token wei.
   - `title` up to 96 bytes, `description` up to 512 bytes.

### Sell at auction

`createAuctionListing(nftContract, tokenId, paymentToken, reservePrice, startTime, endTime, title, description)`

- One copy, one winner.
- `startTime` and `endTime` are Unix timestamps. A `startTime` in the past means the auction starts now.
- If no bid reaches `reservePrice` by `endTime`, the NFT goes back to you when the auction is settled.

### Update or cancel

- `updateListingDetails(listingId, newPaymentToken, newPriceOrReserve, newEndTime, newTitle, newDescription)`:
  pass `0x0`, `0` or `""` to leave a field unchanged. Each update increases the listing `version`.
- `cancelListing(listingId)`: returns the NFT to you. An auction can be cancelled only before the first bid.

### Buy now

`buyNow(listingId, quantity, referrer, maxExpectedPrice, expectedListingVersion, permitParams)`

1. Read the listing with `listings(listingId)`. It returns `seller, nftContract, tokenId, amountRemaining,
   paymentToken, priceOrReserve, startTime, endTime, mode, standard, active, version, title, description`.
2. Total price is `priceOrReserve × quantity`. The Permit2 `requestedAmount` must equal it exactly.
3. Pass the listing's current `version` as `expectedListingVersion` and the total as `maxExpectedPrice`.
   This protects you if the seller changes the price before your transaction lands.
4. `referrer` can be `0x0000000000000000000000000000000000000000`.

### Bid

`placeBid(listingId, bidAmount, permitParams)`

- First bid: at least the reserve price. Next bids: at least the highest bid + 5%.
- Read the current highest bid with `auctions(listingId)`. It returns `highestBid, highestBidder, settled`.
- Your bid is held by the contract. If someone outbids you, it's refunded to you automatically.

### Settle an auction

After `endTime`, anyone can call `settleAuction(listingId, referrer)`. The winner gets the NFT and the
seller gets paid. If the reserve wasn't met, the NFT goes back to the seller and the bid is refunded.

### Fees and payouts

The platform fee is 10%, and the seller receives the rest in the same transaction. If the contract ever
holds a balance for you, withdraw it with `withdrawProceeds(token)`.

---

## Reading data

- **Subgraphs**: index the contracts yourself with the subgraphs in this repository (see the README).
- **Direct calls**: `getListing(listingId)` on Otterverse Market, `listings(listingId)` and
  `auctions(listingId)` on the NFT Marketplace.
