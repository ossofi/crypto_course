import { network } from "hardhat";
import { expect } from "chai";

describe("MyToken", function () {
  let ethers;
  let myToken;
  let owner;
  let addr1;
  let addr2;

  beforeEach(async function () {
    ({ ethers } = await network.connect());
    [owner, addr1, addr2] = await ethers.getSigners();

    const MyToken = await ethers.getContractFactory("MyToken");
    myToken = await MyToken.deploy(ethers.parseEther("1000000"));
    await myToken.waitForDeployment();
  });

  // Minting tests
  describe("Minting", function () {
    it("Should deploy with correct initial supply", async function () {
      const balance = await myToken.balanceOf(owner.address);
      expect(balance).to.equal(ethers.parseEther("1000000"));
    });

    it("Should allow owner to mint new tokens", async function () {
      await myToken.mint(addr1.address, ethers.parseEther("500"));
      const balance = await myToken.balanceOf(addr1.address);
      expect(balance).to.equal(ethers.parseEther("500"));
    });

    it("Should not allow non-owner to mint tokens", async function () {
        await expect(
          myToken.connect(addr1).mint(addr1.address, ethers.parseEther("500"))
        ).to.revert(ethers);
      });
  });

  // Transfer tests
  describe("Transfers", function () {
    it("Should transfer tokens between accounts", async function () {
      await myToken.transfer(addr1.address, ethers.parseEther("100"));
      const balance = await myToken.balanceOf(addr1.address);
      expect(balance).to.equal(ethers.parseEther("100"));
    });

    it("Should fail if sender has insufficient balance", async function () {
        await expect(
          myToken.connect(addr1).transfer(addr2.address, ethers.parseEther("100"))
        ).to.revert(ethers);
      });
  });

  // Balance tests
  describe("Balances", function () {
    it("Should update balances after transfer", async function () {
      await myToken.transfer(addr1.address, ethers.parseEther("100"));
      const ownerBalance = await myToken.balanceOf(owner.address);
      expect(ownerBalance).to.equal(ethers.parseEther("999900"));
    });

    it("Should return zero balance for new account", async function () {
      const balance = await myToken.balanceOf(addr2.address);
      expect(balance).to.equal(0);
    });
  });
});