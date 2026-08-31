/*
 * Copyright IBM Corp. All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const { Gateway, Wallets } = require('fabric-network');
const path = require('path');
const fs = require('fs');


async function main( queryData ) {
    // Declared before the try so the finally block can always reach it, including on the
    // early returns for the search paths below.
    const gateway = new Gateway();

    try {
        // load the network configuration
        const ccpPath = path.resolve(__dirname, '..', '..', 'test-network', 'organizations', 'peerOrganizations', 'org1.example.com', 'connection-org1.json');
        const ccp = JSON.parse(fs.readFileSync(ccpPath, 'utf8'));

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

        // SEARCH / FILTER by department or clearance status (CouchDB rich query).
        // Checked first because a field/value pair is the most specific request shape.
        if ( queryData.field && queryData.value ) {
            const searchResult = await contract.evaluateTransaction('queryByField', `${ queryData.field }`, `${ queryData.value }`);
            console.log(`SEARCH Transaction has been evaluated, result is: ${searchResult.toString()}`);

            return searchResult;
        }

        // SEARCH by unique ID
        if ( queryData.key ) {
            const queryResult = await contract.evaluateTransaction('queryIdentity', `${ queryData.key }`);
            console.log(`QUERY Transaction has been evaluated, result is: ${queryResult.toString()}`);

            return queryResult;
        }

        // READ ALL - requires no arguments
        const result = await contract.evaluateTransaction('queryAllIdentities');
        console.log(`Transaction has been evaluated, result is: ${result.toString()}`);

        return result;

    } catch (error) {
        // Rethrow instead of process.exit(1): a failed query must fail this request only,
        // not terminate the whole API server.
        console.error(`Failed to evaluate transaction: ${error}`);
        throw error;
    } finally {
        // Runs on every exit path, so the early returns above cannot leak connections.
        gateway.disconnect();
    }
}

// main();
module.exports = { main }
