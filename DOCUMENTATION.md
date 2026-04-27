# MultiSigWallet — Assignment 8

## Table of Contents
1. [Overview](#overview)
2. [Contract Design](#contract-design)
3. [Data Structures](#data-structures)
4. [Functions Reference](#functions-reference)
5. [Event Log](#event-log)
6. [Deployment Guide](#deployment-guide)
7. [Interaction Guide](#interaction-guide)
8. [Security Analysis](#security-analysis)
9. [Multi-Sig in DeFi & Governance](#multi-sig-in-defi--governance)

---

## Overview

`MultiSigWallet` is an **M-of-N multi-signature wallet** written in Solidity 0.8.20. It enforces that *at least M owners* out of a total of *N* must approve a transaction before it can be executed. This eliminates single points of failure — no individual key compromise can drain the wallet.

**Example configurations:**
| Owners (N) | Required (M) | Description |
|---|---|---|
| 3 | 2 | 2-of-3 — common team wallet |
| 5 | 3 | 3-of-5 — DAO treasury |
| 7 | 4 | 4-of-7 — high-security reserve |

---

## Contract Design

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                     MultiSigWallet                      │
│                                                         │
│  owners[]          ◄── fixed at deploy, mutable via     │
│  isOwner{}              multi-sig execution only        │
│  numConfirmationsRequired                               │
│                                                         │
│  transactions[]    ◄── append-only array                │
│  isConfirmed{}     ◄── txIndex → owner → bool           │
│                                                         │
│  LIFECYCLE:                                             │
│  submit → confirm (×M) → execute                        │
│               ↑                                         │
│            revoke (before execution)                    │
└─────────────────────────────────────────────────────────┘
```

### Transaction Lifecycle

```
         Owner A
            │
            ▼
       submitTransaction()          ← any owner can propose
            │
            ▼
       [PENDING]
            │
   ┌────────┴────────┐
   ▼                 ▼
confirmTransaction() confirmTransaction()   ← owners approve
(owner B)           (owner C)
   └────────┬────────┘
            │  numConfirmations >= required
            ▼
       executeTransaction()         ← any owner triggers
            │
            ▼
       [EXECUTED] ──── ETH/calldata sent to target
```

---

## Data Structures

```solidity
// All owners (array for iteration + mapping for O(1) lookup)
address[] public owners;
mapping(address => bool) public isOwner;

// Minimum approvals to execute
uint256 public numConfirmationsRequired;

// Transaction record
struct Transaction {
    address to;               // recipient or target contract
    uint256 value;            // ETH in wei
    bytes data;               // calldata (empty = plain ETH transfer)
    bool executed;            // execution guard
    uint256 numConfirmations; // running approval count
}

Transaction[] public transactions;                          // append-only

mapping(uint256 => mapping(address => bool)) public isConfirmed; // per-tx per-owner
```

---

## Functions Reference

### Core Functions

| Function | Access | Description |
|---|---|---|
| `submitTransaction(to, value, data)` | onlyOwner | Proposes a new transaction |
| `confirmTransaction(txIndex)` | onlyOwner | Approves a pending transaction |
| `executeTransaction(txIndex)` | onlyOwner | Executes when threshold is reached |
| `revokeConfirmation(txIndex)` | onlyOwner | Withdraws a prior confirmation |

### Owner Management (via multi-sig only)

| Function | Access | Description |
|---|---|---|
| `addOwner(address)` | onlySelf | Adds a new owner — must be executed via multi-sig |
| `removeOwner(address)` | onlySelf | Removes an owner — must be executed via multi-sig |

The `onlySelf` modifier (`require(msg.sender == address(this))`) ensures these functions can **only** be triggered by encoding them as calldata in a regular multi-sig transaction. No individual owner can unilaterally change the ownership set.

### View Helpers

| Function | Returns | Description |
|---|---|---|
| `getOwners()` | `address[]` | Full owner list |
| `getTransactionCount()` | `uint256` | Total submitted transactions |
| `getTransaction(index)` | tuple | Full transaction details |
| `getBalance()` | `uint256` | Wallet ETH balance |

---

## Event Log

```solidity
event Deposit(address indexed sender, uint256 amount, uint256 balance);
event SubmitTransaction(address indexed owner, uint256 indexed txIndex, address indexed to, uint256 value, bytes data);
event ConfirmTransaction(address indexed owner, uint256 indexed txIndex);
event RevokeConfirmation(address indexed owner, uint256 indexed txIndex);
event ExecuteTransaction(address indexed owner, uint256 indexed txIndex);
event OwnerAdded(address indexed owner);
event OwnerRemoved(address indexed owner);
```

All events are indexed for efficient off-chain filtering.

---

## Deployment Guide

### Prerequisites
```bash
node >= 18
npm >= 9
```

### Setup
```bash
git clone <repo>
cd multisig
npm install
```

### Compile
```bash
npx hardhat compile
```

### Run Tests
```bash
npx hardhat test
# Optional: with gas report
REPORT_GAS=true npx hardhat test
```

### Deploy Locally (Hardhat node)
```bash
# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat run scripts/deploy.js --network localhost
```

### Deploy to Sepolia Testnet
```bash
# Set environment variables
export SEPOLIA_RPC_URL="https://sepolia.infura.io/v3/YOUR_KEY"
export PRIVATE_KEY="0xYOUR_PRIVATE_KEY"

# Uncomment the sepolia network in hardhat.config.js, then:
npx hardhat run scripts/deploy.js --network sepolia
```

---

## Interaction Guide

### 1. Fund the wallet
```javascript
await owner1.sendTransaction({ to: walletAddress, value: ethers.parseEther("1.0") });
```

### 2. Submit a transaction
```javascript
const txIndex = await wallet.connect(owner1).submitTransaction(
  recipientAddress,
  ethers.parseEther("0.5"),
  "0x"          // empty data = plain ETH transfer
);
```

### 3. Owners confirm
```javascript
await wallet.connect(owner1).confirmTransaction(txIndex);
await wallet.connect(owner2).confirmTransaction(txIndex);
```

### 4. Execute
```javascript
await wallet.connect(owner1).executeTransaction(txIndex);
```

### 5. Call a contract method via multi-sig
```javascript
// ABI-encode the target function call
const calldata = targetContract.interface.encodeFunctionData("someFunction", [arg1, arg2]);

await wallet.connect(owner1).submitTransaction(
  targetContractAddress,
  0n,        // no ETH
  calldata
);
```

### 6. Add a new owner via multi-sig
```javascript
const calldata = wallet.interface.encodeFunctionData("addOwner", [newOwnerAddress]);
await wallet.connect(owner1).submitTransaction(walletAddress, 0n, calldata);
// ... confirm by M owners ...
await wallet.connect(owner1).executeTransaction(txIndex);
```

---

## Security Analysis

### Vulnerabilities Addressed

| Threat | Mitigation |
|---|---|
| **Reentrancy** | Checks-Effects-Interactions pattern: `txn.executed = true` is set *before* the external `.call()` |
| **Duplicate confirmations** | `isConfirmed[txIndex][owner]` mapping prevents the same owner from confirming twice |
| **Unauthorized access** | `onlyOwner` modifier on submit, confirm, revoke, execute |
| **Unauthorized owner changes** | `onlySelf` modifier forces owner changes through the multi-sig process itself |
| **Transaction replay** | Transactions are append-only with unique indices; `executed` flag is permanent |
| **Invalid configuration** | Constructor validates: no zero addresses, no duplicates, 0 < required ≤ owners |
| **Threshold underflow on removal** | `numConfirmationsRequired` is capped to `owners.length` after removal |

### Known Limitations / Trade-offs

- **No timelock:** Transactions can be executed the moment the threshold is reached. A timelock delay would add protection against rushed malicious proposals.
- **Static threshold:** Changing `numConfirmationsRequired` requires adding an explicit governance function (similar to `addOwner`/`removeOwner`) and encoding it as a multi-sig transaction.
- **No token support (ERC-20):** The contract handles ETH and arbitrary calldata, but ERC-20 transfers require the token contract's `transfer()` ABI to be encoded in the `data` field.
- **Gas cost on removal:** Removing an owner uses array compaction (swap-and-pop), which is O(N) but avoids storage gaps.

---

## Multi-Sig in DeFi & Governance

### Why multi-sig matters

Single-key wallets are a catastrophic single point of failure. If a private key is:
- **Lost** — funds are permanently inaccessible
- **Stolen** — funds can be drained instantly
- **Compromised via phishing** — attacker has full control

Multi-sig wallets distribute trust: an attacker must compromise *multiple independent keys simultaneously*, which is exponentially harder.

### Real-world usage

| Protocol | Usage |
|---|---|
| **Gnosis Safe** | Manages billions in DAO treasuries (Uniswap, Aave, ENS) |
| **Bitcoin** | Native P2SH multi-sig for exchanges (BitGo, Casa) |
| **Ethereum upgradeable proxies** | Admin keys protected by multi-sig prevent unilateral upgrades |
| **Bridge contracts** | Cross-chain message validation requires M-of-N validator signatures |

### Multi-sig vs. Alternatives

| Mechanism | Pros | Cons |
|---|---|---|
| Multi-sig | Battle-tested, flexible, on-chain transparency | Higher gas, requires coordination |
| MPC (Threshold Signatures) | Single on-chain signature, no on-chain coordination | Complex cryptography, off-chain trust |
| Timelocks | Gives community time to react | Doesn't prevent execution, just delays it |
| Social recovery | UX-friendly | Relies on guardian availability |

Multi-sig is the most pragmatic solution for team-controlled assets and DAO treasuries because it is **transparent, auditable, and does not require external infrastructure**.
