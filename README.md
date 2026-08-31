# Decentralized Enterprise Identity & Access Registry

An Internal HR & Security Portal built on **Hyperledger Fabric**. An authorised enterprise
administrator manages employee identity records on a tamper-evident ledger, giving a permanent
audit trail of access-control changes.

Each identity is stored under a unique ID (`EMP001`) and holds four fields:

| Field | Example values |
|---|---|
| `employee_name` | Tomoko Sato |
| `department` | IT, HR, Finance |
| `role` | Developer, System Admin, Manager, Analyst |
| `clearance_status` | Active, Suspended, Revoked |

## Features

| Feature | How it works |
|---|---|
| **Create** | Issue a new employee identity onto the ledger |
| **Read All** | View every registered identity |
| **Update** | Change **only** the `clearance_status` (e.g. Active → Revoked on termination) |
| **Search by Unique ID** | Direct key lookup |
| **Search by Department** | CouchDB rich (Mango) query |
| **Search by Clearance Status** | CouchDB rich (Mango) query |

---

## Architecture

```
Browser  (fabcar-client/index.html, served on :5500)
   │  HTTP + JSON
REST API (api-server/, Node + Express on :3000)
   │  gRPC, signed by the appUser certificate
Fabric network (peers + orderer)
   │
Chaincode (chaincode-javascript/lib/fabcar.js) ──► CouchDB world state
```

The browser never talks to Fabric directly, and the API never talks to CouchDB directly.
All searching happens inside the chaincode, on the peer.

## Project structure

```
fabcar/
├── chaincode-javascript/
│   └── lib/fabcar.js          Smart contract — all ledger logic
├── api-server/
│   ├── index.js               Express routes
│   ├── query.js               Read All + both search paths
│   ├── createCar.js           Create identity
│   ├── changeOwner.js         Update clearance status
│   ├── enrollAdmin.js         Enrolls the CA admin       (do not modify)
│   └── registerUser.js        Registers appUser          (do not modify)
├── fabcar-client/
│   ├── index.html             Dashboard UI + fetch logic
│   └── styles.css
├── startFabric.sh             Starts network + deploys chaincode
└── networkDown.sh             Tears the network down
```

---

# Prerequisites

> **This project cannot be cloned and run on its own.** It is a Fabric *application* and must
> live inside a `fabric-samples` installation, in a directory named exactly `fabcar`. The
> order is: install Fabric and `fabric-samples` first (step 1), then place this project inside
> it (step 2). Setup step 2 explains why both the location and the name are mandatory.

| Requirement | Version used |
|---|---|
| Node.js | **18.x** (use nvm; newer majors are not supported by the Fabric SDK here) |
| Docker Engine | 29.7.2 |
| Docker Compose | installed and on PATH |
| Hyperledger Fabric | **2.5.16** |
| Fabric CA | **1.5.17** |
| git, curl, jq | any recent version |

**Platform:** Linux or macOS. On Windows use **WSL2** (recommended) or Git Bash — every script
here is bash, and Docker must be reachable from the same shell.

## Installing the prerequisites

<details>
<summary><b>Ubuntu / Debian</b></summary>

```bash
# git, curl, jq
sudo apt update
sudo apt install -y git curl jq

# Docker Engine + Compose plugin
sudo apt install -y ca-certificates gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# run docker without sudo  (log out and back in afterwards)
sudo usermod -aG docker $USER
newgrp docker

# Node 18 via nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 18
nvm use 18
```
</details>

<details>
<summary><b>macOS</b></summary>

```bash
# Homebrew, if not already installed
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install git curl jq
brew install --cask docker      # then launch Docker Desktop once, so the daemon starts

# Node 18 via nvm
brew install nvm
mkdir -p ~/.nvm
echo 'export NVM_DIR="$HOME/.nvm"' >> ~/.zshrc
echo '[ -s "$(brew --prefix)/opt/nvm/nvm.sh" ] && . "$(brew --prefix)/opt/nvm/nvm.sh"' >> ~/.zshrc
source ~/.zshrc
nvm install 18
nvm use 18
```
</details>

