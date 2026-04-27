// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title MultiSigWallet
/// @notice A multi-signature wallet requiring M-of-N owner approvals before executing transactions.
/// @dev Implements the checks-effects-interactions pattern throughout to prevent reentrancy attacks.
contract MultiSigWallet {
    // ─────────────────────────────── Events ───────────────────────────────────

    /// @notice Emitted when Ether is deposited into the wallet.
    event Deposit(address indexed sender, uint256 amount, uint256 balance);

    /// @notice Emitted when an owner submits a new transaction proposal.
    event SubmitTransaction(
        address indexed owner,
        uint256 indexed txIndex,
        address indexed to,
        uint256 value,
        bytes data
    );

    /// @notice Emitted when an owner confirms a pending transaction.
    event ConfirmTransaction(address indexed owner, uint256 indexed txIndex);

    /// @notice Emitted when an owner revokes their confirmation.
    event RevokeConfirmation(address indexed owner, uint256 indexed txIndex);

    /// @notice Emitted when a transaction is executed successfully.
    event ExecuteTransaction(address indexed owner, uint256 indexed txIndex);

    /// @notice Emitted when an owner is added dynamically.
    event OwnerAdded(address indexed owner);

    /// @notice Emitted when an owner is removed dynamically.
    event OwnerRemoved(address indexed owner);

    // ─────────────────────────────── State ────────────────────────────────────

    address[] public owners;
    mapping(address => bool) public isOwner;

    /// @notice Minimum number of confirmations required to execute a transaction.
    uint256 public numConfirmationsRequired;

    struct Transaction {
        address to;          // Recipient address
        uint256 value;       // Ether (in wei) to send
        bytes data;          // Calldata for contract interactions
        bool executed;       // Whether the tx has been executed
        uint256 numConfirmations; // Running confirmation count
    }

    /// @dev txIndex => owner => hasConfirmed
    mapping(uint256 => mapping(address => bool)) public isConfirmed;

    Transaction[] public transactions;

    // ─────────────────────────────── Modifiers ────────────────────────────────

    modifier onlyOwner() {
        require(isOwner[msg.sender], "MultiSig: caller is not an owner");
        _;
    }

    modifier txExists(uint256 _txIndex) {
        require(_txIndex < transactions.length, "MultiSig: tx does not exist");
        _;
    }

    modifier notExecuted(uint256 _txIndex) {
        require(!transactions[_txIndex].executed, "MultiSig: tx already executed");
        _;
    }

    modifier notConfirmed(uint256 _txIndex) {
        require(!isConfirmed[_txIndex][msg.sender], "MultiSig: tx already confirmed by caller");
        _;
    }

    /// @notice Ensures sensitive owner-management actions go through multi-sig itself.
    modifier onlySelf() {
        require(msg.sender == address(this), "MultiSig: must be called via multi-sig execution");
        _;
    }

    // ─────────────────────────────── Constructor ──────────────────────────────

    /// @param _owners          Initial list of owner addresses (must be unique, non-zero).
    /// @param _numConfirmationsRequired  Minimum approvals needed to execute any transaction.
    constructor(address[] memory _owners, uint256 _numConfirmationsRequired) {
        require(_owners.length > 0, "MultiSig: at least one owner required");
        require(
            _numConfirmationsRequired > 0 && _numConfirmationsRequired <= _owners.length,
            "MultiSig: invalid number of required confirmations"
        );

        for (uint256 i = 0; i < _owners.length; i++) {
            address owner = _owners[i];
            require(owner != address(0), "MultiSig: zero address not allowed");
            require(!isOwner[owner], "MultiSig: duplicate owner");

            isOwner[owner] = true;
            owners.push(owner);
        }

        numConfirmationsRequired = _numConfirmationsRequired;
    }

    // ─────────────────────────────── Receive Ether ────────────────────────────

    /// @notice Accepts plain Ether transfers.
    receive() external payable {
        emit Deposit(msg.sender, msg.value, address(this).balance);
    }

    // ─────────────────────────────── Core Functions ───────────────────────────

    /// @notice Propose a new transaction. Any owner may call this.
    /// @param _to    Recipient of the call/transfer.
    /// @param _value Amount of Ether (wei) to send.
    /// @param _data  ABI-encoded calldata (empty bytes for plain ETH transfers).
    /// @return txIndex Index of the newly created transaction.
    function submitTransaction(
        address _to,
        uint256 _value,
        bytes calldata _data
    ) external onlyOwner returns (uint256 txIndex) {
        txIndex = transactions.length;

        transactions.push(
            Transaction({
                to: _to,
                value: _value,
                data: _data,
                executed: false,
                numConfirmations: 0
            })
        );

        emit SubmitTransaction(msg.sender, txIndex, _to, _value, _data);
    }

    /// @notice Confirm a pending transaction. Each owner can confirm at most once.
    /// @param _txIndex Index of the transaction to confirm.
    function confirmTransaction(uint256 _txIndex)
        external
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
        notConfirmed(_txIndex)
    {
        // Effects
        isConfirmed[_txIndex][msg.sender] = true;
        transactions[_txIndex].numConfirmations += 1;

        emit ConfirmTransaction(msg.sender, _txIndex);
    }

    /// @notice Execute a transaction once the required confirmations have been collected.
    /// @dev Uses checks-effects-interactions: state is updated before the external call.
    /// @param _txIndex Index of the transaction to execute.
    function executeTransaction(uint256 _txIndex)
        external
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
    {
        Transaction storage txn = transactions[_txIndex];

        require(
            txn.numConfirmations >= numConfirmationsRequired,
            "MultiSig: not enough confirmations"
        );

        // Effects first (checks-effects-interactions)
        txn.executed = true;

        // Interaction last
        (bool success, ) = txn.to.call{value: txn.value}(txn.data);
        require(success, "MultiSig: transaction execution failed");

        emit ExecuteTransaction(msg.sender, _txIndex);
    }

    /// @notice Revoke a previously given confirmation (only before execution).
    /// @param _txIndex Index of the transaction to revoke confirmation for.
    function revokeConfirmation(uint256 _txIndex)
        external
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
    {
        require(isConfirmed[_txIndex][msg.sender], "MultiSig: tx not confirmed by caller");

        // Effects
        isConfirmed[_txIndex][msg.sender] = false;
        transactions[_txIndex].numConfirmations -= 1;

        emit RevokeConfirmation(msg.sender, _txIndex);
    }

    // ─────────────────────────── Dynamic Ownership ────────────────────────────
    // These functions must be called through the multi-sig execution path
    // (i.e., proposed, confirmed, then executed), not directly by any owner.

    /// @notice Add a new owner. Must be called via multi-sig execution (onlySelf).
    /// @param _newOwner Address to grant owner rights.
    function addOwner(address _newOwner) external onlySelf {
        require(_newOwner != address(0), "MultiSig: zero address");
        require(!isOwner[_newOwner], "MultiSig: already an owner");

        isOwner[_newOwner] = true;
        owners.push(_newOwner);

        emit OwnerAdded(_newOwner);
    }

    /// @notice Remove an existing owner. Must be called via multi-sig execution.
    /// @dev numConfirmationsRequired is capped to the new owner count to keep the
    ///      wallet operable after removal.
    /// @param _owner Address to revoke owner rights from.
    function removeOwner(address _owner) external onlySelf {
        require(isOwner[_owner], "MultiSig: not an owner");
        require(owners.length - 1 > 0, "MultiSig: cannot remove last owner");

        isOwner[_owner] = false;

        // Compact the owners array
        for (uint256 i = 0; i < owners.length; i++) {
            if (owners[i] == _owner) {
                owners[i] = owners[owners.length - 1];
                owners.pop();
                break;
            }
        }

        // Keep threshold valid
        if (numConfirmationsRequired > owners.length) {
            numConfirmationsRequired = owners.length;
        }

        emit OwnerRemoved(_owner);
    }

    // ─────────────────────────────── View Helpers ─────────────────────────────

    /// @notice Returns the full list of current owners.
    function getOwners() external view returns (address[] memory) {
        return owners;
    }

    /// @notice Returns the total number of submitted transactions.
    function getTransactionCount() external view returns (uint256) {
        return transactions.length;
    }

    /// @notice Returns full details of a specific transaction.
    function getTransaction(uint256 _txIndex)
        external
        view
        returns (
            address to,
            uint256 value,
            bytes memory data,
            bool executed,
            uint256 numConfirmations
        )
    {
        Transaction storage txn = transactions[_txIndex];
        return (txn.to, txn.value, txn.data, txn.executed, txn.numConfirmations);
    }

    /// @notice Returns the wallet's current Ether balance.
    function getBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
