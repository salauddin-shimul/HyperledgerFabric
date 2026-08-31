/*
 * Copyright IBM Corp. All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const { Gateway, Wallets } = require('fabric-network');
const path = require('path');
const fs = require('fs');


async function main( params ) {
    // Declared before the try so the finally block can always reach it.
    const gateway = new Gateway();

    try {
        // load the network configuration
        const ccpPath = path.resolve(__dirname, '..', '..', 'test-network', 'organizations', 'peerOrganizations', 'org1.example.com', 'connection-org1.json');
        let ccp = JSON.parse(fs.readFileSync(ccpPath, 'utf8'));

        // Create a new file system based wallet for managing identities.
        const walletPath = path.join(process.cwd(), 'wallet');
        const wallet = await Wallets.newFileSystemWallet(walletPath);
        console.log(`Wallet path: ${walletPath}`);

        // Check to see if we've already enrolled the user.
        const identity = await wallet.get('appUser');
        if (!identity) {
            console.log('An identity for the user "appUser" does not exist in the wallet');
            console.log('Run the registerUser.js application before retrying');
            throw new Error('An identity for the user "appUser" does not exist in the wallet. Run registerUser.js first.');
        }

        // Create a new gateway for connecting to our peer node.
        await gateway.connect(ccp, { wallet, identity: 'appUser', discovery: { enabled: true, asLocalhost: true } });

        // Get the network (channel) our contract is deployed to.
        const network = await gateway.getNetwork('mychannel');

        // Get the contract from the network.
        const contract = network.getContract('fabcar');

        // gathering payload data
        const key = params.key
        const employeeName = params.employee_name
        const department = params.department
        const role = params.role
        const clearanceStatus = params.clearance_status

        // Submit the specified transaction.
        // Arguments are positional strings and the order must match the chaincode signature
        // createIdentity(ctx, id, employeeName, department, role, clearanceStatus) exactly.
        // A mismatch stores the wrong data in the wrong fields without raising any error.
        await contract.submitTransaction('createIdentity', `${ key }`, `${ employeeName }`, `${ department }`, `${ role }`, `${ clearanceStatus }`);
        console.log('Transaction has been submitted');

    }
    catch (error) {
        // Rethrow instead of process.exit(1) so a rejected duplicate ID fails this request
        // only, rather than killing the API server.
        console.error(`Failed to create transaction: ${error}`);
        throw error;
    } finally {
        gateway.disconnect();
    }
}

// main();
module.exports = { main }
