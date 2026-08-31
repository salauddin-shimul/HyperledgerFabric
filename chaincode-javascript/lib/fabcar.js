/*
 * Copyright IBM Corp. All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const { Contract } = require('fabric-contract-api');

// Every record written by this chaincode carries this docType. All keys on a channel share
// one CouchDB database, so rich-query selectors must include it to stay correctly scoped.
const DOC_TYPE = 'identity';

// CouchDB matching is exact and case-sensitive, so these are the only accepted spellings.
const ALLOWED_STATUSES = ['Active', 'Suspended', 'Revoked'];

// Fields a caller is permitted to search on. Anything else is rejected rather than being
// interpolated into the Mango selector.
const QUERYABLE_FIELDS = ['department', 'clearance_status', 'role'];

/**
 * Drains a Fabric state iterator into an array of { Key, Record } pairs.
 *
 * Deliberately a module-level function rather than a class method: public methods on a
 * Contract subclass are exposed as callable transactions, and this helper must not be one.
 */
async function drainIterator(iterator) {
    const results = [];
    for await (const { key, value } of iterator) {
        const str = Buffer.from(value).toString('utf8');
        let record;
        try {
            record = JSON.parse(str);
        } catch (err) {
            console.log(err);
            record = str;
        }
        results.push({ Key: key, Record: record });
    }
    return results;
}

class FabCar extends Contract {

    async initLedger(ctx) {
        console.info('============= START : Initialize Ledger ===========');
        const identities = [
            {
                employee_name: 'Tomoko Sato',
                department: 'IT',
                role: 'Developer',
                clearance_status: 'Active',
            },
            {
                employee_name: 'Brad Reyes',
                department: 'HR',
                role: 'Manager',
                clearance_status: 'Active',
            },
            {
                employee_name: 'Jin Soo Park',
                department: 'Finance',
                role: 'Analyst',
                clearance_status: 'Suspended',
            },
            {
                employee_name: 'Max Bauer',
                department: 'IT',
                role: 'System Admin',
                clearance_status: 'Revoked',
            },
            {
                employee_name: 'Adriana Rossi',
                department: 'HR',
                role: 'Analyst',
                clearance_status: 'Suspended',
            },
            {
                employee_name: 'Michel Dubois',
                department: 'Finance',
                role: 'Manager',
                clearance_status: 'Revoked',
            },
        ];

        for (let i = 0; i < identities.length; i++) {
            identities[i].docType = DOC_TYPE;
            const key = 'EMP' + String(i + 1).padStart(3, '0');
            await ctx.stub.putState(key, Buffer.from(JSON.stringify(identities[i])));
            console.info('Added <--> ', key, identities[i]);
        }
        console.info('============= END : Initialize Ledger ===========');
    }

    async createIdentity(ctx, id, employeeName, department, role, clearanceStatus) {
        console.info('============= START : Create Identity ===========');

        // An access registry must never silently overwrite an existing identity, so read
        // first. getState returns an empty Buffer for a missing key; it does not throw.
        const existingAsBytes = await ctx.stub.getState(id);
        if (existingAsBytes && existingAsBytes.length > 0) {
            throw new Error(`${id} already exists`);
        }

        if (!ALLOWED_STATUSES.includes(clearanceStatus)) {
            throw new Error(`Invalid clearance_status: ${clearanceStatus}. Allowed values are ${ALLOWED_STATUSES.join(', ')}`);
        }

        const identity = {
            docType: DOC_TYPE,
            employee_name: employeeName,
            department,
            role,
            clearance_status: clearanceStatus,
        };

        await ctx.stub.putState(id, Buffer.from(JSON.stringify(identity)));
        console.info('============= END : Create Identity ===========');

        return JSON.stringify([{ Key: id, Record: identity }]);
    }

    async queryIdentity(ctx, id) {
        const identityAsBytes = await ctx.stub.getState(id);
        if (!identityAsBytes || identityAsBytes.length === 0) {
            throw new Error(`${id} does not exist`);
        }
        const record = JSON.parse(identityAsBytes.toString());

        // Wrapped in an array so every query function returns one shape.
        return JSON.stringify([{ Key: id, Record: record }]);
    }

    async queryAllIdentities(ctx) {
        const startKey = '';
        const endKey = '';

        // Not awaited: fabric-shim returns a hybrid promise that also carries
        // Symbol.asyncIterator. Awaiting it yields a bare StateQueryIterator, which is not
        // async-iterable, and drainIterator then fails with "iterator is not async iterable".
        const iterator = ctx.stub.getStateByRange(startKey, endKey);
        return JSON.stringify(await drainIterator(iterator));
    }

    async updateClearanceStatus(ctx, id, newStatus) {
        console.info('============= START : updateClearanceStatus ===========');

        // Enforced here rather than only in the UI dropdown: the chaincode is the one layer
        // that cannot be bypassed by calling the REST API directly.
        if (!ALLOWED_STATUSES.includes(newStatus)) {
            throw new Error(`Invalid clearance_status: ${newStatus}. Allowed values are ${ALLOWED_STATUSES.join(', ')}`);
        }

        const identityAsBytes = await ctx.stub.getState(id);
        if (!identityAsBytes || identityAsBytes.length === 0) {
            throw new Error(`${id} does not exist`);
        }

        const identity = JSON.parse(identityAsBytes.toString());
        identity.clearance_status = newStatus; // no other field is touched

        await ctx.stub.putState(id, Buffer.from(JSON.stringify(identity)));
        console.info('============= END : updateClearanceStatus ===========');

        return JSON.stringify([{ Key: id, Record: identity }]);
    }

    async queryByField(ctx, field, value) {
        if (!QUERYABLE_FIELDS.includes(field)) {
            throw new Error(`Cannot search by field: ${field}`);
        }

        const query = { selector: { docType: DOC_TYPE } };
        query.selector[field] = value;

        // getQueryResult takes a STRING, not an object. Passing the object sends the literal
        // "[object Object]" and returns nothing, with no error raised anywhere.
        // Not awaited, for the same reason as in queryAllIdentities.
        const iterator = ctx.stub.getQueryResult(JSON.stringify(query));
        return JSON.stringify(await drainIterator(iterator));
    }

}

module.exports = FabCar;
