# worldchain-otterverse-market

## Farewell from Otterverse 🦦

After an incredible journey, we're announcing the end of **official support for Otterverse**.

Thank you to every creator who listed their work, every buyer who supported independent creators, and
everyone who traded, bid, reviewed, reported bugs and shared feedback along the way. You turned an idea
into a living marketplace on World Chain, and we're truly grateful.

### What this means

- The Otterverse team will no longer develop, maintain or moderate the app.
- Creating new listings in the app has been turned off.
- **Purchased files will no longer be available.** Files were kept on Otterverse's private storage and
  could only be downloaded through the app. Once the app goes offline, they can't be downloaded anymore.
  If the app is still online, download your purchased files now.

### The contracts live on

Otterverse is a web3 project, and its smart contracts are deployed on **World Chain** and keep working
without us. Anyone can still interact with them directly, build a new frontend on top of them, or index them.

**Your NFTs are still yours.** Your **Listing NFTs** and **Access NFTs** stay in your wallet. You can keep
holding them, transfer them, use them, or trade them through the Otterverse NFT Marketplace contract.
Access NFTs remain on-chain proof of your purchases, but they no longer unlock file downloads. An Access
NFT can be transferred or traded only if its listing allowed resale.

Anyone building a new frontend for the Otterverse Market contract will need to provide their own file
storage and download access, because the contract only stores a file reference (`fileCID`), not the file itself.

### Keep it going

This repository contains everything needed to index these contracts: ABIs, subgraph schemas, mappings
and deployment instructions (see below).

To list or buy without the Otterverse app, see **[Using the contracts directly](docs/usage.md)**.
Please read its warnings first: token exchange rates in Otterverse Market are frozen, and files from
existing listings are no longer delivered.

If you'd like to keep Otterverse alive, you're more than welcome to. Spin up your own subgraph, build a
new interface, fork it, improve it, make it yours. The contracts are permissionless, and the community
can carry them forward.

Thank you for being part of Otterverse. It's been a pleasure building this with you. 💙

*— The Otterverse Team*

---

## Subgraphs

This repository contains subgraphs for the Otterverse marketplace contracts on World Chain.

| Directory | What it indexes | Tooling |
|---|---|---|
| [`market/`](market/) | Otterverse Market: digital goods listings, purchases, reviews, access tokens | The Graph (`graph-cli`) |
| [`nft-marketplace/`](nft-marketplace/) | Otterverse NFT Marketplace: ERC-721 / ERC-1155 buy-now and auction listings | Goldsky instant subgraph |

All contracts are on World Chain (`worldchain`, chain id 480).

---

## Otterverse Market (`market/`)

### Contracts

| Contract | Address | Start block |
|---|---|---|
| Marketplace | `0x47Be4949552E101184a029Ce53eA0d17f81be86c` | `13267469` |
| Listing NFT | `0x9a949544Fd9CD752eC7d5D05609b6937d56eF5cD` | `13267469` |
| Access NFT | `0x72E33648076e801F5c4501fb4b2a79DC3F40A91e` | `13267469` |

### Build

```sh
cd market
npm install
npm run codegen
npm run build
```

### Deploy

Deploy with any graph-node compatible host. With Goldsky:

```sh
goldsky subgraph deploy <your-subgraph-name>/1.0.0 --path .
```

Or with your own graph-node:

```sh
npx graph create --node <GRAPH_NODE_URL> <SUBGRAPH_NAME>
npx graph deploy --node <GRAPH_NODE_URL> --ipfs <IPFS_NODE_URL> <SUBGRAPH_NAME>
```

### Main entities

| Entity | Description |
|---|---|
| `Listing` | A listing: seller, price, supply, file CID, metadata, rating totals. ID = `listingId` |
| `Purchase` | A purchase of a listing |
| `Review` | A buyer review (rating + comment) |
| `AccessToken` | Access NFT proving ownership of a purchased item |
| `TokenUsdRate`, `AllowedToken`, `PlatformFeeConfig`, ... | Contract configuration and admin events |

### Example queries

Active listings, newest first:

```graphql
query ActiveListings {
  listings(where: { active: true }, orderBy: createdAt, orderDirection: desc, first: 20) {
    id
    seller
    title
    category
    pricePerItem
    paymentToken
    maxSupply
    sold
    fileCID
    totalReviews
    ratingsSum
  }
}
```

Access tokens owned by a wallet (lowercase address):

```graphql
query MyAccessTokens($owner: Bytes!) {
  accessTokens(where: { owner: $owner }) {
    id
    listing { id title fileCID }
    mintedAt
  }
}
```

---

## Otterverse NFT Marketplace (`nft-marketplace/`)

### Contract

| | Address |
|---|---|
| Proxy (use this) | `0xdc42A83f6C7165bE0cDFb0d26321D1181a3250F8` |
| Implementation | `0x58548c6846ac46addf631d75120c98e73ad83688` |

Start block: `21163257`

### Files

- `abis/NftMarketplace.json`: contract ABI
- `nft-marketplace-config.json`: [Goldsky instant subgraph](https://docs.goldsky.com/subgraphs/guides/create-a-no-code-subgraph)
  config. It maps contract events to entities, so no `subgraph.yaml`, schema or mappings are needed.

### Deploy

Replace `"name"` in `nft-marketplace-config.json` with your own subgraph name, then run:

```sh
cd nft-marketplace
goldsky subgraph deploy <your-subgraph-name>/1.0.0 \
  --from-abi nft-marketplace-config.json
```

### Entities

| Entity | Source events | ID |
|---|---|---|
| `NftListing` | `BuyNowListingCreated`, `AuctionListingCreated`, `ListingUpdated`, `ListingCancelled`, `ListingFilled`, `BidPlaced`, `AuctionSettled` | `listingId` |
| `NftSale` | `ListingFilled` | `txHash-logIndex` |
| `NftBid` | `BidPlaced` | `txHash-logIndex` |
| `NftBidRefund` | `BidRefunded` | `txHash-logIndex` |

`NftListing.mode` is `"buyNow"` or `"auction"`. `tokenStandard` is `0` for ERC-721 and `1` for ERC-1155.

### Example queries

Active listings, newest first:

```graphql
query ActiveListings {
  nftListings(where: { active: true }, orderBy: createdAt, orderDirection: desc, first: 20) {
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
