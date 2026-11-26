# worldchain-otterverse-market

Subgraph definition for the **Otterverse NFT Marketplace** contract on World Chain.

The Otterverse app is being shut down, but the marketplace contract is still live on-chain and
can still be used directly. This repository contains everything needed to index it yourself.

## Contract

| | Address |
|---|---|
| Proxy (use this) | `0xdc42A83f6C7165bE0cDFb0d26321D1181a3250F8` |
| Implementation | `0x05925F74bf97f5c3670246a41AF228F002f7700B` |

- Chain: World Chain (`worldchain`)
- Start block: `21163257`

## Files

- `abis/NftMarketplace.json`: contract ABI
- `nft-marketplace-config.json`: [Goldsky instant subgraph](https://docs.goldsky.com/subgraphs/guides/create-a-no-code-subgraph)
  config. It maps contract events to entities, so no `subgraph.yaml`, schema or mappings are needed.

## Deploy

Install and log in to the [Goldsky CLI](https://docs.goldsky.com/), then run:

```sh
goldsky subgraph deploy <your-subgraph-name>/1.0.0 \
  --from-abi nft-marketplace-config.json
```

Before deploying, replace `"name"` in `nft-marketplace-config.json` with your own subgraph name.

## Entities

| Entity | Source events | ID |
|---|---|---|
| `NftListing` | `BuyNowListingCreated`, `AuctionListingCreated`, `ListingUpdated`, `ListingCancelled`, `ListingFilled`, `BidPlaced`, `AuctionSettled` | `listingId` |
| `NftSale` | `ListingFilled` | `txHash-logIndex` |
| `NftBid` | `BidPlaced` | `txHash-logIndex` |
| `NftBidRefund` | `BidRefunded` | `txHash-logIndex` |

`NftListing.mode` is `"buyNow"` or `"auction"`. `tokenStandard` is `0` for ERC-721 and `1` for ERC-1155.

## Example queries

Active listings, newest first:

```graphql
query ActiveListings {
  nftListings(
    where: { active: true }
    orderBy: createdAt
    orderDirection: desc
    first: 20
  ) {
    id
    seller
    nftContract
    tokenId
    tokenStandard
    mode
    price
    paymentToken
    amountRemaining
    title
    endTime
  }
}
```

Bids and sales for a listing:

```graphql
query ListingActivity($id: String!) {
  nftBids(where: { listingId: $id }, orderBy: bidAt, orderDirection: desc) {
    bidder
    amount
    bidAt
  }
  nftSales(where: { listingId: $id }, orderBy: executedAt, orderDirection: desc) {
    buyer
    quantity
    totalPrice
    paymentToken
    executedAt
  }
}
```
