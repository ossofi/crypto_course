import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;

// ─────────────────────────────────────────────────────────────────────────────
// MultiSigWallet — Comprehensive Test Suite
// ─────────────────────────────────────────────────────────────────────────────

describe("MultiSigWallet", function () {
  let wallet;
  let owner1, owner2, owner3, nonOwner, recipient;
  const REQUIRED = 2; // 2-of-3 multisig

  // ── Helpers ──────────────────────────────────────────────────────────────

  /** Deploy a fresh wallet with owner1/2/3 and REQUIRED=2 */
  async function deployWallet(owners, required) {
    const MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");
    return MultiSigWallet.deploy(owners, required);
  }

  /** Submit + confirm + execute a plain ETH transfer using a quorum of signers */
  async function submitAndExecute(wallet, signers, to, value = 0n) {
    const tx = await wallet.connect(signers[0]).submitTransaction(to, value, "0x");
    const receipt = await tx.wait();
    const txIndex = receipt.logs
      .map((l) => {
        try { return wallet.interface.parseLog(l); } catch { return null; }
      })
      .find((e) => e?.name === "SubmitTransaction")?.args.txIndex;

    for (const signer of signers) {
      await wallet.connect(signer).confirmTransaction(txIndex);
    }
    await wallet.connect(signers[0]).executeTransaction(txIndex);
    return txIndex;
  }

  // ── Setup ─────────────────────────────────────────────────────────────────

  beforeEach(async function () {
    [owner1, owner2, owner3, nonOwner, recipient] = await ethers.getSigners();
    wallet = await deployWallet(
      [owner1.address, owner2.address, owner3.address],
      REQUIRED
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. Deployment & Initialization
  // ═══════════════════════════════════════════════════════════════════════════

  describe("Deployment", function () {
    it("stores the correct owners", async function () {
      const owners = await wallet.getOwners();
      expect(owners).to.deep.equal([
        owner1.address,
        owner2.address,
        owner3.address,
      ]);
    });

    it("sets numConfirmationsRequired correctly", async function () {
      expect(await wallet.numConfirmationsRequired()).to.equal(REQUIRED);
    });

    it("marks each address as an owner", async function () {
      expect(await wallet.isOwner(owner1.address)).to.be.true;
      expect(await wallet.isOwner(owner2.address)).to.be.true;
      expect(await wallet.isOwner(owner3.address)).to.be.true;
      expect(await wallet.isOwner(nonOwner.address)).to.be.false;
    });

    it("starts with zero transactions", async function () {
      expect(await wallet.getTransactionCount()).to.equal(0n);
    });

    it("reverts with zero owners", async function () {
      await expect(deployWallet([], 0)).to.be.revertedWith(
        "MultiSig: at least one owner required"
      );
    });

    it("reverts when required > owner count", async function () {
      await expect(
        deployWallet([owner1.address, owner2.address], 3)
      ).to.be.revertedWith("MultiSig: invalid number of required confirmations");
    });

    it("reverts when required = 0", async function () {
      await expect(
        deployWallet([owner1.address], 0)
      ).to.be.revertedWith("MultiSig: invalid number of required confirmations");
    });

    it("reverts on duplicate owner addresses", async function () {
      await expect(
        deployWallet([owner1.address, owner1.address], 1)
      ).to.be.revertedWith("MultiSig: duplicate owner");
    });

    it("reverts on zero address as owner", async function () {
      await expect(
        deployWallet([ethers.ZeroAddress], 1)
      ).to.be.revertedWith("MultiSig: zero address not allowed");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. Deposits
  // ═══════════════════════════════════════════════════════════════════════════

  describe("Deposits", function () {
    it("accepts ETH via receive() and emits Deposit", async function () {
      const amount = ethers.parseEther("1");
      await expect(
        owner1.sendTransaction({ to: await wallet.getAddress(), value: amount })
      )
        .to.emit(wallet, "Deposit")
        .withArgs(owner1.address, amount, amount);

      expect(await wallet.getBalance()).to.equal(amount);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. Transaction Submission
  // ═══════════════════════════════════════════════════════════════════════════

  describe("submitTransaction", function () {
    it("allows an owner to submit a transaction", async function () {
      const value = ethers.parseEther("0.5");
      await expect(
        wallet.connect(owner1).submitTransaction(recipient.address, value, "0x")
      )
        .to.emit(wallet, "SubmitTransaction")
        .withArgs(owner1.address, 0n, recipient.address, value, "0x");

      expect(await wallet.getTransactionCount()).to.equal(1n);
    });

    it("stores the transaction data correctly", async function () {
      const value = ethers.parseEther("1");
      const data = "0xdeadbeef";
      await wallet.connect(owner1).submitTransaction(recipient.address, value, data);
      const txn = await wallet.getTransaction(0);

      expect(txn.to).to.equal(recipient.address);
      expect(txn.value).to.equal(value);
      expect(txn.data).to.equal(data);
      expect(txn.executed).to.be.false;
      expect(txn.numConfirmations).to.equal(0n);
    });

    it("reverts if a non-owner tries to submit", async function () {
      await expect(
        wallet.connect(nonOwner).submitTransaction(recipient.address, 0n, "0x")
      ).to.be.revertedWith("MultiSig: caller is not an owner");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. Confirmation
  // ═══════════════════════════════════════════════════════════════════════════

  describe("confirmTransaction", function () {
    beforeEach(async function () {
      await wallet.connect(owner1).submitTransaction(recipient.address, 0n, "0x");
    });

    it("records a confirmation and emits ConfirmTransaction", async function () {
      await expect(wallet.connect(owner1).confirmTransaction(0))
        .to.emit(wallet, "ConfirmTransaction")
        .withArgs(owner1.address, 0n);

      expect(await wallet.isConfirmed(0, owner1.address)).to.be.true;
      const txn = await wallet.getTransaction(0);
      expect(txn.numConfirmations).to.equal(1n);
    });

    it("allows multiple owners to independently confirm", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      const txn = await wallet.getTransaction(0);
      expect(txn.numConfirmations).to.equal(2n);
    });

    it("reverts on duplicate confirmation from same owner", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await expect(
        wallet.connect(owner1).confirmTransaction(0)
      ).to.be.revertedWith("MultiSig: tx already confirmed by caller");
    });

    it("reverts if non-owner tries to confirm", async function () {
      await expect(
        wallet.connect(nonOwner).confirmTransaction(0)
      ).to.be.revertedWith("MultiSig: caller is not an owner");
    });

    it("reverts if tx index does not exist", async function () {
      await expect(
        wallet.connect(owner1).confirmTransaction(99)
      ).to.be.revertedWith("MultiSig: tx does not exist");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. Execution
  // ═══════════════════════════════════════════════════════════════════════════

  describe("executeTransaction", function () {
    const sendAmount = ethers.parseEther("1");

    beforeEach(async function () {
      // Fund the wallet
      await owner1.sendTransaction({
        to: await wallet.getAddress(),
        value: sendAmount,
      });
      // Submit a transfer to recipient
      await wallet
        .connect(owner1)
        .submitTransaction(recipient.address, sendAmount, "0x");
    });

    it("executes after reaching the confirmation threshold", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      const before = await ethers.provider.getBalance(recipient.address);
      await expect(wallet.connect(owner1).executeTransaction(0))
        .to.emit(wallet, "ExecuteTransaction")
        .withArgs(owner1.address, 0n);

      const after = await ethers.provider.getBalance(recipient.address);
      expect(after - before).to.equal(sendAmount);

      const txn = await wallet.getTransaction(0);
      expect(txn.executed).to.be.true;
    });

    it("reverts when confirmations are below threshold", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      // Only 1 confirmation, need 2
      await expect(
        wallet.connect(owner1).executeTransaction(0)
      ).to.be.revertedWith("MultiSig: not enough confirmations");
    });

    it("reverts if non-owner tries to execute", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await expect(
        wallet.connect(nonOwner).executeTransaction(0)
      ).to.be.revertedWith("MultiSig: caller is not an owner");
    });

    it("reverts on double execution", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner1).executeTransaction(0);

      await expect(
        wallet.connect(owner1).executeTransaction(0)
      ).to.be.revertedWith("MultiSig: tx already executed");
    });

    it("reverts if tx index does not exist", async function () {
      await expect(
        wallet.connect(owner1).executeTransaction(99)
      ).to.be.revertedWith("MultiSig: tx does not exist");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. Revocation
  // ═══════════════════════════════════════════════════════════════════════════

  describe("revokeConfirmation", function () {
    beforeEach(async function () {
      await wallet.connect(owner1).submitTransaction(recipient.address, 0n, "0x");
      await wallet.connect(owner1).confirmTransaction(0);
    });

    it("allows an owner to revoke their confirmation", async function () {
      await expect(wallet.connect(owner1).revokeConfirmation(0))
        .to.emit(wallet, "RevokeConfirmation")
        .withArgs(owner1.address, 0n);

      expect(await wallet.isConfirmed(0, owner1.address)).to.be.false;
      const txn = await wallet.getTransaction(0);
      expect(txn.numConfirmations).to.equal(0n);
    });

    it("reverts if caller has not confirmed", async function () {
      await expect(
        wallet.connect(owner2).revokeConfirmation(0)
      ).to.be.revertedWith("MultiSig: tx not confirmed by caller");
    });

    it("reverts revocation after execution", async function () {
      // Get to 2 confirmations and execute
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner1).executeTransaction(0);

      await expect(
        wallet.connect(owner1).revokeConfirmation(0)
      ).to.be.revertedWith("MultiSig: tx already executed");
    });

    it("prevents execution after revocation drops below threshold", async function () {
      await wallet.connect(owner2).confirmTransaction(0);
      // Now at threshold; revoke owner1
      await wallet.connect(owner1).revokeConfirmation(0);

      await expect(
        wallet.connect(owner2).executeTransaction(0)
      ).to.be.revertedWith("MultiSig: not enough confirmations");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. Dynamic Ownership (addOwner / removeOwner via multi-sig)
  // ═══════════════════════════════════════════════════════════════════════════

  describe("Dynamic Ownership", function () {
    it("adds a new owner via multi-sig execution", async function () {
      const walletAddress = await wallet.getAddress();
      const calldata = wallet.interface.encodeFunctionData("addOwner", [
        nonOwner.address,
      ]);

      await wallet.connect(owner1).submitTransaction(walletAddress, 0n, calldata);
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      await expect(wallet.connect(owner1).executeTransaction(0))
        .to.emit(wallet, "OwnerAdded")
        .withArgs(nonOwner.address);

      expect(await wallet.isOwner(nonOwner.address)).to.be.true;
      expect((await wallet.getOwners()).length).to.equal(4);
    });

    it("removes an owner via multi-sig execution", async function () {
      const walletAddress = await wallet.getAddress();
      const calldata = wallet.interface.encodeFunctionData("removeOwner", [
        owner3.address,
      ]);

      await wallet.connect(owner1).submitTransaction(walletAddress, 0n, calldata);
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      await expect(wallet.connect(owner1).executeTransaction(0))
        .to.emit(wallet, "OwnerRemoved")
        .withArgs(owner3.address);

      expect(await wallet.isOwner(owner3.address)).to.be.false;
      expect((await wallet.getOwners()).length).to.equal(2);
    });

    it("reverts addOwner if called directly (not via multi-sig)", async function () {
      await expect(
        wallet.connect(owner1).addOwner(nonOwner.address)
      ).to.be.revertedWith("MultiSig: must be called via multi-sig execution");
    });

    it("reverts removeOwner if called directly", async function () {
      await expect(
        wallet.connect(owner1).removeOwner(owner2.address)
      ).to.be.revertedWith("MultiSig: must be called via multi-sig execution");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. Edge Cases
  // ═══════════════════════════════════════════════════════════════════════════

  describe("Edge Cases", function () {
    it("handles multiple concurrent transactions independently", async function () {
      // Fund wallet
      await owner1.sendTransaction({
        to: await wallet.getAddress(),
        value: ethers.parseEther("2"),
      });

      await wallet
        .connect(owner1)
        .submitTransaction(recipient.address, ethers.parseEther("1"), "0x"); // tx 0
      await wallet
        .connect(owner2)
        .submitTransaction(recipient.address, ethers.parseEther("0.5"), "0x"); // tx 1

      // Only confirm tx 1
      await wallet.connect(owner1).confirmTransaction(1);
      await wallet.connect(owner2).confirmTransaction(1);
      await wallet.connect(owner1).executeTransaction(1);

      const txn0 = await wallet.getTransaction(0);
      const txn1 = await wallet.getTransaction(1);

      expect(txn0.executed).to.be.false;
      expect(txn1.executed).to.be.true;
    });

    it("getBalance returns correct ETH balance", async function () {
      expect(await wallet.getBalance()).to.equal(0n);
      const amount = ethers.parseEther("3");
      await owner1.sendTransaction({ to: await wallet.getAddress(), value: amount });
      expect(await wallet.getBalance()).to.equal(amount);
    });

    it("allows all owners to confirm (more than required)", async function () {
      await wallet.connect(owner1).submitTransaction(recipient.address, 0n, "0x");
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner3).confirmTransaction(0);

      const txn = await wallet.getTransaction(0);
      expect(txn.numConfirmations).to.equal(3n);

      await expect(wallet.connect(owner1).executeTransaction(0)).to.not.be.reverted;
    });
  });
});
