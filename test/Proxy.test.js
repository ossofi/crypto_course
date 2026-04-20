import { expect } from "chai";
import pkg from "hardhat";
const { ethers, upgrades } = pkg;

describe("MyToken Proxy Upgrade Test", function () {
  let myTokenV1;
  let myTokenV2;
  let proxy;
  let owner;
  let addr1;

  beforeEach(async function () {
    [owner, addr1] = await ethers.getSigners();

    // 1. deploying v1 via proxy
    const MyTokenV1 = await ethers.getContractFactory("MyTokenV1");
    proxy = await upgrades.deployProxy(MyTokenV1, [ethers.parseEther("1000")], {
      initializer: "initialize",
      kind: "uups",
    });
    await proxy.waitForDeployment();
    myTokenV1 = MyTokenV1.attach(await proxy.getAddress());
  });

  it("Should mint and transfer tokens in V1", async function () {
    // initial balance check
    const ownerBalance = await myTokenV1.balanceOf(owner.address);
    expect(ownerBalance).to.equal(ethers.parseEther("1000"));

    // new tokens minting
    await myTokenV1.mint(addr1.address, ethers.parseEther("500"));
    expect(await myTokenV1.balanceOf(addr1.address)).to.equal(ethers.parseEther("500"));
  });

  it("Should upgrade to V2 and keep balances", async function () {
    // minting a little into v1 before upgrade
    await myTokenV1.mint(addr1.address, ethers.parseEther("100"));
    const balanceBefore = await myTokenV1.balanceOf(addr1.address);

    // 2. upgrading to vw
    const MyTokenV2 = await ethers.getContractFactory("MyTokenV2");
    const upgraded = await upgrades.upgradeProxy(await proxy.getAddress(), MyTokenV2);
    myTokenV2 = MyTokenV2.attach(await proxy.getAddress());

    // 3. validation
    // checking the balance
    const balanceAfter = await myTokenV2.balanceOf(addr1.address);
    expect(balanceAfter).to.equal(balanceBefore);

    // new function check version()
    expect(await myTokenV2.version()).to.equal("V2");
  });

  it("Should only allow owner to upgrade", async function () {
    const [_, otherAccount] = await ethers.getSigners();

    // creating v2 factory to get adress
    const MyTokenV2 = await ethers.getContractFactory("MyTokenV2");
    const v2Implementation = await MyTokenV2.deploy();
    await v2Implementation.waitForDeployment();
    const v2Address = await v2Implementation.getAddress();

    // trying to call an upgrade from another account
    // _authorizeUpgrade func is responsible for authority check in contract
    await expect(
      myTokenV1.connect(otherAccount).upgradeToAndCall(v2Address, "0x")
    ).to.be.reverted;
  });
});