Verify before continuing — all four must succeed:

```bash
node -v          # must print v18.x
docker ps        # must not error (daemon running, no sudo needed)
docker compose version
jq --version
```

> ### Important — do not pin Fabric to 2.5.10
> Fabric ≤ 2.5.14 uses a Docker client library that negotiates Docker API version 1.25, while
> Docker Engine 29 requires 1.40 or newer. Chaincode installation fails with:
>
> ```
> API error (400): client version 1.25 is too old. Minimum supported API version is 1.40
> ```
>
> This is [hyperledger/fabric#5350](https://github.com/hyperledger/fabric/issues/5350), fixed
> in **v2.5.15**. Run `install-fabric.sh` **unpinned** so it installs 2.5.16 or later.

---

# Setup

## 1. Install Fabric and fabric-samples

From the directory where you want Fabric to live:

```bash
curl -sSLO https://raw.githubusercontent.com/hyperledger/fabric/main/scripts/install-fabric.sh
chmod +x install-fabric.sh
./install-fabric.sh
```

This creates `fabric-samples/`, containing `test-network/` and the Fabric binaries.

## 2. Place this project inside fabric-samples — as a folder named `fabcar`

> ## ⚠ The directory MUST be named `fabcar`, and MUST sit directly inside `fabric-samples`
>
> This is the single most common reason the project fails to start. If you cloned this repo
> under any other name, **rename it to `fabcar`**.

Put the project here:

```
fabric-samples/
├── bin/
├── test-network/
└── fabcar/          ←  this project, named exactly "fabcar"
    ├── api-server/
    ├── chaincode-javascript/
    ├── fabcar-client/
    ├── startFabric.sh
    └── networkDown.sh
```

If you cloned the repository, move and rename it in one step:

```bash
git clone <your-repo-url> fabric-samples/fabcar
```

If you unzipped an archive, rename the extracted folder:

```bash
mv <extracted-folder-name> fabric-samples/fabcar
```

### Why the name matters

`startFabric.sh` line 20 hard-codes the path it hands to the deploy command:

```bash
CC_SRC_PATH="../fabcar/chaincode-javascript/"
```

It runs that from inside `test-network/`, so it climbs one level and looks for a sibling
directory literally called `fabcar`. Under any other name, `deployCC` fails with a missing
chaincode path.

### Why the location matters

Every API file resolves the connection profile with:

```javascript
path.resolve(__dirname, '..', '..', 'test-network', 'organizations', ...)
```

`__dirname` is `.../fabcar/api-server`, so two levels up must be `fabric-samples/` — the
directory that contains `test-network/`. `startFabric.sh` assumes the same with
`pushd ../test-network`.

> A symlink will **not** work — Node resolves `__dirname` to the real path on disk, so the
> lookup still fails. The directory itself must be in the right place.

### Quick check before continuing

```bash
cd fabric-samples/fabcar
ls ../test-network/network.sh          # must exist
basename "$PWD"                        # must print exactly: fabcar
```

## 3. Start the network and deploy the chaincode

```bash
cd fabric-samples/fabcar
./startFabric.sh javascript
```

Takes roughly 3–5 minutes. It tears down anything running, starts the network with
Certificate Authorities and CouchDB, creates `mychannel`, deploys the chaincode, and seeds
the ledger with six identities (EMP001–EMP006) by invoking `initLedger`.

> CouchDB is required, not optional. Searching by department or clearance status queries
> *inside* the stored record, which the default LevelDB state database cannot do. The script
> therefore starts the network with `-s couchdb`.

Verify the containers are up:

```bash
docker ps
```

You should see `peer0.org1`, `peer0.org2`, `orderer`, `couchdb0`, `couchdb1`, three `ca_*`
containers, and two `dev-peer0...fabcar` chaincode containers.

## 4. Start the REST API

In a new terminal:

```bash
cd fabric-samples/fabcar/api-server
npm install
node enrollAdmin.js      # creates wallet/admin.id
node registerUser.js     # creates wallet/appUser.id
npm start                # nodemon, listens on http://localhost:3000
```

Leave this terminal running.

> **You must re-run `enrollAdmin.js` and `registerUser.js` after every `startFabric.sh`.**
> A fresh network means new CA containers with a new root certificate, so the old wallet
> identities are rejected by the peers. `startFabric.sh` deletes the wallet for this reason.

Check it works:

```bash
curl http://localhost:3000/get-identity
```

You should get six records back.

## 5. Open the frontend

Open `fabcar-client/index.html` in VS Code, then start the **Live Server** extension from the
bottom-right of the status bar. The dashboard opens at `http://127.0.0.1:5500`.

> ### Do not open index.html by double-clicking it
> A page opened as `file://` has the origin `null`. The browser blocks the cross-origin
> request to `localhost:3000` before it is ever sent, so **no server-side change can fix it**.
> The page must be served over HTTP. Any static server works, for example:
>
> ```bash
> cd fabcar-client && python3 -m http.server 5500
> ```

---

# Using the application

| Action | What to do |
|---|---|
| **View all** | Click **View All Identities** |
| **Search by ID** | Selector → `Unique ID`, type `EMP001`, click Search |
| **Search by department** | Selector → `Department`, type `IT`, click Search |
| **Search by clearance** | Selector → `Clearance Status`, type `Revoked`, click Search |
| **Create** | Fill the Create Identity form, click Create. The list refreshes automatically. |
| **Update** | Enter the ID and pick a new clearance status, click Update |

Search values are **exact and case-sensitive** — `IT`, not `it`. The form uses dropdowns for
department, role and clearance status for exactly this reason.

## API reference

| Method | Endpoint | Chaincode function |
|---|---|---|
| GET | `/get-identity` | `queryAllIdentities` |
| GET | `/get-identity?key=EMP001` | `queryIdentity` |
| GET | `/get-identity?field=department&value=IT` | `queryByField` |
| GET | `/get-identity?field=clearance_status&value=Revoked` | `queryByField` |
| POST | `/create` | `createIdentity` |
| POST | `/update` | `updateClearanceStatus` |

Every read returns the same shape, an array, even for a single record:

```json
[{ "Key": "EMP001",
   "Record": { "employee_name": "Tomoko Sato", "department": "IT",
               "role": "Developer", "clearance_status": "Active",
               "docType": "identity" } }]
```

Failures return HTTP 500 with `{"message": "..."}`.

Testing from the command line:

```bash
curl "http://localhost:3000/get-identity"
curl "http://localhost:3000/get-identity?key=EMP001"
curl "http://localhost:3000/get-identity?field=department&value=IT"

curl -X POST http://localhost:3000/create \
  --data-urlencode "key=EMP007" --data-urlencode "employee_name=Rina Ahmed" \
  --data-urlencode "department=Finance" --data-urlencode "role=System Admin" \
  --data-urlencode "clearance_status=Active"

curl -X POST http://localhost:3000/update \
  --data-urlencode "key=EMP007" --data-urlencode "clearance_status=Revoked"
```

---

# Making changes

| You changed | What to do |
|---|---|
| **Frontend** (`fabcar-client/`) | Refresh the browser |
| **API** (`api-server/`) | Nothing — nodemon restarts automatically |
| **Chaincode** (`chaincode-javascript/`) | **Redeploy — see below** |

**Editing the chaincode has no effect until you redeploy.** The peers run the version
committed at deploy time, inside a container built at that moment. Restarting the API server
does nothing.

Full redeploy (wipes ledger data, ~3–5 min):

```bash
cd fabric-samples/fabcar
./networkDown.sh
./startFabric.sh javascript
cd api-server && node enrollAdmin.js && node registerUser.js && npm start
```

Faster upgrade, keeping data — increment **both** the version and the sequence every time
(2, then 3, then 4); reusing a sequence is rejected:

```bash
cd fabric-samples/test-network
./network.sh deployCC -ccn fabcar -ccv 2 -ccs 2 -cci initLedger \
  -ccl javascript -ccp ../fabcar/chaincode-javascript \
  -ccep "OR('Org1MSP.peer','Org2MSP.peer')"
```

> **Never prefix a Fabric command with `sudo`.** It makes root the owner of
> `test-network/organizations/` and breaks every subsequent non-root run.

## Resetting the ledger

The brief specifies no delete function, so test records cannot be removed through the app.
To return to a clean EMP001–EMP006, run the full redeploy above.

---

# Shutting down

```bash
cd fabric-samples/fabcar
./networkDown.sh
```

Stop the API server and Live Server with `Ctrl+C` in their terminals.

---

# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Browser shows "Operation failed", console shows a CORS error | Page opened as `file://` | Serve it over HTTP (Live Server) |
| Nothing loads, `fetch` fails | API server not running | `cd api-server && npm start` |
| `An identity for the user "appUser" does not exist` | Wallet wiped by a network restart | `node enrollAdmin.js && node registerUser.js` |
| Every API call errors | Network is down | `docker ps`; if empty, `./startFabric.sh javascript` |
| Chaincode edits have no effect | Not redeployed | See *Making changes* |
| `startFabric.sh` fails at `deployCC`, chaincode path not found | Project folder is not named `fabcar`, or is not inside `fabric-samples/` | `basename "$PWD"` must print `fabcar`; see Setup step 2 |
| `pushd: ../test-network: No such file or directory` | Project is not directly inside `fabric-samples/` | Move it; see Setup step 2 |
| `ENOENT ... connection-org1.json` | Same cause — the API climbs two levels to find `test-network/` | Move it; see Setup step 2 |
| `deployCC` rejected | Sequence number reused | Increment **both** `-ccv` and `-ccs` |
| `npm install` errors, or SDK crashes on start | Wrong Node major version | `node -v` must be v18.x; `nvm use 18` |
| `permission denied` talking to the Docker daemon | User not in the `docker` group | `sudo usermod -aG docker $USER`, then log out and back in |
| Search returns `[]` for a value you can see | Case mismatch — `it` vs `IT` | Matching is exact and case-sensitive |
| `iterator is not async iterable` | The state iterator was awaited | Do not `await` `getStateByRange` / `getQueryResult` |
| Chaincode install: `client version 1.25 is too old` | Fabric < 2.5.15 with Docker 29 | Reinstall Fabric unpinned (2.5.16+) |
| Everything fails after using `sudo` | root owns `organizations/` | `sudo chown -R $USER` on `test-network/`, then never use sudo |

---

# Notes on the implementation

- **`docType`** — every record carries `docType: 'identity'`, and every rich-query selector
  filters on it. All keys written by a chaincode share one CouchDB database
  (`mychannel_fabcar`), so without this scoping a search could match unrelated documents.
- **Update is read-modify-write** — `putState` replaces the entire value, so
  `updateClearanceStatus` reads the existing record, changes only `clearance_status`, and
  writes the whole object back. The other four fields are preserved.
- **Duplicate protection** — `putState` overwrites silently, so `createIdentity` reads first
  and rejects an existing ID rather than destroying the record.
- **Field whitelist** — `queryByField` accepts only whitelisted field names, so a caller
  cannot inject arbitrary fields into the Mango selector.
- **Reads use `evaluateTransaction`, writes use `submitTransaction`.** Using `evaluate` for a
  write appears to succeed while changing nothing.
- **Failures return HTTP 500 and the server stays alive.** The API rethrows errors instead of
  calling `process.exit(1)`, so one bad request cannot terminate the service.
  (`enrollAdmin.js` and `registerUser.js` keep `process.exit(1)` — they are one-shot scripts,
  not servers, and are unmodified as the brief requires.)

## Files excluded from this repository

`node_modules/` and `api-server/wallet/` are gitignored. Both are regenerated during setup —
`npm install` for the first, `enrollAdmin.js` and `registerUser.js` for the second.
