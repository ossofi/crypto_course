import { defineConfig } from "hardhat/config";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatMocha from "@nomicfoundation/hardhat-mocha";
import hardhatChaiMatchers from "@nomicfoundation/hardhat-ethers-chai-matchers";

export default defineConfig({
  plugins: [hardhatEthers, hardhatMocha, hardhatChaiMatchers],
  solidity: {
    version: "0.8.28",
  },
  paths: {
    tests: {
      mocha: "./test",
    },
  },
});